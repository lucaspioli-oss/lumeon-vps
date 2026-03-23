import OpenAI from "openai";

// Singleton OpenAI client — reused across all API routes
const globalForOpenAI = globalThis as typeof globalThis & { openai: OpenAI | undefined };

export const openai = globalForOpenAI.openai ?? new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

if (process.env.NODE_ENV !== "production") globalForOpenAI.openai = openai;
