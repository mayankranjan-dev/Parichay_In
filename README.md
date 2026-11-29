# PARICHAY In

**Your Voice, Any City.** A voice-first companion for Indian cities and daily errands, built for the Scaler × Wispr Flow Build for Bharat hackathon.

Newcomers often have a list of errands and appointments but still need to turn them into a route they can follow. PARICHAY In extracts a draft from speech, text, or a document, asks the user to resolve missing details, and saves the itinerary after approval.

## What works

- English (India) and Hindi browser dictation with a typed fallback. The local parser supports short English, Devanagari, and Romanized Hindi errands.
- Editable destinations, times, requirements and task order. The app flags conflicts and asks for clarification before approval.
- Google Maps search and directions handoffs. Users mark tasks complete themselves.
- Voice plans can turn category stops into selectable mapped places and check a walking route from the preceding stop.
- Talk can load the next destination for a driver, translate each recorded turn, and show common Hindi and Marathi ride phrases without a provider key.
- Saved home, college and workplace locations. On My Way combines a familiar journey with up to three chosen stops.
- PDF, DOCX and UTF-8 TXT imports up to 4 MB. Scanned PDFs need OCR before import.
- Browser home-screen shortcuts where supported. Saved plans and locations are separate on each browser profile and device.

## Try the airport journey

1. On Home, say “I’m at Pune Airport and I need to go to a bank first, then buy a meal at a café within walking distance.”
2. Choose **Choose places in Plan**, select a mapped bank, and choose from the cafés with walking routes from that bank. The app uses a 1.5 km walking limit. The bank list is ordered by straight-line distance among the mapped results returned.
3. Review and approve the itinerary. Open **Talk to driver** at the next stop to start with the destination already filled in. Switch who is speaking to translate the driver’s reply.

