import { createClient } from '@supabase/supabase-js';

const url = (
  import.meta.env.NEXT_PUBLIC_SUPABASE_URL ||
  import.meta.env.VITE_SUPABASE_URL
)?.trim();

const key = (
  import.meta.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
)?.trim();

function isValidProjectUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export const supabaseConfigError = Boolean(url) !== Boolean(key)
  ? 'Supabase is only partly configured. Set both the project URL and publishable key.'
  : url && !isValidProjectUrl(url)
    ? 'The Supabase project URL is invalid. Check the configured URL.'
    : null;

export const supabase = url && key && !supabaseConfigError ? createClient(url, key) : null;
