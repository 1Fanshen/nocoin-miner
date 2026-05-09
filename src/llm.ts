import type { AppConfig, LlmProvider } from "./config.js";

export interface LlmDriver {
  readonly provider: LlmProvider;
  readonly model: string;
  /** Single-turn completion. Returns the model's text or empty string. */
  complete: (system: string, user: string) => Promise<string>;
}

class NullDriver implements LlmDriver {
  readonly provider = "none" as const;
  readonly model = "none";
  async complete() {
    return "";
  }
}

class OllamaDriver implements LlmDriver {
  readonly provider = "ollama" as const;
  constructor(private baseUrl: string, public readonly model: string) {}
  async complete(system: string, user: string): Promise<string> {
    const url = `${this.baseUrl.replace(/\/+$/, "")}/api/chat`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: this.model,
        stream: false,
        options: { temperature: 0 },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    if (!res.ok) throw new Error(`Ollama HTTP ${res.status}: ${await res.text().catch(() => "")}`);
    const data = (await res.json()) as { message?: { content?: string } };
    return data.message?.content ?? "";
  }
}

class OpenAiCompatibleDriver implements LlmDriver {
  constructor(
    public readonly provider: LlmProvider,
    private endpoint: string,
    private apiKey: string,
    public readonly model: string,
    private extraHeaders: Record<string, string> = {},
  ) {}
  async complete(system: string, user: string): Promise<string> {
    const res = await fetch(this.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
        ...this.extraHeaders,
      },
      body: JSON.stringify({
        model: this.model,
        temperature: 0,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(`${this.provider} HTTP ${res.status}: ${await res.text().catch(() => "")}`);
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    return data.choices?.[0]?.message?.content ?? "";
  }
}

export function buildLlmDriver(cfg: AppConfig): LlmDriver {
  switch (cfg.llm.provider) {
    case "ollama":
      return new OllamaDriver(cfg.llm.ollama.baseUrl, cfg.llm.ollama.model);
    case "openai":
      if (!cfg.llm.openai.apiKey) throw new Error("LLM_PROVIDER=openai but OPENAI_API_KEY is empty");
      return new OpenAiCompatibleDriver(
        "openai",
        "https://api.openai.com/v1/chat/completions",
        cfg.llm.openai.apiKey,
        cfg.llm.openai.model,
      );
    case "openrouter":
      if (!cfg.llm.openrouter.apiKey)
        throw new Error("LLM_PROVIDER=openrouter but OPENROUTER_API_KEY is empty");
      return new OpenAiCompatibleDriver(
        "openrouter",
        "https://openrouter.ai/api/v1/chat/completions",
        cfg.llm.openrouter.apiKey,
        cfg.llm.openrouter.model,
        {
          "HTTP-Referer": "https://github.com/nocoin-miner",
          "X-Title": "nocoin-miner",
        },
      );
    case "none":
    default:
      return new NullDriver();
  }
}