Place suggestions use OpenStreetMap data via Photon. Walking distances use FOSSGIS’s walking router. Suggested places reflect map coverage and service availability. Plan keeps a Google Maps link and manual destination entry available. Place lookups send the named starting point or selected mapped stop to these services. [Photon](https://github.com/komoot/photon) · [FOSSGIS routing](https://routing.openstreetmap.de/about.html)

## Run locally with Docker

Start Docker Desktop or Docker Engine with the Compose plugin. If you already have the project open, run only the last command from the repository root.

```sh
git clone https://github.com/mayankranjan-dev/Parichay_In.git
cd Parichay_In
docker compose up --build --wait
```

Open [the app](http://localhost:3000). The [health endpoint](http://localhost:3000/api/health) should return `{"status":"ok"}`. Guest planning works without a `.env` file or API keys.

```sh
docker compose logs -f       # Follow application logs
docker compose down          # Stop the services from the repository root
```

For optional Sarvam and Supabase features, create a root `.env` from [`.env.example`](.env.example) if one does not already exist. Fill in the relevant variables below and rerun `docker compose up --build --wait`.

## Run locally without Docker

Install Python 3.13, [uv](https://docs.astral.sh/uv/getting-started/installation/) and Node.js 22.12 or later. Start each service in its own terminal, beginning in the repository root.

```sh
# Terminal 1 — FastAPI on port 8000
cd backend
uv sync --locked
uv run --locked uvicorn app.main:app --reload
```

```sh
# Terminal 2 — Vite on port 3000
cd frontend
npm ci
npm run dev
```

Open <http://localhost:3000>. Vite proxies `/api/` requests to FastAPI on port 8000. If port 3000 is already in use, start Vite with `npm run dev -- --port 3001` and open <http://localhost:3001>.

For optional provider configuration, run `uv run --locked --env-file ../.env uvicorn app.main:app --reload` from `backend/`. Vite reads the root `.env` for the public Supabase settings.

## Tests and build

For backend checks, run `uv run ruff check app tests` and `uv run python -m unittest discover -s tests` in `backend/`. With the application running, execute `npx playwright install chromium`, `npm test`, `npm run lint` and `npm run build` in `frontend/`.

Run `node tests/trip.mjs` for the mobile airport-to-driver workflow with repeatable place and translation fixtures. Set `QA_LIVE_PLACES=1` to use live map data, `QA_LIVE_TALK=1` to use configured Sarvam translation, and `QA_TRIP_WAV` to feed a generated PCM recording through Chromium's microphone fixture.

Run `node tests/assistant.mjs` against a keyless instance to exercise automatic speech-to-action, Maps, location permission, multilingual understanding and clarification. Set `QA_URL` for a different local port. To test live Sarvam end to end, point `QA_SPEECH_FILE` at a PCM WAV containing “ATMs near airport in Pune where I am right now” followed by silence and run the same suite against the configured instance. This mode also exercises Kannada translation and synthesis. Run `node tests/voice.mjs` against a keyless instance with standalone Chrome installed to check voice feedback and provider selection. A physical microphone and audible playback require device testing.

With a Supabase URL and publishable key included in the frontend build, run `node tests/account.mjs` to exercise account workflows against simulated Supabase responses. Use `supabase/tests/workspace_rls.sql` against a database with the workspace migration applied to verify access policies.

## Project structure

React, TypeScript, Vite and Tailwind CSS serve the dashboard. FastAPI and Pydantic handle parsing, uploads and scheduling. In Docker, Nginx forwards `/api/` requests to FastAPI. Guest plans and locations use browser local storage.

```text
Parichay_In/
├── backend/
│   ├── app/
│   │   ├── api/              # Health, assistant, speech, planning and documents
│   │   ├── assistant.py      # Intent recognition and validated model fallback
│   │   ├── documents.py      # PDF, DOCX and TXT extraction
│   │   ├── limits.py         # Request size and rate limits
│   │   ├── planning.py       # Task extraction and scheduling
│   │   ├── providers.py      # Optional server-side language provider
│   │   ├── sarvam.py         # Sarvam speech and translation client
│   │   └── main.py           # FastAPI application
│   ├── tests/                # Backend regression tests
│   ├── pyproject.toml
│   └── uv.lock
├── frontend/
│   ├── public/               # App icons and web manifest
│   ├── src/
│   │   ├── account/          # Supabase authentication and workspace sync
│   │   ├── assets/           # Product logo
│   │   ├── components/       # Reusable dashboard components
│   │   ├── plans/            # Plan editing, storage and Maps links
│   │   ├── voice/            # Browser speech provider and controls
│   │   ├── App.tsx
│   │   └── styles.css
│   ├── tests/                # Browser workflow and responsive tests
│   ├── package.json
│   └── package-lock.json
├── supabase/                 # Workspace migration and access-policy tests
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
| `SARVAM_API_KEY` | Optional server-side key for Sarvam speech, translation and intent analysis. |
| `VITE_SUPABASE_URL` | Public Supabase project URL for the frontend build. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Browser publishable key. `VITE_SUPABASE_ANON_KEY` is accepted for legacy projects. |
| `WISPR_API_KEY` | Reserved placeholder for a future authorized integration. |

Speech availability depends on browser, locale, connection and device permissions. Browser dictation may send audio to the browser's speech service. The assistant keeps conversation context in memory for the current visit. The backend handles audio and documents in memory. With Sarvam configured, the assistant may send a request it cannot classify locally to Sarvam for language analysis or translation. Coordinates stay in the browser until the user opens a directions link with a device origin. Browser local storage holds guest plans and saved locations.

## Using the app

Home analyzes a request as soon as transcription finishes. Try “ATMs near airport in Pune where I am right now.” The assistant offers a Google Maps search near Pune Airport and can open Discover with the search filled in. Follow with “What about pharmacies?” to reuse the landmark. Use **Clear conversation** to start fresh. Open Maps to see businesses and directions. For a search near the device, the assistant checks location permission and falls back to the selected city if access is unavailable. Geolocation requires localhost or HTTPS. [Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started)

You can also ask for directions, the next task, your saved home, an itinerary or a translation. The Home response offers transcript editing and spoken playback. Review itinerary drafts in Plan and approve to save. Voice-requested task completion requires confirmation. Saved holds approved plans and On My Way. Settings lets you edit saved locations and preferences.

The assistant uses local English, Hindi and Hinglish parsing for common requests. With Sarvam configured, FastAPI sends unresolved requests to `glm5.3-flash`, validates the response against an intent schema, and can use translation for unresolved supported non-English requests. The app builds Maps links and drafts through its own logic. Local interpreting and guest planning work with no provider credentials. [Sarvam Chat Completions](https://docs.sarvam.ai/api/token-factory/chat-completions)

Browser speech starts by default when no Sarvam key is configured. If the browser reports a speech-service network failure, try standalone Chrome on localhost or HTTPS, or type the request. The Sarvam option sends up to 25 seconds of audio for transcription, with a 1 MB request limit. Live Sarvam transcription, translation and synthesis returned successful responses in local verification using a short synthetic speech sample. [Sarvam Speech-to-Text REST API](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api)

## Hosting and roadmap

For Vercel, import the repository using its root as the project root. The service configuration routes `/api/*` to FastAPI and other requests to Vite. Configure optional provider credentials only on the server. Wispr, team-reviewed City+ and moderated Community journeys are roadmap items.

## Accounts and multilingual Talk

The public dashboard opens in guest mode. The account control opens Supabase signup, login, profile, logout and recovery flows when a project is configured. Guest plans stay in local browser storage. Signed-in workspaces keep their plans, task completion, preferences, locations and routines separate in Supabase. Importing approved guest plans requires confirmation. The Settings page can clear local guest data.

Configure the Supabase project with `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. The legacy `VITE_SUPABASE_ANON_KEY` is supported. Run [the workspace migration](supabase/migrations/202611290001_private_workspace.sql) in the project's SQL Editor. Allow the application's `/settings` URL under Auth redirect settings for confirmation and recovery. Email delivery and hosted data synchronization require verification in your project.

Set the server-side `SARVAM_API_KEY` to prefer Sarvam for Hindi, Indian English and other supported Indian languages. Talk keeps both speakers' drafts and supports review before replay. Sarvam synthesis is available for 11 supported languages. Browser dictation, device playback and typing remain available by capability. Audio or selected text is sent to Sarvam only when you use its corresponding feature. Keep provider keys outside browser variables.

Vercel Services can route this repository's two services. Use the repository root, set the public Supabase variables on Vite and private provider variables on FastAPI. If Services is unavailable, use separate Vite and FastAPI projects with a web rewrite from `/api/*` to the HTTPS backend, followed by an SPA fallback for page routes.
