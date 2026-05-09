import type { Solver } from "./types.js";

/**
 * Base64 encode/decode solver.
 *
 *   "Base64 encode 'hello'"
 *   "Decode the base64 string aGVsbG8="
 */
export const base64Solver: Solver = {
  name: "base64",
  async solve({ puzzle }) {
    const p = puzzle.prompt;
    const lower = p.toLowerCase();
    if (!/base[ -]?64/.test(lower)) return null;

    const quoted = p.match(/[“"]([^”"]+)[”"]/) ?? p.match(/'([^']+)'/) ?? p.match(/`([^`]+)`/);
    if (!quoted) return null;
    const arg = quoted[1]!;

    if (/\b(decode|decoded|decoding)\b/.test(lower)) {
      try {
        return Buffer.from(arg, "base64").toString("utf8");
      } catch {
        return null;
      }
    }
    if (/\b(encode|encoded|encoding)\b/.test(lower)) {
      return Buffer.from(arg, "utf8").toString("base64");
    }
    return null;
  },
};

/**
 * Hex encode/decode solver.
 *
 *   "Hex encode 'abc'"
 *   "Decode the hex string 616263"
 */
export const hexSolver: Solver = {
  name: "hex-codec",
  async solve({ puzzle }) {
    const p = puzzle.prompt;
    const lower = p.toLowerCase();
    if (!/\bhex(adecimal)?\b/.test(lower)) return null;

    const quoted = p.match(/[“"]([^”"]+)[”"]/) ?? p.match(/'([^']+)'/) ?? p.match(/`([^`]+)`/);
    if (!quoted) return null;
    const arg = quoted[1]!;

    if (/\b(decode|decoded)\b/.test(lower)) {
      if (!/^[0-9a-fA-F]+$/.test(arg) || arg.length % 2 !== 0) return null;
      try {
        return Buffer.from(arg, "hex").toString("utf8");
      } catch {
        return null;
      }
    }
    if (/\b(encode|encoded)\b/.test(lower)) {
      return Buffer.from(arg, "utf8").toString("hex");
    }
    return null;
  },
};
