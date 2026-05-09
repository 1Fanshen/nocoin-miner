import type { Solver } from "./types.js";

/**
 * Pure-arithmetic solver for prompts like:
 *   "What is 17 * 23?"
 *   "Compute 2^16."
 *   "12 + 7 ="
 *
 * Only ints / basic ops are accepted to keep the surface tiny and safe —
 * we never `eval()` user content. Anything more exotic falls through.
 */
export const arithmeticSolver: Solver = {
  name: "arithmetic",
  async solve({ puzzle }) {
    const expr = extractExpression(puzzle.prompt);
    if (!expr) return null;
    const result = evalSafe(expr);
    return result == null ? null : String(result);
  },
};

function extractExpression(prompt: string): string | null {
  // Capture the longest contiguous arithmetic expression made of digits and
  // the operators + - * / ^ % ( ).
  const matches = prompt.match(/[0-9]+(?:\s*[+\-*/^%]\s*[0-9]+)+/g);
  if (!matches) return null;
  return matches.sort((a, b) => b.length - a.length)[0]!;
}

const TOKEN_RE = /\s*([0-9]+|[+\-*/^%()])/g;

/**
 * Tiny shunting-yard evaluator over integers. Returns null on any parse
 * failure or non-integer result. Caps result to safe-int range.
 */
function evalSafe(input: string): number | null {
  const tokens: string[] = [];
  let m: RegExpExecArray | null;
  let consumed = 0;
  TOKEN_RE.lastIndex = 0;
  while ((m = TOKEN_RE.exec(input)) !== null) {
    tokens.push(m[1]!);
    consumed = TOKEN_RE.lastIndex;
  }
  if (consumed !== input.length) return null;
  if (tokens.length === 0) return null;

  const prec: Record<string, number> = { "+": 1, "-": 1, "*": 2, "/": 2, "%": 2, "^": 3 };
  const rightAssoc = new Set(["^"]);
  const out: string[] = [];
  const ops: string[] = [];

  for (const t of tokens) {
    if (/^[0-9]+$/.test(t)) {
      out.push(t);
    } else if (t === "(") {
      ops.push(t);
    } else if (t === ")") {
      while (ops.length && ops[ops.length - 1] !== "(") out.push(ops.pop()!);
      if (!ops.length) return null;
      ops.pop();
    } else if (t in prec) {
      while (ops.length) {
        const top = ops[ops.length - 1]!;
        if (top === "(") break;
        const better = rightAssoc.has(t) ? prec[top]! > prec[t]! : prec[top]! >= prec[t]!;
        if (!better) break;
        out.push(ops.pop()!);
      }
      ops.push(t);
    } else {
      return null;
    }
  }
  while (ops.length) {
    const op = ops.pop()!;
    if (op === "(") return null;
    out.push(op);
  }

  const stack: number[] = [];
  for (const t of out) {
    if (/^[0-9]+$/.test(t)) {
      stack.push(parseInt(t, 10));
      continue;
    }
    const b = stack.pop();
    const a = stack.pop();
    if (a == null || b == null) return null;
    let r: number;
    switch (t) {
      case "+": r = a + b; break;
      case "-": r = a - b; break;
      case "*": r = a * b; break;
      case "/": if (b === 0) return null; r = Math.trunc(a / b); break;
      case "%": if (b === 0) return null; r = a % b; break;
      case "^": r = Math.pow(a, b); break;
      default: return null;
    }
    if (!Number.isFinite(r) || Math.abs(r) > Number.MAX_SAFE_INTEGER) return null;
    stack.push(r);
  }
  return stack.length === 1 ? stack[0]! : null;
}
