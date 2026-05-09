import type { Puzzle } from "../client.js";

export interface SolveContext {
  puzzle: Puzzle;
}

export interface Solver {
  readonly name: string;
  /** Return the answer string, or null if this solver cannot handle the puzzle. */
  solve: (ctx: SolveContext) => Promise<string | null>;
}

export interface SolveOutcome {
  answer: string;
  via: string;
}

/** Try each solver in order; first non-null answer wins. */
export async function trySolvers(
  solvers: Solver[],
  ctx: SolveContext,
): Promise<SolveOutcome | null> {
  for (const s of solvers) {
    try {
      const answer = await s.solve(ctx);
      if (answer != null && answer.trim() !== "") {
        return { answer, via: s.name };
      }
    } catch {
      // A failing solver should never poison the chain — keep trying.
    }
  }
  return null;
}
