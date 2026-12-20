# Nexora

A responsive React + TypeScript job discovery and recruiting workspace. Sample roles and employers are included so the public experience is populated immediately.

## Run locally

1. Install Node.js 20+.
2. Run `npm install`, then `npm run dev`.
3. For real authentication and persistence, create a Supabase project and run `supabase/schema.sql` in its SQL editor. This creates the tables, signup trigger, seed roles, storage bucket, grants, and RLS policies. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Never use a service-role or secret key in this browser app; the Vite config rejects those key types.
4. Run `npm run build` to create `dist/` for deployment.

The SQL schema is safe to re-run and enables RLS for candidates, recruiters, and admins. If you already ran the earlier version of this project's schema, apply `supabase/migrations/20261220144000_portal_integration.sql` after it to add stable demo-job IDs, recruiter signup provisioning, demo data, storage cleanup policy, and grants. Sample listings remain available as a local preview if Supabase is not configured.

To verify a live setup, register a candidate and a recruiter in the app (confirm the email if Supabase requires it), then test bookmarking, PDF application submission, recruiter job publishing, and sign-out/sign-in. The resume bucket is private. The app's publishable key can be exposed in the browser; database access is protected by RLS.
