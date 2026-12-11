# VibeCode Studio

**A private, browser-based coding workspace with a terminal, live preview, and AI assistance.**

VibeCode Studio shortens the path from an idea to a running app. Choose a framework, edit files and run the starter in one tab, then save your work and pick it up later. It is designed for learning frameworks, prototyping small ideas, and preparing demos.

![Retro workstation from the VibeCode Studio landing page](public/studio-workstation.webp)

## What you can do

- Sign in with Google or GitHub. Search, star, duplicate, rename, and manage your private playgrounds from the dashboard.
- Start from React, Next.js, Vue, Angular, Express, or Hono.
- Edit files in Monaco, run the project in a browser terminal, and see the running app in a live preview.
- Save individual files or all edits. Revision checks help protect saved changes when the same project is open in multiple tabs.
- Ask Ollama for help in a streaming chat or request inline suggestions as you type. Press **Tab** to accept a suggestion.

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI["Dashboard and editor UI"]
        Monaco["Monaco editor"]
        Runtime["WebContainer: files, terminal, dev server"]
        Preview["Live preview"]
        Monaco --> Runtime --> Preview
    end

    subgraph Host["Next.js server"]
        Auth["Auth.js"]
        Actions["Project actions and template route"]
        AI["AI route handlers"]
        Prisma["Prisma client"]
        Auth --> Prisma
        Actions --> Prisma
    end

    UI --> Auth
    UI --> Actions
    UI --> AI
    Auth <--> Providers["Google and GitHub"]
    Prisma --> DB[("MongoDB")]
    AI --> Ollama["Ollama service"]
```

| Layer | Implementation |
| --- | --- |
| Host application | Next.js App Router with React and TypeScript. The dashboard loads project data on the server. The playground uses client-side editor and runtime APIs. |
| Identity | Auth.js signs users in through Google or GitHub, uses JWT sessions, and persists account records through the Prisma adapter. |
| Project storage | Prisma queries MongoDB. A user owns multiple playgrounds. A playground can have one saved file-tree snapshot. A unique user/project pair prevents duplicate star records. |
| Editing and execution | Monaco edits files. WebContainer runs the starter's Node.js processes and filesystem inside the browser. |
| AI | Next.js route handlers call Ollama using the configured model. Chat streams newline-delimited JSON (NDJSON). Inline completion uses nearby code and cursor position. |

### How the main flows work

1. **Sign in and authorize access.** The provider redirects back to Auth.js. The app establishes a session and uses its user ID to scope project operations. A project URL requires access to the owning account.
2. **Open and run a project.** The app loads a saved tree or the selected starter. It converts the files into WebContainer's mount format, runs dependency installation when needed, and starts the project script. The terminal displays process output. The preview uses the URL from the runtime's `server-ready` event.
3. **Edit and save.** Edits can reach WebContainer before they are written to MongoDB. Saving merges files by full path, validates the tree, and writes the snapshot. The editor sends its loaded revision. If another tab saved first, the stale write fails instead of overwriting the newer snapshot.
4. **Generate AI output.** Authenticated requests pass through a per-process inference quota. Chat renders chunks as they arrive. Inline completion waits for a brief typing pause, cancels obsolete work, and checks editor state before showing a result. The Next.js server forwards AI prompts to the configured Ollama service.

## Run locally

### Prerequisites

- Node.js 24 and npm
- MongoDB with replica-set support, such as an Atlas cluster
- Google and GitHub OAuth app credentials
- Ollama with an installed model for chat and inline completion

```bash
git clone https://github.com/Vedant-Dakare/Code-Editor.git
cd Code-Editor
npm ci
```

Create a `.env` file in the project root using your own credentials. You can generate an Auth.js secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`. Keep the file and its credentials out of source control.

```dotenv
DATABASE_URL="your-mongodb-connection-string"
AUTH_SECRET="your-generated-secret"

GOOGLE_CLIENT_ID="your-google-client-id"
GOOGLE_CLIENT_SECRET="your-google-client-secret"
GITHUB_CLIENT_ID="your-github-client-id"
GITHUB_CLIENT_SECRET="your-github-client-secret"

OLLAMA_BASE_URL="http://127.0.0.1:11434"
OLLAMA_MODEL="llama3.2:1b"
```

Register the callback URL for each provider.

| Provider | Local callback URL |
| --- | --- |
| Google | `http://localhost:3000/api/auth/callback/google` |
| GitHub | `http://localhost:3000/api/auth/callback/github` |

On a development database, apply the Prisma schema and start the app. The install step generates the Prisma client.

```bash
npx prisma db push
npm run dev
```

Open [localhost:3000](http://localhost:3000). For AI features, start Ollama and run `ollama pull llama3.2:1b` if you use the default model. Use `ollama list` to check that the exact configured model tag is installed. If the app and Ollama run on different hosts, set the URL to one the **Next.js server** can reach.

## Repository map

| Path | What to find there |
| --- | --- |
| [`app/`](app/) | Landing page, sign-in, dashboard, playground, and API route handlers |
| [`auth.ts`](auth.ts) and [`auth.config.ts`](auth.config.ts) | Session configuration, identity callbacks, and OAuth providers |
| [`modules/dashboard/`](modules/dashboard/) | Project lists, framework selection, and project actions |
| [`modules/playground/`](modules/playground/) | Monaco integration, file explorer, save actions, and tree validation |
| [`modules/webcontainers/`](modules/webcontainers/) | Runtime boot, file mounting, terminal, and preview |
| [`modules/ai-chat/`](modules/ai-chat/) and [`lib/ollama.ts`](lib/ollama.ts) | Chat UI and the shared Ollama client |
| [`prisma/schema.prisma`](prisma/schema.prisma) | User, account, playground, file snapshot, and star models |
| [`code-editor-starter/`](code-editor-starter/) | Framework starters and their browser test suite |
| [`tests/`](tests/) | Host tests for project actions, file trees, starter conversion, and inference quotas |

## Verification

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

The host tests cover authorization, stale saves, merging edits by path, tree validation, starter conversion, and request quotas. Run the separate starter browser suite with the following commands. The suite needs access to the WebContainer and npm services.

```bash
cd code-editor-starter
npm ci
npx playwright install chromium firefox
npm test -- --run
```

## Deployment and troubleshooting

- **Host** the app on a Node.js runtime with access to MongoDB and Ollama. Include the six starter directories in the deployment. Use `npm run build` followed by `npm start` for a local production build.
- **Sign-in** requires the deployed origin's Google and GitHub callback URLs to be registered with each provider.
- **Preview** requires HTTPS in deployment and the cross-origin isolation headers configured in [`next.config.ts`](next.config.ts). If the preview fails locally, check the terminal for install or startup errors and verify that network requests to WebContainer and package registries are available.
- **AI** requires a reachable Ollama service and a matching installed model tag. The quota is scoped to one application process. Multiple instances would need a shared store to enforce a single quota.
