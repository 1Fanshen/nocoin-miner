import { createHash } from "node:crypto";
import { keccak_256 } from "@noble/hashes/sha3.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import type { Solver, SolveContext } from "./types.js";

type HashAlgo =
  | "md5"
  | "sha1"
  | "sha224"
  | "sha256"
  | "sha384"
  | "sha512"
  | "keccak256";

/**
 * Hash-prefix solver.
 *
 * Handles prompts of the shape:
 *   "<algo> hash of <input> starts with which <N> hex characters?"
 *   "What are the first <N> hex chars of <algo>(<input>)?"
 *   "Solve: keccak256("abc") starts with 0x?"
 */
export const hashPrefixSolver: Solver = {
  name: "hash-prefix",
  async solve({ puzzle }: SolveContext) {
    const p = puzzle.prompt.toLowerCase();

    const algo = detectAlgo(p);
    if (!algo) return null;

    const input = detectInput(puzzle.prompt);
    if (input == null) return null;

    const digest = hashHex(algo, input);

    // "starts with 0x?" / "starts with 0x" with no length specified means
    // the puzzle wants the conventional short prefix; we default to 6
    // hex chars and tag a "0x" prefix.
    const wantsHexLiteral = /\b0x\?/.test(p) || /starts with 0x\b/.test(p);
    const n = detectHexLength(p) ?? (wantsHexLiteral ? 6 : 6);
    if (n <= 0 || n > 128) return null;

    const wantSuffix = /\b(end|ends|last|suffix|trailing)\b/.test(p);
    const slice = wantSuffix ? digest.slice(-n) : digest.slice(0, n);
    return wantsHexLiteral ? `0x${slice}` : slice;
  },
};

function detectAlgo(p: string): HashAlgo | null {
  if (/keccak-?256/.test(p)) return "keccak256";
  if (/sha-?512/.test(p)) return "sha512";
  if (/sha-?384/.test(p)) return "sha384";
  if (/sha-?224/.test(p)) return "sha224";
  if (/sha-?256/.test(p)) return "sha256";
  if (/sha-?1\b/.test(p)) return "sha1";
  if (/\bmd5\b/.test(p)) return "md5";
  return null;
}

function hashHex(algo: HashAlgo, input: string): string {
  if (algo === "keccak256") {
    return bytesToHex(keccak_256(new TextEncoder().encode(input)));
  }
  return createHash(algo).update(input, "utf8").digest("hex");
}

function detectHexLength(p: string): number | null {
  // "first N", "starts with N", "N hex characters/chars/digits"
  const m =
    p.match(/\b(?:first|starts? with|leading|initial|last|ends? with|trailing)\s+(\d{1,3})\b/) ??
    p.match(/\b(\d{1,3})\s+hex\b/);
  return m ? parseInt(m[1]!, 10) : null;
}

/**
 * Detect the message input the puzzle wants us to hash.
 * Heuristics in priority order:
 *   1. Function-call form: `algo("input")` — tolerates doubled quotes
 *      like `keccak256(""abc"")` produced by JSON serialization quirks.
 *   2. Single-quoted string ("...", '...', `...`, “...”).
 *   3. "empty string" → "".
 *   4. The single-token literal after "of" (e.g. "of hello").
 */
function detectInput(prompt: string): string | null {
  const fn = prompt.match(/\b[A-Za-z]\w*\s*\(\s*"+([^"]*)"+\s*\)/);
  if (fn) return fn[1]!;

  if (/empty string/i.test(prompt)) return "";

  const quoted =
    prompt.match(/[“"]([^”"]+)[”"]/) ??
    prompt.match(/'([^']+)'/) ??
    prompt.match(/`([^`]+)`/);
  if (quoted) return quoted[1]!;

  const m = prompt.match(/\bof\s+([A-Za-z0-9_\-]+)\b/i);
  if (m && !/^the$/i.test(m[1]!)) return m[1]!;

  return null;
}
