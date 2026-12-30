# Vector-IDE

A browser IDE with an AI agent that writes your project and a live preview that runs it.

**Live:** https://vector-ide.amplify.app

## Why

AI coding tools are good at writing snippets, but building an application takes more: planning, writing, running, debugging and trying again. Vector-IDE brings those steps into one place. You describe what you want, an AI agent changes the project's files, and you see the result and keep going.

## Features

- **AI agent** (LangGraph + OpenRouter) that shows a plan first. The student makes the main decisions, gives a reason for each, and approves the plan before the AI can change files
- **Preview check** that runs the project after each AI task and sends errors back to the AI, with two free fixes
- **History** of every change, marked as the student's or the AI's, with undo
- **PROJECT.md**, written from those records: the decisions and reasons, how the project works and how it was built. The student's own notes in it are never replaced
- **Practice viva** with questions about the student's own code
- **Public links** that show a snapshot of a project, and a zip download
- **Editor** (Monaco, the editor in VS Code) with tabs, unsaved-change tracking and syntax highlighting
- **Live preview** that compiles React, TypeScript and Tailwind in the browser and runs it in a sandboxed iframe
- **Google login** (Firebase), with revocable server-side sessions
- **Credits** (1,000 are worth about $1), charged for the AI's real work: 1 for each 1,000 tokens read and 5 for each 1,000 written. Students see an estimate before a build. More can be bought through Stripe Checkout. Prices are in `backend/services/ai/utils/credits.js`
- **Terminal** for local development only

## Architecture

```
Browser ── gateway ──┬── auth ───── MongoDB
 (React)  (login,    ├── project ── MongoDB
           limits,   ├── file ───── MongoDB
           headers)  ├── ai ─────── MongoDB, OpenRouter, file, auth
                     ├── payment ── MongoDB, Stripe, auth
                     └── terminal (local only)
```

Only the gateway is public. It checks the session and tells services who the user is. Each service has its own database. For free hosting, `backend/start-all.js` runs them in one process; each still has its own Dockerfile to run separately.

## Run locally

You need Node 22, a MongoDB connection string and a Firebase project.

1. Run `npm install` in `backend`, `backend/gateway`, each folder in `backend/services`, and `frontend`.
2. Add a `.env` file to each service. The variables are listed below.
3. Run `npm run dev` in the gateway, each service and the frontend.

| Folder | Variables |
|---|---|
| `backend/gateway` | `PORT=8000`, `FRONTEND_URL=http://localhost:5173`, `TERMINAL_SERVICE=http://localhost:8005` |
| `backend/services/auth` | `PORT=8001`, `MONGODB_URI`, `FIREBASE_PROJECT_ID` |
| `backend/services/project` | `PORT=8002`, `MONGODB_URI`, `FILE_SERVICE_URL=http://localhost:8003`, `AI_SERVICE=http://localhost:8004` |
| `backend/services/file` | `PORT=8003`, `MONGODB_URI` |
| `backend/services/ai` | `PORT=8004`, `MONGODB_URI`, `OPENROUTER_API_KEY`, `AUTH_SERVICE=http://localhost:8001`, `PROJECT_SERVICE=http://localhost:8002`, `FILE_SERVICE_URL=http://localhost:8003` |
| `backend/services/terminal` | `PORT=8005` |
| `backend/services/payment` | `PORT=8006`, `MONGODB_URI`, `AUTH_SERVICE=http://localhost:8001`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` |
| `frontend` | `VITE_FIREBASE_API_KEY`, `VITE_SERVER_URL=http://localhost:8000`, `VITE_TERMINAL_SERVICE_URL=http://localhost:8000` |

## AI safety

- **The AI can't change files until the student approves a plan.** The server enforces this, not only the prompt.
- **Its tools reach one project.** The server checks every file ID. The AI can't delete folders, edit PROJECT.md or open `.env` files, and it can't run commands.
- **Keys are hidden** from messages, files and errors before they are sent to the AI, saved in the chat or shared.
- **Text from files, tools and previews is treated as data.** Prompt injection can't be ruled out completely, so the limits above hold even if the AI is fooled, and undo reverses its changes.
- **Costs are limited** by credits, at most 600 for each task, rate limits, a step limit for each task and a length limit for each reply. Tasks that deliver nothing are refunded.
- **Projects run in a sandboxed frame** without access to the visitor's session. Shared pages can't submit forms, open popups or send visitors to other sites, but their code can still make network requests, so visitors are told not to enter passwords. A link is hidden after five reports.

## Testing

The tests run against the real production image with a throwaway database and a stand-in for the AI. They need Docker:

```sh
docker compose -f tests/docker-compose.yml up -d --build --wait
node --test tests/api.test.mjs tests/learning.test.mjs
docker compose -f tests/docker-compose.yml down
```

GitHub Actions runs them, plus lint and a package audit, on every push.

## Deploy

See [DEPLOY.md](DEPLOY.md).

## Roadmap

- [ ] Show AI changes as a diff
- [ ] Specialised agents for planning, testing and reviewing
- [ ] Project templates and Git integration
- [ ] One-click deployment of projects
- [ ] An isolated terminal that is safe to offer publicly
- [ ] Editing together in real time

## Vision

> What if your development environment didn't just help you write code, but could build the software with you?

## Author

**Diksha Anand**, Computer Engineering undergraduate · [@dikshaforsure](https://github.com/dikshaforsure)
