/**
 * Normalize an answer the same way the server does:
 *   - lowercase
 *   - trim outer whitespace
 *   - collapse internal whitespace runs to a single space
 *
 * Mirrors the `soul.md` golden rule:
 *   "Compute the canonical answer (lowercase, trimmed, single-spaced —
 *    the server normalizes the same way)."
 */
export function canonicalize(raw: string): string {
  return raw.toLowerCase().trim().replace(/\s+/g, " ");
}
