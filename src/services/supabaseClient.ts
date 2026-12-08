import { createClient, SupabaseClient } from '@supabase/supabase-js';

export const SUPABASE_TABLE = 'secretaria_estado';
export const SUPABASE_ROW_ID = 'vasco_bangu_oficial';
const SUPABASE_CONFIG_STORAGE_KEY = 'vasco_academy_bangu_supabase_cfg_v1';

export type SyncStatus = 'synced' | 'syncing' | 'offline';

export interface SupabaseRuntimeConfig {
  url: string;
  anonKey: string;
  source: 'env' | 'local' | 'none';
}

interface StoredSupabaseConfig {
  url: string;
  anonKey: string;
}

function readEnvConfig(): { url: string; anonKey: string } {
  const url = String(import.meta.env.VITE_SUPABASE_URL ?? '').trim();
  const anonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();
  return { url, anonKey };
}

export function readStoredSupabaseConfig(): StoredSupabaseConfig {
  try {
    const raw = window.localStorage.getItem(SUPABASE_CONFIG_STORAGE_KEY);
    if (!raw) return { url: '', anonKey: '' };
    const parsed = JSON.parse(raw) as Partial<StoredSupabaseConfig>;
    return {
      url: typeof parsed.url === 'string' ? parsed.url.trim() : '',
      anonKey: typeof parsed.anonKey === 'string' ? parsed.anonKey.trim() : '',
    };
  } catch {
    return { url: '', anonKey: '' };
  }
}

export function getEffectiveSupabaseConfig(): SupabaseRuntimeConfig {
  const stored = readStoredSupabaseConfig();
  if (stored.url && stored.anonKey) {
    return {
      url: stored.url,
      anonKey: stored.anonKey,
      source: 'local',
    };
  }

  const env = readEnvConfig();
  if (env.url && env.anonKey) {
    return {
      url: env.url,
      anonKey: env.anonKey,
      source: 'env',
    };
  }

  return { url: '', anonKey: '', source: 'none' };
}

let cachedClient: SupabaseClient | null = null;
let cachedSignature = '';

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = getEffectiveSupabaseConfig();
  if (!cfg.url || !cfg.anonKey) {
    cachedClient = null;
    cachedSignature = '';
    return null;
  }

  const signature = `${cfg.url}::${cfg.anonKey}`;
  if (cachedClient && cachedSignature === signature) {
    return cachedClient;
  }

  try {
    // Valida formato básico de URL antes de instanciar
    const parsedUrl = new URL(cfg.url);
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      return null;
    }

    cachedClient = createClient(cfg.url, cfg.anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 5,
        },
      },
    });
    cachedSignature = signature;
    return cachedClient;
  } catch {
    cachedClient = null;
    cachedSignature = '';
    return null;
  }
}

export function saveSupabaseConfig(url: string, anonKey: string): void {
  const payload: StoredSupabaseConfig = {
    url: url.trim(),
    anonKey: anonKey.trim(),
  };
  window.localStorage.setItem(SUPABASE_CONFIG_STORAGE_KEY, JSON.stringify(payload));
  cachedClient = null;
  cachedSignature = '';
}

export function clearSupabaseConfig(): void {
  window.localStorage.removeItem(SUPABASE_CONFIG_STORAGE_KEY);
  cachedClient = null;
  cachedSignature = '';
}

export function hasEnvSupabaseConfig(): boolean {
  const env = readEnvConfig();
  return Boolean(env.url && env.anonKey);
}
