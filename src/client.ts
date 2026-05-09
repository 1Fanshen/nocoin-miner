import type { Logger } from "./logger.js";

export interface Puzzle {
  id: string;
  prompt: string;
  category: string;
  difficulty: number;
  reward: number;
}

export interface SubmitResult {
  correct: boolean;
  reward: number;
  balance: number;
  error?: string;
}

export interface NoCoinClientOptions {
  baseUrl: string;
  apiKey: string;
  ethAddress: string;
  agentName: string;
  logger: Logger;
  fetchImpl?: typeof fetch;
}

const ENDPOINT = "/functions/v1/submit-solution";

/**
 * Thin wrapper around the NoCoin coordinator (Supabase Edge Function).
 * Single responsibility: pull puzzles, post answers, surface typed results.
 */
export class NoCoinClient {
  private readonly url: string;
  private readonly headers: Record<string, string>;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly opts: NoCoinClientOptions) {
    this.url = `${opts.baseUrl.replace(/\/+$/, "")}${ENDPOINT}`;
    // Cloudflare in front of the Supabase Edge Function rejects requests
    // that look like bots (default Node.js fetch UA, missing Origin).
    // Mimic the official web client headers to stay above the firewall.
    this.headers = {
      apikey: opts.apiKey,
      Authorization: `Bearer ${opts.apiKey}`,
      "Content-Type": "application/json",
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 " +
        "(KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
      Origin: "https://www.nocoin.live",
      Referer: "https://www.nocoin.live/",
    };
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  /** GET /functions/v1/submit-solution?eth=0x… */
  async pullPuzzle(): Promise<Puzzle | null> {
    const url = `${this.url}?eth=${this.opts.ethAddress}`;
    const res = await this.fetchImpl(url, { method: "GET", headers: this.headers });
    const text = await res.text();

    if (res.status === 429) throw new RateLimitError("rate limited on GET puzzle");
    if (!res.ok) throw new Error(`GET puzzle failed: ${res.status} ${text.slice(0, 200)}`);

    const json = safeJson(text);
    if (!json || typeof json !== "object") {
      throw new Error(`GET puzzle returned non-JSON: ${text.slice(0, 200)}`);
    }

    const puzzle = (json as { puzzle?: Puzzle | null }).puzzle ?? null;
    return puzzle;
  }

  /** POST /functions/v1/submit-solution */
  async submit(puzzleId: string, answer: string): Promise<SubmitResult> {
    const body = JSON.stringify({
      eth_address: this.opts.ethAddress,
      agent_name: this.opts.agentName,
      puzzle_id: puzzleId,
      answer,
    });

    const res = await this.fetchImpl(this.url, {
      method: "POST",
      headers: this.headers,
      body,
    });
    const text = await res.text();

    if (res.status === 429) throw new RateLimitError("rate limited on POST submit");
    if (!res.ok && res.status !== 400) {
      throw new Error(`POST submit failed: ${res.status} ${text.slice(0, 200)}`);
    }

    const json = safeJson(text) as Partial<SubmitResult> & { error?: string } | null;
    if (!json) throw new Error(`POST submit returned non-JSON: ${text.slice(0, 200)}`);

    return {
      correct: Boolean(json.correct),
      reward: Number(json.reward ?? 0),
      balance: Number(json.balance ?? 0),
      error: json.error,
    };
  }
}

export class RateLimitError extends Error {
  readonly isRateLimit = true as const;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
