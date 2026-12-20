# Nexora

A responsive React + TypeScript job discovery and recruiting workspace. Sample roles and employers are included so the public experience is populated immediately.

## Run locally

1. Install Node.js 20+.
2. Run `npm install`, then `npm run dev`.
3. For real authentication and persistence, create a Supabase project, run `supabase/schema.sql` in its SQL editor, and copy `.env.example` to `.env.local` with the project URL and anon key. Never use the service-role key in the browser.
4. Run `npm run build` to create `dist/` for deployment.

The SQL schema enables RLS for candidates, recruiters and admins. Sample listings use local bundled data until Supabase credentials are configured. Candidate and recruiter account previews in the UI work without a configured backend; persistent Supabase workflows require environment credentials.
