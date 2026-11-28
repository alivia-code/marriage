# Make My Marriage

Make My Marriage is a wedding planning and wedding website platform. It provides a private planning workspace for couples and authorised members, alongside guest-facing wedding websites, invitations, and RSVPs.

## V1 scope

- Admins and Managers can plan events, manage guests and families, assign event access, track tasks, and manage the budget.
- Admins can personalize a wedding website with a couple photo, two portraits, profile details, and a story. Private previews show drafts. Guest websites use the last published version.
- Guests use a valid invitation to see their assigned events and manage RSVPs. Admin invitations can be shared immediately. Manager submissions require Admin approval.
- Sign-in supports password and optional Google OAuth. Workspace invitation responses require a verified email. Phone-only accounts use one-time recovery codes.
- Automatic task reminder emails are paused. Task management remains available.

## Technology foundation

- Next.js App Router and TypeScript
- Next.js Route Handlers for REST APIs
- MongoDB Atlas and Mongoose foundation
- Zod environment and request validation
- ESLint

## Getting started

1. Install Node.js 24 and npm.
2. Copy `.env.example` to `.env.local`.
3. Set `MONGODB_URI` to an Atlas connection string for your development database. Without it, the public landing page remains available and workspace features require a database.
4. Install dependencies with `npm ci`.
5. Start the application with `npm run dev`.
6. Open `http://localhost:3000`.

## Production checks

- Set `MONGODB_URI` and `NEXT_PUBLIC_APP_URL` in Vercel. Use the canonical HTTPS origin and keep credentials in the hosting environment.
- Enable Google sign-in with `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, and register the production origin followed by `/api/v1/auth/google/callback` in Google Cloud.
- Configure `RESEND_API_KEY` and `RESEND_FROM_EMAIL` with a verified sender domain. Verify invitation delivery and password recovery with a test mailbox.
- Check that `GET /api/v1/health` returns HTTP 200 after a live database ping. Confirm Atlas backups with a test restore and confirm hosted logs redact invitation and reset tokens.

## Commands

```bash
npm run dev
npm test
npm run lint
npm run typecheck
npm run build
```

## Architecture conventions

- `src/app` contains routes, layouts, pages, and thin Route Handlers.
- `src/modules` contains feature-specific business logic.
- `src/server` contains server-only infrastructure, including database access and security foundations.
- `src/lib` contains shared generic helpers only.
- `src/integrations` isolates external provider adapters.
- Every future wedding-scoped database query must be constrained by `weddingId`.
- Protected operations must enforce authorization on the server.

The approved product and technical documentation is preserved in `docs/`.
