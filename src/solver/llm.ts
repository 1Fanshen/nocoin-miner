import type { LlmDriver } from "../llm.js";
import type { Solver } from "./types.js";

const SYSTEM_PROMPT = `You are a deterministic puzzle solver for a crypto trivia mining game.

Rules:
1. Output ONLY the final answer, no explanation, no preamble, no quotes, no punctuation around it.
2. Use lowercase. Keep numbers as plain digits (e.g. "2008", "21000000", not "twenty-one million").
3. If asked for the first/last N hex characters of a hash, output exactly those N lowercase hex chars.
4. If asked for a year, output the 4-digit year only.
5. If asked for a person's name, output it lowercase, no titles ("satoshi nakamoto").
6. If unsure, give your single best guess — partial credit is impossible, so commit.`;

const USER_TEMPLATE = (prompt: string, category: string) =>
  `Category: ${category}
Puzzle: ${prompt}

Answer:`;

/** Wrap any LlmDriver as a fallback Solver. */
export function llmSolver(driver: LlmDriver): Solver {
  return {
    name: `llm:${driver.provider}/${driver.model}`,
    async solve({ puzzle }) {
      if (driver.provider === "none") return null;
      const raw = await driver.complete(
        SYSTEM_PROMPT,
        USER_TEMPLATE(puzzle.prompt, puzzle.category),
      );
      return cleanResponse(raw);
    },
  };
}

/**
 * LLMs sometimes echo "Answer: " or wrap output in quotes / code fences /
 * markdown bullets. Strip the obvious noise. Final canonicalization (lower
 * + collapse whitespace) is performed by the caller via `canonicalize()`.
 */
function cleanResponse(raw: string): string {
  let s = raw.trim();
  if (!s) return "";

  s = s.replace(/^```[a-zA-Z]*\n?/, "").replace(/\n?```$/, "");
  s = s.replace(/^(?:answer|final answer|result)\s*[:\-]\s*/i, "");
  s = s.replace(/^[-*•]\s+/, "");
  s = s.replace(/^["'`“‘](.*)["'`”’]$/s, "$1");
  s = s.split(/\r?\n/)[0]!.trim();
  return s;
}
