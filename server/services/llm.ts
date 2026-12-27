import { createGoogle } from '@ai-sdk/google';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import type { LanguageModel } from 'ai';
import { DomainError } from './errors.js';

/** LLM_PROVIDER is "google" (default) or "openai-compatible" (needs LLM_BASE_URL). */
export function modelFromEnv(): LanguageModel {
  const { LLM_PROVIDER = 'google', LLM_MODEL, LLM_API_KEY, LLM_BASE_URL } = process.env;
  const missing = () =>
    new DomainError('LLM_NOT_CONFIGURED', 'The chat model is not set up on this server', 503);
  if (!LLM_MODEL || !LLM_API_KEY) throw missing();
  if (LLM_PROVIDER === 'google') return createGoogle({ apiKey: LLM_API_KEY })(LLM_MODEL);
  if (LLM_PROVIDER === 'openai-compatible' && LLM_BASE_URL) {
    return createOpenAICompatible({ name: 'llm', baseURL: LLM_BASE_URL, apiKey: LLM_API_KEY })(LLM_MODEL);
  }
  throw missing();
}
