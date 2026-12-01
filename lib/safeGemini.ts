import type { GoogleGenAI } from "@google/genai";

type GenerateContentParams = Parameters<GoogleGenAI["models"]["generateContent"]>[0];
type GenerateContentResult = Awaited<ReturnType<GoogleGenAI["models"]["generateContent"]>>;

function isTransientError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { status?: number; code?: number; message?: string };
  const status = err.status ?? err.code;
  if (status === 503 || status === 429) return true;

  const message = typeof err.message === "string" ? err.message : "";
  return (
    message.includes("UNAVAILABLE") ||
    message.includes("high demand") ||
    message.includes("429") ||
    message.includes("503")
  );
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function safeGenerateContent(
  ai: GoogleGenAI,
  params: Omit<GenerateContentParams, "model"> & { model?: string }
): Promise<GenerateContentResult | null> {
  const primaryModel = params.model || "gemini-3.8-flash";

  try {
    return await ai.models.generateContent({
      ...params,
      model: primaryModel,
    });
  } catch (error) {
    if (isTransientError(error)) {
      console.warn(
        `Gemini transient error on ${primaryModel}; retrying with gemini-2.5-flash in 600ms`
      );
      await delay(600);
      try {
        return await ai.models.generateContent({
          ...params,
          model: "gemini-2.5-flash",
        });
      } catch (retryError) {
        console.warn("Gemini fallback retry failed:", retryError);
        return null;
      }
    }

    console.warn("Gemini request failed:", error);
    return null;
  }
}

export function parseGeminiJson<T = unknown>(rawText: string): T | null {
  if (!rawText) return null;

  const cleaned = rawText
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    return null;
  }

  const jsonSlice = cleaned.slice(firstBrace, lastBrace + 1);
  try {
    return JSON.parse(jsonSlice) as T;
  } catch (err) {
    console.warn("Malformed Gemini JSON response:", err);
    return null;
  }
}
