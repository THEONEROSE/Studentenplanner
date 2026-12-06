// AI Brief models. Three wire protocols cover every provider: Gemini, Anthropic, and the
// OpenAI chat format (OpenAI, OpenRouter and Ollama all speak it).
import { aiContext, localBrief } from './brief.ts';
import { msg, type Lang, type Messages } from './i18n/index.ts';
import { isObj } from './state.ts';
import type { State } from './types.ts';

export type Provider = 'local' | 'gemini' | 'anthropic' | 'openai' | 'openrouter' | 'ollama';
export type KeyedProvider = Exclude<Provider, 'local' | 'ollama'>;
export type ApiKeys = Partial<Record<KeyedProvider, string>>;
export interface Model { id: string; label: string; provider: Provider; model: string }

export const MODELS: readonly Model[] = [
  { id: 'local-brief', label: 'Smart Local Brief (offline)', provider: 'local', model: '' },
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', provider: 'gemini', model: 'gemini-2.5-flash' },
  { id: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro', provider: 'gemini', model: 'gemini-3.1-pro-preview' },
  { id: 'claude-sonnet', label: 'Claude Sonnet 5.5', provider: 'anthropic', model: 'claude-sonnet-5-5' },
  { id: 'claude-haiku', label: 'Claude Haiku 5.5', provider: 'anthropic', model: 'claude-haiku-5-5' },
  { id: 'gpt-4.1', label: 'GPT-4.1', provider: 'openai', model: 'gpt-4.1' },
  { id: 'openrouter-auto', label: 'OpenRouter (any model)', provider: 'openrouter', model: 'openrouter/auto' },
  { id: 'ollama', label: 'Ollama (local)', provider: 'ollama', model: 'llama3.2' },
];

export const KEY_HINTS: Record<KeyedProvider, string> = {
  gemini: 'AIza...', anthropic: 'sk-ant-...', openai: 'sk-...', openrouter: 'sk-or-v1-...',
};

export const findModel = (id: string): Model => MODELS.find((m) => m.id === id) ?? MODELS[0] ?? { id, label: id, provider: 'local', model: '' };

const MAX_TOKENS = 800;

/** Read a nested value from untyped JSON. */
const at = (v: unknown, ...path: (string | number)[]): unknown =>
  path.reduce<unknown>((o, k) => (isObj(o) || Array.isArray(o) ? (o as Record<string | number, unknown>)[k] : undefined), v);
const text = (v: unknown): string => (typeof v === 'string' ? v : '');

async function post(url: string, headers: Record<string, string>, body: unknown, name: string, t: Messages['ai']): Promise<unknown> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new Error(text(at(json, 'error', 'message')) || text(at(json, 'error')) || t.httpError(name, res.status));
  return json;
}

function ollamaBase(raw: string): string {
  try {
    const u = new URL(raw || 'http://localhost:11434');
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
    if (u.protocol === 'https:' || (u.protocol === 'http:' && local)) return u.origin;
  } catch { /* fall through to the default */ }
  return 'http://localhost:11434';
}

export async function askAI(prompt: string, state: State, keys: ApiKeys, lang: Lang, now = new Date()): Promise<{ text: string; label: string }> {
  const t = msg(lang).ai;
  const m = findModel(state.ai.modelId);
  const model = state.ai.customModel.trim() || m.model;
  const label = state.ai.customModel.trim() ? `${m.label.split(' ')[0] ?? ''} · ${model}` : (t.modelNames[m.id] ?? m.label);
  if (m.provider === 'local') return { text: localBrief(state, now, lang), label };
  const key = m.provider === 'ollama' ? '' : (keys[m.provider]?.trim() ?? '');
  if (m.provider !== 'ollama' && !key) throw new Error(t.needKey(m.label));
  const system = aiContext(state, now, lang);
  const user = prompt.trim().slice(0, 1000) || t.defaultPrompt;
  const chat = { model, max_tokens: MAX_TOKENS, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] };

  switch (m.provider) {
    case 'gemini': {
      const body = { system_instruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { maxOutputTokens: MAX_TOKENS } };
      const res = await post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { 'x-goog-api-key': key }, body, 'Gemini', t);
      return { text: text(at(res, 'candidates', 0, 'content', 'parts', 0, 'text')) || `${t.noAnswer} ${text(at(res, 'promptFeedback', 'blockReason'))}`.trim(), label };
    }
    case 'anthropic': {
      const headers = { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' };
      const res = await post('https://api.anthropic.com/v1/messages', headers, { model, max_tokens: MAX_TOKENS, system, messages: [{ role: 'user', content: user }] }, 'Anthropic', t);
      return { text: text(at(res, 'content', 0, 'text')) || t.noAnswer, label };
    }
    case 'openai':
    case 'openrouter':
    case 'ollama': {
      const url = m.provider === 'ollama' ? `${ollamaBase(state.ai.ollamaUrl)}/v1/chat/completions`
        : m.provider === 'openrouter' ? 'https://openrouter.ai/api/v1/chat/completions' : 'https://api.openai.com/v1/chat/completions';
      const res = await post(url, key ? { Authorization: `Bearer ${key}` } : {}, chat, m.label, t);
      return { text: text(at(res, 'choices', 0, 'message', 'content')) || t.noAnswer, label };
    }
  }
}

