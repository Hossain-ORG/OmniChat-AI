/**
 * AI providers a Super Admin can add keys for (src/lib/ai-keys.ts). Every one of them speaks the
 * OpenAI chat-completions format, so the same client code drives all of them. Safe to import in
 * client components: no secrets, no server-only modules.
 */

export const AI_PROVIDER_IDS = ["gemini", "openai", "groq", "deepseek", "openrouter", "custom"] as const;
export type AiProviderId = (typeof AI_PROVIDER_IDS)[number];

export const AI_KEY_PURPOSES = ["ALL", "TEXT", "MEDIA"] as const;
export type AiKeyPurposeId = (typeof AI_KEY_PURPOSES)[number];

export interface AiProviderInfo {
  id: AiProviderId;
  name: string;
  /** OpenAI-compatible endpoint; undefined = api.openai.com. "custom" takes it from the key. */
  baseURL?: string;
  /** Can it read photos? "model" = only some of its models can. */
  vision: "yes" | "model" | "no";
  /** How it turns a voice message into text, if it can. */
  audio: "gemini" | "whisper" | null;
  whisperModel?: string;
  /** Used when the key has no model. Gemini and OpenAI fall back to GEMINI_MODEL / OPENAI_MODEL. */
  defaultModel?: string;
  /** Example shown in the model field. */
  modelHint: string;
  /**
   * Shown in the model picker before the live list (GET /models with the key) has loaded. Models
   * change often; the live list is the one to trust.
   */
  suggestedModels: string[];
  /** Where to create a key. */
  keyUrl?: string;
}

export const AI_PROVIDERS: Record<AiProviderId, AiProviderInfo> = {
  gemini: {
    id: "gemini",
    name: "Google Gemini",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
    vision: "yes",
    audio: "gemini",
    defaultModel: "gemini-3.5-flash-lite",
    modelHint: "gemini-3.5-flash-lite",
    suggestedModels: ["gemini-3.5-flash-lite"],
    keyUrl: "https://aistudio.google.com/apikey",
  },
  openai: {
    id: "openai",
    name: "OpenAI",
    vision: "yes",
    audio: "whisper",
    whisperModel: "whisper-1",
    defaultModel: "gpt-4o-mini",
    modelHint: "gpt-4o-mini",
    suggestedModels: ["gpt-4o-mini", "gpt-4o"],
    keyUrl: "https://platform.openai.com/api-keys",
  },
  groq: {
    id: "groq",
    name: "Groq",
    baseURL: "https://api.groq.com/openai/v1",
    // Its vision models (Llama 4) were retired in 2026; flip back if Groq adds one.
    vision: "no",
    audio: "whisper",
    whisperModel: "whisper-large-v3",
    modelHint: "openai/gpt-oss-120b",
    suggestedModels: ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "llama-3.3-70b-versatile"],
    keyUrl: "https://console.groq.com/keys",
  },
  deepseek: {
    id: "deepseek",
    name: "DeepSeek",
    baseURL: "https://api.deepseek.com",
    vision: "no",
    audio: null,
    defaultModel: "deepseek-chat",
    modelHint: "deepseek-chat",
    suggestedModels: ["deepseek-chat", "deepseek-reasoner"],
    keyUrl: "https://platform.deepseek.com/api_keys",
  },
  openrouter: {
    id: "openrouter",
    name: "OpenRouter",
    baseURL: "https://openrouter.ai/api/v1",
    vision: "model",
    audio: null,
    modelHint: "google/gemini-2.5-flash",
    suggestedModels: [],
    keyUrl: "https://openrouter.ai/keys",
  },
  custom: {
    id: "custom",
    name: "Custom (OpenAI-compatible)",
    vision: "model",
    audio: null,
    modelHint: "model-name",
    suggestedModels: [],
  },
};

export function isAiProviderId(value: string): value is AiProviderId {
  return (AI_PROVIDER_IDS as readonly string[]).includes(value);
}

/** Providers without a default model need one on every key. */
export function providerNeedsModel(provider: AiProviderId): boolean {
  return !AI_PROVIDERS[provider].defaultModel;
}
