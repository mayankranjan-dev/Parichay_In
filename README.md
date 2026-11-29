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

Install Docker Desktop or Docker Engine with the Compose plugin, then start Docker. Clone the repository and run the following commands from the project root.

```sh
git clone https://github.com/mayankranjan-dev/Parichay_In.git
cd Parichay_In
docker compose up --build
```

Open <http://localhost:3000>. Check <http://localhost:3000/api/health> for API health. The keyless workflow starts without an environment file or API keys. To stop the services, press Ctrl+C and run `docker compose down` from the project root.

React, TypeScript, Vite and Tailwind CSS serve the dashboard. FastAPI and Pydantic handle parsing, uploads and scheduling. Nginx forwards same-origin API requests under `/api/`. Approved plans and locations use browser local storage.

## Develop and test

Install Python 3.13, [uv](https://docs.astral.sh/uv/getting-started/installation/) and Node.js 22.12 or later. From the project root, start the backend in one terminal.

```sh
cd backend
uv sync --locked
uv run --locked uvicorn app.main:app --reload
```

```sh
cd frontend
npm ci
npm run dev
```

Open <http://localhost:3000>. Vite forwards API requests to the backend at port 8000. Run the frontend commands in a second terminal opened at the project root.

For backend checks, run `uv run ruff check app tests` and `uv run python -m unittest discover -s tests` in `backend/`. With the application running, execute `npx playwright install chromium`, `npm test`, `npm run lint` and `npm run build` in `frontend/`.

Run `node tests/voice.mjs` with standalone Google Chrome installed to check voice feedback and provider selection. Set `QA_URL` if the app uses a different local port. The automated speech checks use simulated events or headless Chrome. Test normal dictation separately with a physical microphone.

## Project structure

```text
Parichay_In/
├── backend/
│   ├── app/
│   │   ├── api/              # Health, planning and document endpoints
│   │   ├── documents.py      # PDF, DOCX and TXT extraction
│   │   ├── limits.py         # Request size and rate limits
│   │   ├── planning.py       # Task extraction and scheduling
│   │   ├── providers.py      # Optional server-side language provider
│   │   └── main.py           # FastAPI application
│   ├── tests/                # Backend regression tests
│   ├── pyproject.toml
│   └── uv.lock
├── frontend/
│   ├── public/               # App icons and web manifest
│   ├── src/
│   │   ├── assets/           # Product logo
│   │   ├── components/       # Reusable dashboard components
│   │   ├── plans/            # Plan editing, storage and Maps links
│   │   ├── voice/            # Browser speech provider and controls
│   │   ├── App.tsx
│   │   └── styles.css
│   ├── tests/                # Browser workflow and responsive tests
│   ├── package.json
│   └── package-lock.json
├── docs/                     # Application screenshots
├── .env.example              # Optional settings
├── docker-compose.yml
└── vercel.json               # Vercel service routing
```

## Configuration and privacy

| Variable | Purpose |
| --- | --- |
| `FRONTEND_PORT` | Optional Compose host port. Defaults to 3000. |
| `OPENAI_API_KEY` | Optional server-side credential for opt-in online parsing and translation. |
| `PARICHAY_MODEL` | Optional Chat Completions model for the authorized server-side provider. |
| `SARVAM_API_KEY` | Optional server-side key for Sarvam speech-to-text. |
| `WISPR_API_KEY` | Reserved placeholder for a future authorized integration. |

Speech availability depends on browser, locale, connection and device permissions. The browser may send audio to its speech service. The app does not keep audio recordings. The backend processes document bytes in memory. Opt-in online requests send the selected text to the configured provider. Maps receives the locations passed to it. Browser local storage holds approved plans and locations on that device.

## Using the app

Home shows the current plan's progress, next stop, recent itineraries and routine shortcuts. Use Plan to enter errands by voice, text or document, resolve missing details and approve the itinerary. Saved holds approved plans and On My Way. Settings lets you edit saved locations and explains which preferences stay on the device.

Browser speech starts by default. If the browser reports a speech-service network failure, try standalone Chrome on localhost or HTTPS, or type the request. To enable the Sarvam option, set `SARVAM_API_KEY` on the FastAPI server and restart it. Docker Compose also reads this variable from its environment. Select Sarvam in the voice provider control. It sends up to 25 seconds of audio for transcription, with a 1 MB request limit. Live Sarvam transcription requires a provider key and remains unverified in this workspace. [Sarvam Speech-to-Text REST API](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api)

## Hosting and roadmap

For Vercel, import the repository using its root as the project root. The service configuration routes `/api/*` to FastAPI and other requests to Vite. Configure optional provider credentials only on the server. Wispr, expanded verified translation, team-reviewed City+ and moderated Community journeys are roadmap items.
