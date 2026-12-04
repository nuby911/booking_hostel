import { env } from "./env";
import { AppError } from "../middlewares/error.middleware";

export interface GeminiFunctionDeclaration {
  name: string;
  description: string;
  parameters: {
    type: "OBJECT";
    properties: Record<string, unknown>;
    required?: string[];
  };
}

export interface GeminiPart {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  functionCall?: {
    name: string;
    args?: Record<string, unknown>;
  };
  functionResponse?: {
    name: string;
    response: Record<string, unknown>;
  };
  [key: string]: unknown;
}

export interface GeminiContent {
  role: "user" | "model";
  parts: GeminiPart[];
}

export interface AiTurnInput {
  systemInstruction: string;
  contents: GeminiContent[];
  tools?: GeminiFunctionDeclaration[];
  temperature?: number;
}

export interface AiFunctionCall {
  name: string;
  args: Record<string, unknown>;
}

export interface AiTurnResult {
  text: string;
  functionCalls: AiFunctionCall[];
  /** Preserved verbatim for Gemini 3.x multi-turn function calling (keeps thoughtSignature). */
  rawModelParts: GeminiPart[];
}

export interface AiGateway {
  generateTurn(input: AiTurnInput): Promise<AiTurnResult>;
}

export function createGeminiGateway(options?: {
  apiKey?: string;
  model?: string;
}): AiGateway {
  const apiKey = options?.apiKey ?? env.GEMINI_API_KEY ?? "";
  const model = options?.model ?? env.GEMINI_MODEL;

  return {
    async generateTurn(input: AiTurnInput): Promise<AiTurnResult> {
      if (!apiKey.trim()) {
        throw new AppError(503, "Layanan Asisten AI belum dikonfigurasi");
      }

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const body: Record<string, unknown> = {
        system_instruction: {
          parts: [{ text: input.systemInstruction }],
        },
        contents: input.contents,
        generationConfig: {
          temperature: input.temperature ?? 0.3,
          maxOutputTokens: 700,
        },
      };

      if (input.tools && input.tools.length > 0) {
        body.tools = [{ functionDeclarations: input.tools }];
      }

      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(body),
      });

      const payload = (await res.json().catch(() => null)) as {
        candidates?: Array<{
          content?: {
            role?: string;
            parts?: GeminiPart[];
          };
          finishReason?: string;
        }>;
        error?: { code?: number; message?: string; status?: string };
      } | null;

      if (!res.ok) {
        const msg = payload?.error?.message || `HTTP ${res.status}`;
        if (res.status === 429) {
          throw new AppError(
            429,
            "Kuota Asisten AI sedang penuh, coba sebentar lagi"
          );
        }
        throw new AppError(502, `Gagal menghubungi Asisten AI (${msg})`);
      }

      const rawModelParts = payload?.candidates?.[0]?.content?.parts ?? [];
      const textChunks: string[] = [];
      const functionCalls: AiFunctionCall[] = [];

      for (const part of rawModelParts) {
        if (part.functionCall?.name) {
          functionCalls.push({
            name: part.functionCall.name,
            args: part.functionCall.args ?? {},
          });
        } else if (typeof part.text === "string" && !part.thought) {
          textChunks.push(part.text);
        }
      }

      return {
        text: textChunks.join("").trim(),
        functionCalls,
        rawModelParts,
      };
    },
  };
}
