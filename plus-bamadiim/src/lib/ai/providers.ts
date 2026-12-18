/**
 * Flexible AI provider layer. OpenAI and Anthropic via their HTTP APIs; a local sandbox provider
 * is used whenever no key is configured, and its output is clearly labeled as such.
 */
export interface ChatMessage { role: "system" | "user" | "assistant"; content: string }
export interface CompletionResult { text: string; inputTokens: number; outputTokens: number; costUsd: number; provider: string; model: string }

export interface AIProvider {
  key: "sandbox" | "openai" | "anthropic";
  available(): boolean;
  complete(messages: ChatMessage[], opts: { model?: string; maxTokens?: number }): Promise<CompletionResult>;
}

// Approximate USD per 1M tokens (configure as prices change).
const PRICES: Record<string, [number, number]> = {
  "gpt-4o-mini": [0.15, 0.6],
  "gpt-4o": [2.5, 10],
  "claude-sonnet-5-5": [3, 15],
  "claude-haiku-5-5": [1, 5],
  sandbox: [0, 0],
};

export function estimateCost(model: string, input: number, output: number) {
  const [i, o] = PRICES[model] ?? [3, 15];
  return (input * i + output * o) / 1_000_000;
}

const approxTokens = (s: string) => Math.ceil(s.length / 3.5);

export const sandboxAI: AIProvider = {
  key: "sandbox",
  available: () => true,
  async complete(messages) {
    const system = messages.find((m) => m.role === "system")?.content ?? "";
    const user = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
    const dataBlock = system.split("<data>")[1]?.split("</data>")[0]?.trim();
    const lines = [
      "🧪 תשובת Sandbox (לא חובר ספק AI — זוהי תשובה מקומית שנבנתה מהנתונים המורשים בלבד).",
      "",
      `בקשה: ${user.slice(0, 200)}`,
    ];
    if (dataBlock) {
      lines.push("", "נתונים רלוונטיים שזמינים לסוכן:");
      try {
        const data = JSON.parse(dataBlock) as Record<string, unknown>;
        for (const [k, v] of Object.entries(data).slice(0, 12)) lines.push(`• ${k}: ${typeof v === "object" ? JSON.stringify(v).slice(0, 160) : String(v)}`);
      } catch {
        lines.push(dataBlock.slice(0, 600));
      }
    }
    lines.push("", "לחיבור ניתוח אמיתי יש להגדיר OPENAI_API_KEY או ANTHROPIC_API_KEY.");
    const text = lines.join("\n");
    return { text, inputTokens: approxTokens(system + user), outputTokens: approxTokens(text), costUsd: 0, provider: "sandbox", model: "sandbox" };
  },
};

export const openaiAI: AIProvider = {
  key: "openai",
  available: () => !!process.env.OPENAI_API_KEY,
  async complete(messages, opts) {
    const model = opts.model && opts.model !== "sandbox" ? opts.model : process.env.OPENAI_MODEL ?? "gpt-4o-mini";
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: JSON.stringify({ model, messages, max_tokens: opts.maxTokens ?? 800 }),
    });
    if (!res.ok) throw new Error(`OpenAI error ${res.status}`);
    const j = (await res.json()) as { choices: { message: { content: string } }[]; usage: { prompt_tokens: number; completion_tokens: number } };
    return { text: j.choices[0]?.message.content ?? "", inputTokens: j.usage.prompt_tokens, outputTokens: j.usage.completion_tokens, costUsd: estimateCost(model, j.usage.prompt_tokens, j.usage.completion_tokens), provider: "openai", model };
  },
};

export const anthropicAI: AIProvider = {
  key: "anthropic",
  available: () => !!process.env.ANTHROPIC_API_KEY,
  async complete(messages, opts) {
    const model = opts.model && opts.model !== "sandbox" ? opts.model : process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5";
    const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY!, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model, system, max_tokens: opts.maxTokens ?? 800, messages: messages.filter((m) => m.role !== "system") }),
    });
    if (!res.ok) throw new Error(`Anthropic error ${res.status}`);
    const j = (await res.json()) as { content: { type: string; text?: string }[]; usage: { input_tokens: number; output_tokens: number } };
    const text = j.content.filter((c) => c.type === "text").map((c) => c.text).join("");
    return { text, inputTokens: j.usage.input_tokens, outputTokens: j.usage.output_tokens, costUsd: estimateCost(model, j.usage.input_tokens, j.usage.output_tokens), provider: "anthropic", model };
  },
};

export function resolveProvider(preferred: string): AIProvider {
  if (preferred === "openai" && openaiAI.available()) return openaiAI;
  if (preferred === "anthropic" && anthropicAI.available()) return anthropicAI;
  return sandboxAI;
}
