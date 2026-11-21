# Make My Marriage repository conventions

## Architecture

- Keep the application a Modular Monolith.
- Keep Next.js pages and Route Handlers in `src/app` thin.
- Add business logic to the owning feature under `src/modules/<feature>`.
- Keep Mongoose models in `src/server/db/models` when a feature requires them.
- Keep infrastructure such as sessions, permissions, database connections, and jobs under `src/server`.
- Keep provider SDK wrappers under `src/integrations`.

## Security and data isolation

- Validate external input with Zod.
- Enforce authentication and authorization on the server; UI visibility is not authorization.
- Scope every wedding-owned database query by `weddingId`.
- Do not expose password hashes, session tokens, token hashes, private R2 keys, or secrets.
- Store secrets only in environment variables; never commit `.env` files.

## API conventions

- Use `/api/v1` for application APIs.
- Use the shared response and error utilities for consistent API responses.
- Keep Route Handlers focused on request parsing, authorization, service invocation, and response delivery.

## Working practices

- Preserve the approved Word documents under `docs/`.
- Maintain `docs/PROJECT_STATUS.md` as the project progress log. Update it whenever a major feature is completed, recording the feature, user-facing scope, implementation areas, validation performed, and any known follow-up work.
- Keep project-status entries concise and append new milestones without rewriting completed history.
- Add files only when the feature that owns them is being implemented.
- Do not add a dependency without a concrete requirement.
- Run linting, type-checking, and production builds after changes when Node.js is available.
