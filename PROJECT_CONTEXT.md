# PARICHAY In

**Your Voice, Any City.**

**Theme** — Everyday Access for All

PARICHAY In is a voice-first companion for Indian cities and daily errands, built for the Scaler × Wispr Flow Build for Bharat hackathon.

## Permanent requirements

- The Round 2 flow is to speak, transcribe, extract tasks, clarify, approve the itinerary, navigate, and manually complete tasks.
- Use browser speech recognition by default. Wispr is optional and requires authorized access.
- The app must start without API keys or a `.env` file.
- Never invent addresses, reviews, travel times, or translation results. Leave unavailable information unknown and clarify when the itinerary depends on it.
- City+, Community, and broader multilingual functionality are future expansion modules unless explicitly requested.
- Avoid unnecessary dependencies and unrelated features.

## Architecture

- `frontend/` uses React, TypeScript, Vite, and Tailwind CSS. Use browser `localStorage` for approved plans and manual completion state. Persist a plan only after explicit approval.
- `backend/` uses Python 3.13 and FastAPI. API routes live under `/api`.
- Docker Compose exposes the frontend and proxies API requests on port 3000 by default.

## Start with Docker Compose

```sh
docker compose up --build
```

Open <http://localhost:3000>. The health endpoint at <http://localhost:3000/api/health> returns `{"status":"ok"}`.

## Develop without Docker

Run the backend in one terminal with Python 3.13 and uv installed.

```sh
cd backend
uv sync --locked
uv run --locked uvicorn app.main:app --reload
```

Run the frontend in another terminal with Node.js 22.12 or newer.

```sh
cd frontend
npm ci
npm run dev
```

Vite forwards `/api` requests to the local backend on port 8000. Run `npm run build` in `frontend/` to check TypeScript and produce the frontend bundle.
