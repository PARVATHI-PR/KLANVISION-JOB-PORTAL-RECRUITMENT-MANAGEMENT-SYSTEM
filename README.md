# Nexora

A responsive React and TypeScript job-discovery frontend with sample employers and roles.

## Features

- Search, filter, and sort sample job listings.
- View job and sample company details.
- Save roles in the current browser.
- Create recruiter role previews stored only in the current browser.
- Responsive layouts and client-side routes.

This is a frontend-only demo. Account registration, sign-in, application submission, resume upload, and publishing listings to other users require a backend and are not enabled. The site does not collect credentials or submit applications.

## Run locally

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Run `npm run dev`.
4. Run `npm run build` to generate the production files in `dist/`.

No environment variables are required. `.env.local` is ignored by Git.

## Deploy to Vercel

Import the repository into Vercel. Use `npm run build` as the build command and `dist` as the output directory. The included `vercel.json` sends client-side routes to the Vite app entry point so direct navigation and refreshes work.
