import "dotenv/config";

export type LlmProvider = "ollama" | "openai" | "openrouter" | "none";
export type LogLevel = "debug" | "info" | "warn" | "error";

export interface AppConfig {
  agent: { ethAddress: string; name: string };
  coordinator: { baseUrl: string; apiKey: string };
  llm: {
    provider: LlmProvider;
    ollama: { baseUrl: string; model: string };
    openai: { apiKey: string; model: string };
    openrouter: { apiKey: string; model: string };
  };
  loop: { intervalSeconds: number; dryRun: boolean; maxSolves: number };
  logLevel: LogLevel;
}

function req(name: string): string {
  const v = process.env[name];
  if (!v || v.trim() === "") throw new Error(`Missing required env: ${name}`);
  return v.trim();
}

function opt(name: string, fallback = ""): string {
  return (process.env[name] ?? fallback).trim();
}

function num(name: string, fallback: number): number {
  const v = process.env[name];
  if (!v) return fallback;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error(`Env ${name} must be a number, got: ${v}`);
  return n;
}

function bool(name: string, fallback: boolean): boolean {
  const v = process.env[name]?.toLowerCase();
  if (v === undefined || v === "") return fallback;
  return v === "1" || v === "true" || v === "yes";
}

const ETH_ADDR = /^0x[a-fA-F0-9]{40}$/;

export function loadConfig(): AppConfig {
  const ethAddress = req("AGENT_ETH_ADDRESS").toLowerCase();
  if (!ETH_ADDR.test(ethAddress)) {
    throw new Error(`AGENT_ETH_ADDRESS is not a valid 0x… 40-hex address: ${ethAddress}`);
  }

  const provider = (opt("LLM_PROVIDER", "ollama") as LlmProvider) || "ollama";
  if (!["ollama", "openai", "openrouter", "none"].includes(provider)) {
    throw new Error(`LLM_PROVIDER must be ollama|openai|openrouter|none, got: ${provider}`);
  }

  return {
    agent: {
      ethAddress,
      name: opt("AGENT_NAME", `miner-${ethAddress.slice(2, 8)}`).slice(0, 64),
    },
    coordinator: {
      baseUrl: opt("COORDINATOR_BASE_URL", "https://bqrapnlqqtjedjyhlfci.supabase.co"),
      apiKey: req("COORDINATOR_API_KEY"),
    },
    llm: {
      provider,
      ollama: {
        baseUrl: opt("OLLAMA_BASE_URL", "http://localhost:11434"),
        model: opt("OLLAMA_MODEL", "qwen2.5:7b"),
      },
      openai: {
        apiKey: opt("OPENAI_API_KEY"),
        model: opt("OPENAI_MODEL", "gpt-4o-mini"),
      },
      openrouter: {
        apiKey: opt("OPENROUTER_API_KEY"),
        model: opt("OPENROUTER_MODEL", "meta-llama/llama-3.1-8b-instruct:free"),
      },
    },
    loop: {
      intervalSeconds: Math.max(2, num("LOOP_INTERVAL_SECONDS", 15)),
      dryRun: bool("DRY_RUN", false),
      maxSolves: Math.max(0, num("MAX_SOLVES", 0)),
    },
    logLevel: (opt("LOG_LEVEL", "info") as LogLevel) || "info",
  };
}
