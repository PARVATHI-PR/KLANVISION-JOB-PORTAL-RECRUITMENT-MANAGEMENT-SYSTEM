import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

declare function atob(value: string): string;

function isPrivilegedKey(key: string): boolean {
  if (key.slice(0, 10) === 'sb_secret_') return true;
  const payload = key.split('.')[1];
  if (!payload) return false;
  try {
    const encoded = payload.replace(/-/g, '+').replace(/_/g, '/');
    let padded = encoded;
    while (padded.length % 4) padded += '=';
    const claims = JSON.parse(atob(padded)) as { role?: string };
    return claims.role === 'service_role';
  } catch {
    return false;
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (key && isPrivilegedKey(key)) {
    throw new Error('A service-role or secret key cannot be used in this browser app. Use a publishable key.');
  }
  return {
    plugins: [react()],
    envPrefix: [
      'NEXT_PUBLIC_SUPABASE_URL',
      'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
      'VITE_SUPABASE_URL',
      'VITE_SUPABASE_ANON_KEY',
      'VITE_SUPABASE_PUBLISHABLE_KEY',
    ],
  };
});
