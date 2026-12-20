# Nexora Job Portal

A responsive job-discovery frontend that helps candidates explore sample roles and companies, and lets recruiters create browser-only job previews.

## Live Demo

[Open the Nexora job portal](https://klanvision-job-portal-recruitment-m.vercel.app/)

## Project Overview

Nexora is a frontend prototype for a job portal. It brings role discovery, employer browsing, and saved opportunities together in one interface. The project demonstrates how candidates and recruiters could move through a job-search workflow without connecting to a backend.

All job and company directory content is sample data bundled with the application. Saved roles and recruiter-created previews are stored in the current browser using `localStorage`; they are not shared with other users or persisted to a server.

## Key Features

### Candidate experience

- Search sample jobs by title, company, skills, location, or work mode.
- Filter roles by experience level, job type, work mode, and industry.
- Sort listings by newest or listed salary.
- Open job details and browse searchable sample company profiles.
- Save roles and review them in the workspace on the same browser.
- Use responsive navigation and layouts on mobile and desktop.

### Recruiter preview

- Enter role details, location, work mode, salary range, and skills.
- Validate the salary range and save a role preview in the current browser.
- Review local previews and open their details.
- Previews are not published, sent to candidates, or visible on other devices.

### Demo limitations

Registration and sign-in do not create accounts. Applying for a role, uploading a resume, and tracking applications are not enabled. The application does not collect credentials, submit applications, or connect to a database.

## Technology Stack

| Technology | Use |
| --- | --- |
| React 18 | User interface |
| TypeScript | Application code and type checking |
| Vite 6 | Development server and production build |
| React Router 7 | Client-side navigation |
| Lucide React | Interface icons |
| CSS | Styling and responsive layouts |
| `localStorage` | Browser-local saved roles and recruiter previews |

## Application Workflow

### Candidate

1. Browse the sample roles from the home page or open **Find Jobs**.
2. Search, filter, and sort the listings.
3. Open a role or company profile to view more details.
4. Save roles to review later in **My workspace**. Saved roles remain in the current browser.
5. Registration, sign-in, and applications show an explanation that these backend-dependent features are unavailable in this demo.

### Recruiter

1. Open **Preview a job post** or the recruiter workspace.
2. Enter role information and save the preview.
3. Review the saved preview in the recruiter workspace or role listings on the same browser.

Recruiter previews are local drafts for demonstration only. They are not published to a shared job board.

## Project Structure

```text
.
├── index.html             # HTML entry point and page metadata
├── package.json           # Dependencies and npm scripts
├── package-lock.json      # Locked npm dependency versions
├── tsconfig.json          # TypeScript project references
├── tsconfig.app.json      # Application TypeScript settings
├── tsconfig.node.json     # Vite configuration TypeScript settings
├── vercel.json            # SPA route rewrite for Vercel
├── vite.config.ts         # Vite and React plugin configuration
└── src/
    ├── App.tsx            # Home page and route definitions
    ├── PortalPages.tsx    # Job, company, account, workspace, and recruiter pages
    ├── data.ts            # Bundled sample jobs and companies
    ├── portalData.ts      # Listing helpers and browser-local storage
    ├── main.tsx           # React application entry point
    └── style.css          # Application styles
```

## Installation and Setup

Prerequisites: Node.js 20 or newer and npm.

```bash
git clone https://github.com/PARVATHI-PR/KLANVISION-JOB-PORTAL-RECRUITMENT-MANAGEMENT-SYSTEM.git
cd KLANVISION-JOB-PORTAL-RECRUITMENT-MANAGEMENT-SYSTEM
npm install
npm run dev
```

Vite prints the local development URL in the terminal. To create and preview a production build:

```bash
npm run build
npm run preview
```

The production build is written to `dist/`.

## Environment Variables

No environment variables are required for the current frontend demo. It uses bundled sample data and browser storage; there is no connected backend service.

## Screenshots

Screenshots are not included in the repository yet. Add project screenshots here when they are available.

## Deployment

The project is configured for deployment to Vercel:

1. Import the GitHub repository into Vercel.
2. Use `npm run build` as the build command.
3. Set `dist` as the output directory.
4. No environment variables are required.

The Vercel rewrite in `vercel.json` sends client-side routes to the app entry point so routes can be opened or refreshed directly.

## Future Improvements

- Connect a backend for live listings and shared recruiter-created roles.
- Add secure account registration, sign-in, and role-based recruiter access.
- Implement application submission and resume handling with appropriate privacy controls.
- Add persistent application tracking and candidate profile management.
- Add automated tests for search, filters, saved roles, and recruiter previews.
