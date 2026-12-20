import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
function isPrivilegedKey(key) {
    if (key.slice(0, 10) === 'sb_secret_')
        return true;
    var payload = key.split('.')[1];
    if (!payload)
        return false;
    try {
        var encoded = payload.replace(/-/g, '+').replace(/_/g, '/');
        var padded = encoded;
        while (padded.length % 4)
            padded += '=';
        var claims = JSON.parse(atob(padded));
        return claims.role === 'service_role';
    }
    catch (_a) {
        return false;
    }
}
export default defineConfig(function (_a) {
    var mode = _a.mode;
    var env = loadEnv(mode, '.', '');
    var url = env.NEXT_PUBLIC_SUPABASE_URL || env.VITE_SUPABASE_URL;
    var key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY;
    if (Boolean(url) !== Boolean(key)) {
        throw new Error('Configure both the Supabase URL and publishable key.');
    }
    if (key && isPrivilegedKey(key)) {
        throw new Error('A service-role or secret key cannot be used in this browser app. Use a publishable key.');
    }
    return {
        plugins: [react()],
        envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
    };
});
