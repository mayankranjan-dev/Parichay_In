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

The repository's `docker-compose.yml` defines both services.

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
## Round 2 usage

Speak or type errands, correct the transcript, and choose **Review request**. Review the extracted tasks, fill in each destination or select **No travel needed**, and confirm ambiguous appointment times. **Review itinerary** applies dependencies and appointment ordering. After checking conflicts, choose **Approve & save itinerary**. Opening Maps leaves completion in your hands.

The local parser supports short clauses separated by newlines, semicolons, “then”, “phir”, “और” or “फिर”. It recognises destinations after English prepositions and before Hindi postpositions, explicit clock times, requirements introduced by “with” or “bring”, and simple “before” or “after” task relationships. Examples include “Collect the parcel from the post office then visit the clinic at 3 pm with ID”, “बैंक से पैसे निकालो फिर दूध खरीदो”, and “market se sabzi lo aur collect parcel from office”. Review compound nouns, complex sentences and inferred clause boundaries manually. Times refer to the day being planned. The schedule uses explicit times and task relationships. Journey duration is unknown.

“Next”, “agla kaam” and “अगला काम” show the next task. “Complete” followed by a unique part of a pending title marks that task complete. Ambiguous matches prompt a choice. “Nearby pharmacy” opens a Maps search handoff. Save home, college and workplace in Settings, then use **On My Way** to open a familiar journey with up to three chosen pending destinations from an approved plan.

Upload a text PDF, DOCX or UTF-8 TXT under **Import errands from a document**. The server accepts up to 4,000,000 bytes, 12,000 text characters, 40 tasks and 50 PDF pages. It reads uploads in memory and treats document text as draft tasks. Scanned PDFs need OCR before import.

Browser speech and local parsing work without secrets. For opt-in online task parsing and English/Hindi translation, set authorized server-side `OPENAI_API_KEY` and `PARICHAY_MODEL` values. The selected model must support Chat Completions. Online parsing sends the submitted request to the provider. Talk sends the selected speaker's text for translation. Wispr and verified Places results require separate authorized access. Community and curated City+ remain roadmap items.

## Vercel preparation

Use the repository root as the Vercel project root. The root `vercel.json` defines a Vite frontend and a Python FastAPI service with same-origin API rewrites. Plans and saved locations live in the browser. Uploads require no persistent storage. Optional secrets belong in backend environment settings. Application throttling is per worker and client address. A public deployment can apply shared edge rate limits across replicas.

Configuration references are [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite), [FastAPI on Vercel](https://vercel.com/docs/frameworks/backend/fastapi), and [Vercel Services](https://vercel.com/docs/services).
