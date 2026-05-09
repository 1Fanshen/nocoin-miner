import { hashPrefixSolver } from "./hash.js";
import { knowledgeBaseSolver } from "./kb.js";
import { arithmeticSolver } from "./arithmetic.js";
import { base64Solver, hexSolver } from "./codec.js";
import type { Solver } from "./types.js";

export type { Solver, SolveContext, SolveOutcome } from "./types.js";
export { trySolvers } from "./types.js";

/**
 * Default deterministic solver chain.
 *
 * Order matters: cheaper / more-specific solvers go first so an LLM call
 * is only made for genuinely novel prompts.
 */
export const deterministicSolvers: readonly Solver[] = [
  hashPrefixSolver,
  arithmeticSolver,
  base64Solver,
  hexSolver,
  knowledgeBaseSolver,
];
