import { translate } from './i18n';
import type { LLMConfig, LLMPresetKey, LLMStorageMode, Locale } from './types';

export const STORAGE_KEY = 'fdr.llm.config.v1';

export const PRESET_ORDER: LLMPresetKey[] = ['openai', 'openrouter', 'gemini', 'bailian', 'custom'];
export const DEFAULT_PRESET: LLMPresetKey = 'openai';

export const PRESETS: Record<LLMPresetKey, { baseUrl: string; model: string }> = {
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
  openrouter: {
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'openai/gpt-4o-mini',
  },
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    model: 'gemini-2.0-flash',
  },
  bailian: {
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'deepseek-v4.1-flash',
  },
  custom: {
    baseUrl: '',
    model: '',
  },
};

const memoryStore: Record<string, string> = {};

function safeGet(kind: LLMStorageMode): string | null {
  try {
    if (kind === 'session' && typeof sessionStorage !== 'undefined') {
      return sessionStorage.getItem(STORAGE_KEY);
    }
    if (kind === 'local' && typeof localStorage !== 'undefined') {
      return localStorage.getItem(STORAGE_KEY);
    }
  } catch {
    // ignore storage restriction
  }
  return memoryStore[`${kind}:${STORAGE_KEY}`] ?? null;
}

function safeSet(kind: LLMStorageMode, value: string): void {
  try {
    if (kind === 'session' && typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(STORAGE_KEY, value);
      return;
    }
    if (kind === 'local' && typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, value);
      return;
    }
  } catch {
    // fall through
  }
  memoryStore[`${kind}:${STORAGE_KEY}`] = value;
}

function safeRemove(kind: LLMStorageMode): void {
  try {
    if (kind === 'session' && typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(STORAGE_KEY);
    }
    if (kind === 'local' && typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // ignore
  }
  delete memoryStore[`${kind}:${STORAGE_KEY}`];
}

export function validateBaseUrl(baseUrl: string): boolean {
  if (typeof baseUrl !== 'string' || !baseUrl) return false;
  let u: URL;
  try {
    u = new URL(baseUrl);
  } catch {
    return false;
  }
  if (u.protocol === 'https:') return true;
  if (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) return true;
  return false;
}

export function getConfig(): LLMConfig | null {
  // Prefer session-scoped config if present, else localStorage
  const sources: LLMStorageMode[] = ['session', 'local'];
  for (const kind of sources) {
    const raw = safeGet(kind);
    if (!raw) continue;
    try {
      const cfg = JSON.parse(raw) as Partial<LLMConfig>;
      if (!cfg || typeof cfg !== 'object') continue;
      return {
        preset: cfg.preset && PRESETS[cfg.preset] ? cfg.preset : DEFAULT_PRESET,
        baseUrl: cfg.baseUrl || '',
        apiKey: cfg.apiKey || '',
        model: cfg.model || '',
        storage: kind,
      };
    } catch {
      continue;
    }
  }
  return null;
}

export function setConfig(cfg: Partial<LLMConfig>, locale: Locale = 'en'): LLMConfig {
  const storage: LLMStorageMode = cfg.storage === 'local' ? 'local' : 'session';
  const clean: LLMConfig = {
    preset: cfg.preset && PRESETS[cfg.preset] ? cfg.preset : DEFAULT_PRESET,
    baseUrl: (cfg.baseUrl || '').trim().replace(/\/+$/, ''),
    apiKey: (cfg.apiKey || '').trim(),
    model: (cfg.model || '').trim(),
    storage,
  };
  if (clean.baseUrl && !validateBaseUrl(clean.baseUrl)) {
    throw new Error(translate(locale, 'llm.errBadUrl'));
  }
  // Remove from the other scope so stale keys never linger in localStorage
  safeRemove(storage === 'session' ? 'local' : 'session');
  safeSet(storage, JSON.stringify(clean));
  return clean;
}

export function clearConfig(): void {
  safeRemove('session');
  safeRemove('local');
}

export function isConfigured(cfg: LLMConfig | null = getConfig()): boolean {
  return Boolean(cfg && cfg.baseUrl && cfg.apiKey && cfg.model);
}

export async function narrate(
  factsText: string,
  locale: Locale = 'en',
  fetchImpl: typeof fetch | undefined = typeof fetch === 'function' ? fetch : undefined,
): Promise<string> {
  const cfg = getConfig();
  if (!isConfigured(cfg) || !cfg) {
    throw new Error(translate(locale, 'llm.errNoConfig'));
  }
  if (!validateBaseUrl(cfg.baseUrl)) {
    throw new Error(translate(locale, 'llm.errBadUrl'));
  }
  if (typeof fetchImpl !== 'function') {
    throw new Error(translate(locale, 'llm.errNoFetch'));
  }

  const url = `${cfg.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 30000) : null;

  const payload: Record<string, unknown> = {
    model: cfg.model,
    temperature: 0.4,
    max_tokens: 2000,
    messages: [
      {
        role: 'system',
        content:
          'You are a League of Legends draft analyst writing for a professional coach. ' +
          'Turn the structured facts you are given into a crisp, high-signal tactical briefing ' +
          '(at most ~220 words, using clean markdown headings/bullets if helpful). ' +
          'Use ONLY the facts and numbers provided — never invent statistics, matchups, or player names. ' +
          'Surface any pool-depletion or composition warnings prominently. ' +
          (locale === 'zh' ? 'Write in Simplified Chinese.' : 'Write in English.'),
      },
      { role: 'user', content: factsText },
    ],
  };

  if (cfg.baseUrl.includes('dashscope.aliyuncs.com')) {
    payload.enable_thinking = false;
  }

  try {
    const res = await fetchImpl(url, {
      signal: controller?.signal,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(translate(locale, 'llm.errHttp', { status: res.status }) + (body ? ` — ${body.slice(0, 160)}` : ''));
    }
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = json?.choices?.[0]?.message?.content;
    if (!content) throw new Error(translate(locale, 'llm.errEmpty'));
    return content.trim();
  } catch (err) {
    if (err && typeof err === 'object' && 'name' in err && (err as { name: string }).name === 'AbortError') {
      throw new Error(translate(locale, 'llm.errTimeout'));
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
