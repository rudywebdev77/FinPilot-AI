const DEFAULT_MODEL = "gemini-3.5-flash-lite";

export function getGeminiKey(): string | null {
  const key = (
    process.env.GEMINI_API_KEY ||
    process.env.Gemini_API_KEY ||
    process.env.GEMINI_KEY ||
    ""
  ).trim();
  return key ? key : null;
}

interface CallGeminiOptions {
  system?: string;
  prompt: string;
  inlineData?: { mimeType: string; data: string };
  json?: boolean;
  temperature?: number;
  timeoutMs?: number;
}

export async function callGemini(opts: CallGeminiOptions): Promise<string> {
  const key = getGeminiKey();
  if (!key) throw new Error("GEMINI_API_KEY is not set");

  const configuredModel = process.env.GEMINI_MODEL?.trim();
  const modelsToTry =
    configuredModel && configuredModel !== DEFAULT_MODEL
      ? [configuredModel, DEFAULT_MODEL]
      : [DEFAULT_MODEL];

  let lastError: Error | null = null;

  for (const model of modelsToTry) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 20000);

    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": key,
          },
          body: JSON.stringify({
            ...(opts.system
              ? { systemInstruction: { parts: [{ text: opts.system }] } }
              : {}),
            contents: [
              {
                role: "user",
                parts: [
                  ...(opts.inlineData ? [{ inlineData: opts.inlineData }] : []),
                  { text: opts.prompt },
                ],
              },
            ],
            generationConfig: {
              temperature: opts.temperature ?? 0.2,
              ...(opts.json ? { responseMimeType: "application/json" } : {}),
            },
          }),
          signal: controller.signal,
        }
      );

      if (!res.ok) {
        const detail = await res.text().catch(() => "");
        lastError = new Error(`Gemini ${res.status}: ${detail.slice(0, 200)}`);
        if (res.status === 404 && model !== DEFAULT_MODEL) {
          continue;
        }
        throw lastError;
      }

      const data = await res.json();
      const text: string =
        data?.candidates?.[0]?.content?.parts
          ?.map((p: any) => p?.text || "")
          .join("") || "";

      if (!text.trim()) throw new Error("Gemini returned an empty response");
      return text;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError || new Error("Gemini call failed");
}