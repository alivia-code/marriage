# Make My Marriage

Make My Marriage is a wedding planning and wedding website platform. It provides a private planning workspace for couples and authorised members, alongside guest-facing wedding websites, invitation RSVP flows, and a controlled gallery experience.

## Current scope

This repository currently contains the application foundation only. Authentication, wedding management, invitations, gallery, and other product features have not yet been implemented.

## Technology foundation

- Next.js App Router and TypeScript
- Next.js Route Handlers for REST APIs
- MongoDB Atlas and Mongoose foundation
- Zod environment and request validation
- ESLint

## Getting started

1. Install Node.js 20.9 or later and npm.
2. Copy `.env.example` to `.env.local`.
3. Leave `MONGODB_URI` unset to run without a database, or provide a valid MongoDB connection string.
4. Install dependencies with `npm install`.
5. Start the application with `npm run dev`.
6. Open `http://localhost:3000`.

The health endpoint is available at `GET /api/v1/health`.

## Commands

```bash
npm run dev
npm run lint
npm run typecheck
npm run build
```

## Architecture conventions

- `src/app` contains routes, layouts, pages, and thin Route Handlers.
- `src/modules` will contain feature-specific business logic as features are implemented.
- `src/server` contains server-only infrastructure, including database access and security foundations.
- `src/lib` contains shared generic helpers only.
- `src/integrations` will isolate external provider adapters when those features begin.
- Every future wedding-scoped database query must be constrained by `weddingId`.
- Protected operations must enforce authorization on the server.

The approved product and technical documentation is preserved in `docs/`.
