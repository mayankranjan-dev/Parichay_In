<img src="frontend/src/assets/parichay-logo.png" width="120" alt="PARICHAY In logo">

# PARICHAY In

**Your Voice, Any City.** A voice-first companion for Indian cities and daily errands, built for the Scaler × Wispr Flow Build for Bharat hackathon.

Newcomers often have a list of errands and appointments but still need to turn them into a route they can follow. PARICHAY In extracts a draft from speech, text, or a document, asks the user to resolve missing details, and saves the itinerary after approval.

| Desktop | Mobile |
| --- | --- |
| ![Desktop app with extracted errands awaiting review](docs/dashboard-desktop.jpg) | ![Mobile app showing the voice control and itinerary](docs/dashboard-mobile.jpg) |

## What works

- English (India) and Hindi browser dictation with a typed fallback. The local parser supports short English, Devanagari, and Romanized Hindi errands.
- Editable destinations, times, requirements and task order. The app flags conflicts and asks for clarification before approval.
- Google Maps search and directions handoffs. Users mark tasks complete themselves.
- Saved home, college and workplace locations. On My Way combines a familiar journey with up to three chosen stops.
- PDF, DOCX and UTF-8 TXT imports up to 4 MB. Scanned PDFs need OCR before import.
- Browser home-screen shortcuts where supported. Saved plans and locations are separate on each browser profile and device.

## Run with Docker

From the repository root, use the tracked `docker-compose.yml`.

```sh
docker compose up --build
```

Open <http://localhost:3000>. Check <http://localhost:3000/api/health> for API health. The keyless workflow starts without an environment file.

React, TypeScript, Vite and Tailwind CSS serve the dashboard. FastAPI and Pydantic handle parsing, uploads and scheduling. Nginx forwards same-origin API requests under `/api/`. Approved plans and locations use browser local storage.

## Develop and test

Run the backend and frontend in separate terminals with Python 3.13, uv and Node.js 22.12 or later.

```sh
cd backend
uv sync --locked
uv run uvicorn app.main:app --reload
```

```sh
cd frontend
npm ci
npm run dev
```

Run `uv run ruff check app tests` and `uv run python -m unittest discover -s tests` in `backend/`. With the application running, run `npx playwright install chromium`, `npm test`, `npm run lint` and `npm run build` in `frontend/`. See [TEST_REPORT.md](TEST_REPORT.md) for observed results.

## Configuration and privacy

| Variable | Purpose |
| --- | --- |
| `FRONTEND_PORT` | Optional Compose host port. Defaults to 3000. |
| `OPENAI_API_KEY` | Optional server-side credential for opt-in online parsing and translation. |
| `PARICHAY_MODEL` | Optional Chat Completions model for the authorized server-side provider. |
| `WISPR_API_KEY` | Reserved placeholder for a future authorized integration. |

Speech availability depends on browser, locale, connection and device permissions. The browser may send audio to its speech service. The app does not keep audio recordings. The backend processes document bytes in memory. Opt-in online requests send the selected text to the configured provider. Maps receives the locations passed to it. Browser local storage holds approved plans and locations on that device.

## Hosting and roadmap

The repository includes [Vercel setup instructions](DEPLOYMENT.md). The [submission checklist](submission/FINAL_SUBMISSION_CHECKLIST.md) tracks public deployment and video verification. Wispr, expanded verified translation, team-reviewed City+ and moderated Community journeys are roadmap items.

[Pitch deck](submission/PARICHAY_In_Pitch_Deck.pdf) · [Demo script](submission/DEMO_SCRIPT.md)
