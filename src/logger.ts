import type { LogLevel } from "./config.js";

const LEVELS: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

export interface Logger {
  debug: (...args: unknown[]) => void;
  info: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
}

export function createLogger(level: LogLevel): Logger {
  const threshold = LEVELS[level] ?? LEVELS.info;
  const ts = () => new Date().toISOString().slice(11, 19);

  const log =
    (lvl: LogLevel, sink: (...a: unknown[]) => void) =>
    (...args: unknown[]) => {
      if (LEVELS[lvl] < threshold) return;
      sink(`[${ts()}] [${lvl.toUpperCase().padEnd(5)}]`, ...args);
    };

  return {
    debug: log("debug", console.log),
    info: log("info", console.log),
    warn: log("warn", console.warn),
    error: log("error", console.error),
  };
}
