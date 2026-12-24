# Vector-IDE

A browser IDE with an AI agent that writes your project and a live preview that runs it.

**Live:** https://vector-ide-vfzd.onrender.com (free hosting, so the first visit can take a minute or two)

## Why

AI coding tools are good at writing snippets, but building an application takes more: planning, writing, running, debugging and trying again. Vector-IDE brings those steps into one place. You describe what you want, an AI agent changes the project's files, and you see the result and keep going.

## Features

- **AI agent** (LangGraph + OpenRouter) that reads, creates, edits and deletes real project files, and streams each step to the chat
- **Editor** (Monaco, the editor in VS Code) with tabs, unsaved-change tracking and syntax highlighting
- **Live preview** that compiles React, TypeScript and Tailwind in the browser and runs it in a sandboxed iframe
- **Google login** (Firebase), with revocable server-side sessions in Redis
- **Credits**, with one-time purchases through Stripe Checkout
- **Terminal** for local development only

## Architecture

```
Browser ── gateway ──┬── auth ───── MongoDB, Redis
 (React)  (login,    ├── project ── MongoDB, Redis
           limits,   ├── file ───── MongoDB
           headers)  ├── ai ─────── OpenRouter, file, auth
                     ├── payment ── MongoDB, Stripe, auth
                     └── terminal (local only)
```

Only the gateway is public. It checks the session and tells services who the user is. Each service has its own database. For free hosting, `backend/start-all.js` runs them in one process; each still has its own Dockerfile to run separately.

## Run locally

You need Node 22, Docker, a MongoDB connection string and a Firebase project.

1. `docker compose -f backend/docker-compose.yml up -d` starts Redis.
2. Run `npm install` in `backend`, `backend/gateway`, each folder in `backend/services`, and `frontend`.
3. Add a `.env` file to each service. The variables are listed below.
4. Run `npm run dev` in the gateway, each service and the frontend.

| Folder | Variables |
|---|---|
| `backend/gateway` | `PORT=8000`, `FRONTEND_URL=http://localhost:5173`, `TERMINAL_SERVICE=http://localhost:8005` |
| `backend/services/auth` | `PORT=8001`, `MONGODB_URI`, `FIREBASE_PROJECT_ID` |
| `backend/services/project` | `PORT=8002`, `MONGODB_URI` |
| `backend/services/file` | `PORT=8003`, `MONGODB_URI` |
| `backend/services/ai` | `PORT=8004`, `OPENROUTER_API_KEY`, `AUTH_SERVICE=http://localhost:8001`, `FILE_SERVICE_URL=http://localhost:8003` |
| `backend/services/terminal` | `PORT=8005` |
| `backend/services/payment` | `PORT=8006`, `MONGODB_URI`, `AUTH_SERVICE=http://localhost:8001`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` |
| `frontend` | `VITE_FIREBASE_API_KEY`, `VITE_SERVER_URL=http://localhost:8000`, `VITE_TERMINAL_SERVICE_URL=http://localhost:8000` |

## Testing

The tests run against the real production image with throwaway databases:

```sh
docker compose -f tests/docker-compose.yml up -d --build --wait
node --test tests/api.test.mjs
docker compose -f tests/docker-compose.yml down
```

GitHub Actions runs them, plus lint and a package audit, on every push.

## Deploy

See [DEPLOY.md](DEPLOY.md).

## Roadmap

- [ ] Send preview errors back to the agent so it can fix them
- [ ] Show AI changes as a diff, with undo
- [ ] Save chat history
- [ ] Specialised agents for planning, testing and reviewing
- [ ] Project templates and Git integration
- [ ] One-click deployment of projects
- [ ] An isolated terminal that is safe to offer publicly
- [ ] Editing together in real time

## Vision

> What if your development environment didn't just help you write code, but could build the software with you?

## Author

**Diksha Anand**, Computer Engineering undergraduate · [@dikshaforsure](https://github.com/dikshaforsure)
