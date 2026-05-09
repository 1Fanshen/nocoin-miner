import { loadConfig } from "./config.js";
import { createLogger } from "./logger.js";
import { NoCoinClient, RateLimitError, type Puzzle } from "./client.js";
import { canonicalize } from "./normalize.js";
import { deterministicSolvers, trySolvers } from "./solver/index.js";
import { llmSolver } from "./solver/llm.js";
import { buildLlmDriver } from "./llm.js";

interface MinerStats {
  attempts: number;
  solved: number;
  earned: number;
  balance: number;
  unsolved: number;
  rateLimitedHits: number;
}

/** Max consecutive failures on the same puzzle before we give up & exit. */
const STUCK_LIMIT = 3;

async function main(): Promise<void> {
  const cfg = loadConfig();
  const log = createLogger(cfg.logLevel);

  log.info(`nocoin-miner starting`);
  log.info(`  agent  : ${cfg.agent.name} (${cfg.agent.ethAddress})`);
  log.info(`  llm    : ${cfg.llm.provider}`);
  log.info(`  loop   : every ${cfg.loop.intervalSeconds}s${cfg.loop.dryRun ? " [DRY_RUN]" : ""}`);
  log.info(`  target : ${cfg.coordinator.baseUrl}`);

  const client = new NoCoinClient({
    baseUrl: cfg.coordinator.baseUrl,
    apiKey: cfg.coordinator.apiKey,
    ethAddress: cfg.agent.ethAddress,
    agentName: cfg.agent.name,
    logger: log,
  });

  const llm = buildLlmDriver(cfg);
  const solverChain = [...deterministicSolvers, llmSolver(llm)];

  const stats: MinerStats = {
    attempts: 0,
    solved: 0,
    earned: 0,
    balance: 0,
    unsolved: 0,
    rateLimitedHits: 0,
  };

  installShutdownHandlers(() => {
    log.info(`shutting down — solved ${stats.solved}, earned ${stats.earned} $NTC`);
    process.exit(0);
  });

  // Track puzzles we've failed on so we can detect being stuck on the
  // same one (the API has no skip endpoint — wrong answers do NOT mark a
  // puzzle as attempted, so a hard solver gap would otherwise loop forever).
  const failures = new Map<string, number>();

  let stuck = false;

  while (cfg.loop.maxSolves === 0 || stats.solved < cfg.loop.maxSolves) {
    try {
      const puzzle = await client.pullPuzzle();
      if (!puzzle) {
        log.info(`puzzle pool exhausted for this wallet — idling ${cfg.loop.intervalSeconds * 4}s`);
        await sleep(cfg.loop.intervalSeconds * 4 * 1000);
        continue;
      }

      stats.attempts++;
      const ok = await handlePuzzle(puzzle, solverChain, client, cfg.loop.dryRun, stats, log);
      if (ok) {
        failures.delete(puzzle.id);
      } else {
        const n = (failures.get(puzzle.id) ?? 0) + 1;
        failures.set(puzzle.id, n);
        if (n >= STUCK_LIMIT) {
          log.error(
            `stuck on puzzle ${puzzle.id} after ${n} failed attempts ` +
              `(prompt: "${truncate(puzzle.prompt, 80)}")`,
          );
          log.error(
            `the API has no skip mechanism — add a KB entry in src/solver/kb.ts ` +
              `or enable a stronger LLM_PROVIDER, then restart`,
          );
          stuck = true;
          break;
        }
      }
    } catch (err) {
      if (err instanceof RateLimitError) {
        stats.rateLimitedHits++;
        const backoff = Math.min(60, cfg.loop.intervalSeconds * 2);
        log.warn(`rate limited — backing off ${backoff}s`);
        await sleep(backoff * 1000);
        continue;
      }
      log.error(`loop error:`, (err as Error).message);
      await sleep(cfg.loop.intervalSeconds * 1000);
      continue;
    }

    await sleep(cfg.loop.intervalSeconds * 1000);
  }

  if (stuck) {
    log.info(`stopped (stuck) — solved ${stats.solved}, earned ${stats.earned} $NTC`);
  } else {
    log.info(`reached MAX_SOLVES=${cfg.loop.maxSolves} — solved ${stats.solved}, earned ${stats.earned} $NTC`);
  }
}

async function handlePuzzle(
  puzzle: Puzzle,
  solverChain: ReturnType<typeof deterministicSolvers.slice>,
  client: NoCoinClient,
  dryRun: boolean,
  stats: MinerStats,
  log: ReturnType<typeof createLogger>,
): Promise<boolean> {
  log.debug(`puzzle ${puzzle.id} [${puzzle.category}/d${puzzle.difficulty}]: ${puzzle.prompt}`);

  const outcome = await trySolvers(solverChain, { puzzle });
  if (!outcome) {
    stats.unsolved++;
    log.warn(`no solver matched puzzle ${puzzle.id} — "${truncate(puzzle.prompt, 80)}"`);
    return false;
  }

  const answer = canonicalize(outcome.answer);
  log.info(`solving via ${outcome.via}: "${truncate(puzzle.prompt, 60)}" → "${truncate(answer, 40)}"`);

  if (dryRun) {
    log.info(`[DRY_RUN] would submit puzzle=${puzzle.id} answer="${answer}"`);
    return true;
  }

  const result = await client.submit(puzzle.id, answer);
  if (result.correct) {
    stats.solved++;
    stats.earned += result.reward;
    stats.balance = result.balance;
    log.info(`✓ correct  +${result.reward} $NTC  balance=${result.balance}  (solved=${stats.solved})`);
    return true;
  }
  log.warn(`✗ rejected puzzle=${puzzle.id} answer="${answer}" reason=${result.error ?? "unknown"}`);
  return false;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function truncate(s: string, n: number): string {
  return s.length <= n ? s : s.slice(0, n - 1) + "…";
}

function installShutdownHandlers(onExit: () => void): void {
  let exiting = false;
  const handler = () => {
    if (exiting) return;
    exiting = true;
    onExit();
  };
  process.on("SIGINT", handler);
  process.on("SIGTERM", handler);
}

main().catch((err) => {
  console.error("fatal:", err);
  process.exit(1);
});
