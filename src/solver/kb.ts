import type { Solver } from "./types.js";

/**
 * Static knowledge-base solver for puzzles that boil down to a single
 * canonical fact. Keep entries SHORT and unambiguous — answers go through
 * `canonicalize()` (lowercase + single-spaced) before submission.
 *
 * Each entry:
 *   - patterns: regexes that all must match (case-insensitive)
 *   - answer:   canonical answer string
 *
 * Add new entries here as you encounter new puzzle phrasings; this is the
 * cheapest possible solve path.
 */
interface KbEntry {
  patterns: RegExp[];
  answer: string;
}

const KB: KbEntry[] = [
  // ─── Bitcoin ────────────────────────────────────────────────────────
  { patterns: [/bitcoin/i, /whitepaper/i, /\b(year|when|published|released)\b/i], answer: "2008" },
  { patterns: [/bitcoin/i, /\b(launch|launched|genesis|mainnet|started)\b/i, /\byear\b/i], answer: "2009" },
  { patterns: [/bitcoin/i, /genesis block/i, /\b(year|when|date)\b/i], answer: "2009" },
  { patterns: [/bitcoin/i, /(creator|inventor|author|whitepaper.*by|who wrote)/i], answer: "satoshi nakamoto" },
  { patterns: [/bitcoin/i, /\bmax(imum)?\b/i, /(supply|coins|cap)/i], answer: "21000000" },
  { patterns: [/bitcoin/i, /halving/i, /\b(blocks|every|interval)\b/i], answer: "210000" },
  { patterns: [/bitcoin/i, /block time/i], answer: "10 minutes" },
  { patterns: [/bitcoin/i, /\b(ticker|symbol)\b/i], answer: "btc" },
  { patterns: [/bitcoin/i, /(consensus|algorithm|mining algo)/i], answer: "sha-256" },
  { patterns: [/bitcoin/i, /\bproof of\b/i], answer: "proof of work" },
  { patterns: [/bitcoin/i, /\bsmallest unit\b/i], answer: "satoshi" },
  { patterns: [/satoshis?\b/i, /\b1 ?btc\b/i], answer: "100000000" },

  // ─── Ethereum ───────────────────────────────────────────────────────
  { patterns: [/ethereum/i, /(launch|launched|mainnet|started|genesis)/i, /\byear\b/i], answer: "2015" },
  { patterns: [/ethereum/i, /(creator|founder|inventor|who created)/i], answer: "vitalik buterin" },
  { patterns: [/ethereum/i, /(merge|the merge)/i, /\byear\b/i], answer: "2022" },
  { patterns: [/ethereum/i, /\b(ticker|symbol|currency)\b/i], answer: "eth" },
  { patterns: [/ethereum/i, /(hash|hashing|address.*algo)/i], answer: "keccak-256" },
  { patterns: [/ether/i, /\b(smallest unit|atomic unit|smallest denomination)\b/i], answer: "wei" },
  { patterns: [/\b1 ?eth\b/i, /\bwei\b/i], answer: "1000000000000000000" },
  { patterns: [/ethereum/i, /\bproof of\b/i, /(post[- ]?merge|now|current)/i], answer: "proof of stake" },

  // ─── Solana ─────────────────────────────────────────────────────────
  { patterns: [/solana/i, /(launch|launched|mainnet|genesis)/i, /\byear\b/i], answer: "2020" },
  { patterns: [/solana/i, /(founder|creator|inventor)/i], answer: "anatoly yakovenko" },
  { patterns: [/solana/i, /\b(ticker|symbol)\b/i], answer: "sol" },
  { patterns: [/solana/i, /(consensus|hashing|core algo)/i], answer: "proof of history" },

  // ─── Crypto fundamentals ────────────────────────────────────────────
  { patterns: [/\bsha-?256\b/i, /(output|digest|hash).*(bits|length)/i], answer: "256" },
  { patterns: [/\bsha-?256\b/i, /(output|digest|hash).*(bytes)/i], answer: "32" },
  { patterns: [/\bsha-?256\b/i, /(output|digest|hash).*(hex|chars|characters)/i], answer: "64" },
  { patterns: [/\bsha-?1\b/i, /(output|digest).*(bits|length)/i], answer: "160" },
  { patterns: [/\bmd5\b/i, /(output|digest).*(bits|length)/i], answer: "128" },
  { patterns: [/\bkeccak-?256\b/i, /(output|digest).*(bits)/i], answer: "256" },

  // ─── Cypherpunk / general lore ──────────────────────────────────────
  { patterns: [/\bdpr?k\b|north korea/i, /quantum.*(qubit|bit)/i], answer: "4096" },
  { patterns: [/genesis block/i, /bitcoin/i, /(date|when)/i], answer: "2009-01-03" },

  // ─── Crypto key-space / pow-of-2 questions ──────────────────────────
  { patterns: [/256[- ]?bit/i, /(private key|key)/i, /power of 2/i], answer: "2^256" },
  { patterns: [/256[- ]?bit/i, /(private key|key)/i, /how many/i], answer: "2^256" },
  { patterns: [/128[- ]?bit/i, /how many/i, /power of 2/i], answer: "2^128" },
  { patterns: [/512[- ]?bit/i, /how many/i, /power of 2/i], answer: "2^512" },

  // ─── EVM chain IDs ──────────────────────────────────────────────────
  { patterns: [/\bbase\b/i, /chain[ -]?id/i, /mainnet/i], answer: "8453" },
  { patterns: [/\bbase[- ]sepolia\b/i, /chain[ -]?id/i], answer: "84532" },
  { patterns: [/ethereum/i, /chain[ -]?id/i, /mainnet/i], answer: "1" },
  { patterns: [/\bsepolia\b/i, /chain[ -]?id/i], answer: "11155111" },
  { patterns: [/polygon/i, /chain[ -]?id/i, /mainnet/i], answer: "137" },
  { patterns: [/\b(bsc|binance smart chain|bnb)\b/i, /chain[ -]?id/i], answer: "56" },
  { patterns: [/arbitrum/i, /chain[ -]?id/i, /(one|mainnet)/i], answer: "42161" },
  { patterns: [/optimism/i, /chain[ -]?id/i, /mainnet/i], answer: "10" },
  { patterns: [/avalanche/i, /chain[ -]?id/i, /(c[- ]?chain|mainnet)/i], answer: "43114" },
  { patterns: [/zksync/i, /chain[ -]?id/i, /(era|mainnet)/i], answer: "324" },
  { patterns: [/scroll/i, /chain[ -]?id/i, /mainnet/i], answer: "534352" },
  { patterns: [/linea/i, /chain[ -]?id/i, /mainnet/i], answer: "59144" },
  { patterns: [/blast/i, /chain[ -]?id/i, /mainnet/i], answer: "81457" },
  { patterns: [/celo/i, /chain[ -]?id/i, /mainnet/i], answer: "42220" },
  { patterns: [/fantom/i, /chain[ -]?id/i, /(opera|mainnet)/i], answer: "250" },
  { patterns: [/gnosis/i, /chain[ -]?id/i], answer: "100" },

  // ─── Post-quantum cryptography (NIST 2024 standards) ────────────────
  // FIPS 203 (Aug 2024) = ML-KEM (Kyber) — key encapsulation
  // FIPS 204 (Aug 2024) = ML-DSA (Dilithium) — primary signature
  // FIPS 205 (Aug 2024) = SLH-DSA (SPHINCS+) — hash-based signature
  { patterns: [/post[- ]?quantum/i, /signature/i, /nist/i, /2024/i], answer: "ml-dsa" },
  { patterns: [/post[- ]?quantum/i, /key (encapsulation|exchange)/i, /nist/i, /2024/i], answer: "ml-kem" },
  { patterns: [/\bfips ?203\b/i], answer: "ml-kem" },
  { patterns: [/\bfips ?204\b/i], answer: "ml-dsa" },
  { patterns: [/\bfips ?205\b/i], answer: "slh-dsa" },
  { patterns: [/dilithium/i, /(also known as|aka|standardized as)/i], answer: "ml-dsa" },
  { patterns: [/kyber/i, /(also known as|aka|standardized as)/i], answer: "ml-kem" },
  { patterns: [/sphincs/i, /(also known as|aka|standardized as)/i], answer: "slh-dsa" },
];

export const knowledgeBaseSolver: Solver = {
  name: "kb",
  async solve({ puzzle }) {
    for (const entry of KB) {
      if (entry.patterns.every((re) => re.test(puzzle.prompt))) {
        return entry.answer;
      }
    }
    return null;
  },
};
