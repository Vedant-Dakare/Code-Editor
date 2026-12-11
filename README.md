# VibeCode Studio

VibeCode is a private coding workspace built with Next.js, Auth.js, Prisma and MongoDB. Monaco edits project files. WebContainer runs the selected starter, terminal and preview inside the browser. Ollama provides code completion and chat.

## Local development

Use Node.js 24 and npm. Configure a local environment file with a MongoDB replica-set connection in `DATABASE_URL`, an Auth.js signing secret in `AUTH_SECRET`, and the Google and GitHub OAuth client IDs and secrets used by `auth.config.ts`. Register the corresponding `/api/auth/callback/google` and `/api/auth/callback/github` URLs with the providers. The development origin defaults to http://localhost:3000.

Install dependencies with `npm ci` and run `npm run dev`. The install generates the Prisma client. For AI, set `OLLAMA_BASE_URL` and `OLLAMA_MODEL` to a reachable Ollama service and an installed model. Keep database credentials, OAuth secrets and signing keys outside source control.

## Verification

- `npm test` runs isolated action, quota, tree-validation and starter-conversion tests.
- `npm run typecheck`, `npm run lint` and `npm run build` verify the host.
- The standalone starter suite has its own dependency tree. From `code-editor-starter`, run `npm ci`, `npx playwright install chromium firefox`, then `npm test -- --run`. Browser tests require network access to WebContainer and npm services.

## Deployment

The host requires a Node.js runtime, OAuth callbacks on the deployed origin, access to MongoDB and Ollama, and the six mapped starter directories. Serve over HTTPS and preserve the cross-origin isolation headers required for WebContainer. Project links require the owning account. Inference quotas apply per application process.

Saved code uses the existing template-file representation. The editor sends the loaded project revision with a save to detect conflicting edits. If a different session saved first, preserve the local edits before refreshing the project.
