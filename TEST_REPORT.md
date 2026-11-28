# Round 2 test report

Verified on 28 November 2026. The browser tests used Chromium against the production frontend and FastAPI backend served by Compose at port 3000.

| Check | Observed result |
| --- | --- |
| Backend regression suite | Nine tests passed. Covered English, Devanagari and Romanized Hindi input, command intent, ambiguous times, explicit prerequisites, appointment conflicts, cycles and rate limiting. |
| Documents | The real upload endpoint extracted text from PDF, DOCX and UTF-8 TXT fixtures. Blank image-only-style PDFs, invalid file contents, unsupported extensions and oversized requests were rejected. Completion commands inside files became drafts. Browser upload added two tasks to the editable itinerary. |
| Planning workflow | Simulated Hindi/English-capable browser recognition callbacks supplied an English transcript to the real API. The browser test clarified two destinations, reviewed the schedule, approved, reloaded, opened the correctly encoded Maps destination and manually completed a task. Completion persisted across reload. An ambiguous completion command requested clarification. A unique match completed the intended task. Clearing the last task and confirming the empty itinerary persisted. |
| Saved journeys and discovery | Home and college survived reload. The journey URL preserved its origin and encoded destination. Nearby search preserved a query containing an ampersand. Maps was intercepted in the navigation test. |
| Mobile and accessibility | Chromium tested populated dashboards at 1440, 1280, 1024, 768, 430, 390 and 360 px. No document overflow or axe WCAG A/AA violations were detected at those widths. The first scan flagged text contrast in the next-task panel. Changing the helper text to charcoal resolved it. Screenshots were saved under the ignored frontend QA cache and inspected. |
| Build and lint | TypeScript and Vite production builds passed locally and in Docker. Ruff passed from the backend directory. Biome reported zero errors, 28 warnings and 15 informational suggestions, primarily CSS specificity and style. |
| Startup and hosting | Compose started both services without a project environment file. The health endpoint returned `ok`, the optional provider capability returned false, and a live extraction request returned two tasks and a 15:00 appointment. The root Vercel configuration validated against the published Vercel JSON schema. |

## Reproduce

Start the application from the project root with `docker compose up --build --wait`.

In `backend/`, run `uv sync --locked`, `uv run ruff check app tests` and `uv run python -m unittest discover -s tests`. The installed Starlette test client emits a deprecation warning for its httpx adapter.

In `frontend/`, run `npm ci`, `npm run lint`, `npm run build`, `npx playwright install chromium` and `npm test`. Set `QA_URL` only to override the default local app URL. The three browser scripts can also be run separately. The final mobile script passed after setting its browser request context's base URL for relative API checks.

## Verification limits

Real-device English and Hindi microphone accuracy, OS permissions, audible playback, soft keyboards and native Maps handoff still need manual testing. Automated callbacks test application behavior independently of speech-service availability. Physical travel, destination quality and route duration were outside the tests.

The keyless path was exercised. Authorized Wispr, live Places results, online language extraction and translation were unavailable for live verification. No Vercel deployment was performed. Rate limiting uses a bounded per-worker memory cache, so limits reset on cold starts and do not span replicas.

## Final release verification

Checked on 28 November 2026.

| Check | Result |
| --- | --- |
| Backend Ruff and unit tests | Ruff passed. Nine tests passed. Starlette reported its existing httpx adapter deprecation. |
| Frontend lint and build | TypeScript and Vite production build passed. Biome reported zero errors, 26 CSS warnings and 15 style suggestions. The two non-null assertion warnings were resolved. |
| Repository audit | Anonymous GitHub metadata confirmed the repository is public. The tracked source count was 2,866 nonblank application lines across frontend TypeScript/CSS and backend Python. Tracked files and configuration were inspected for credential patterns and local paths. No matches were found in the scanned release source. |
| Pitch deck | PDFium rendered all eight pages. Text extraction confirmed selectable text on every page. The PDF is 2,807,271 bytes. |
| Vercel | `npx vercel whoami` reported Logged out. GitHub exposed no existing deployments. Production checks require Vercel browser login or GitHub integration authorization. |

The recording, real-device microphone, audio, keyboard, native Maps handoff and signed-out YouTube playback require manual verification. The release preserves browser dictation and typed fallback. No live provider connection was verified.

The clean checkout of `9d4e17a` launched with `docker compose up --build --wait` on port 3000. The first dependency fetch hit an npm registry connection reset. The clean LF checkout passed using Docker's cached dependency layer. HTTP checks verified API health, disabled online provider capability, a valid manifest and both PNG icons.

`npm test` passed against the clean-checkout containers. It covered simulated speech through the real API, typed completion, clarification, schedule review, approval, local persistence, Maps destination encoding, saved locations, and TXT import. The populated dashboard passed axe and horizontal overflow checks at 1440, 1280, 1024, 768, 430, 390 and 360 px. Backend fixtures covered PDF and DOCX. Browser installation to a home screen was not exercised on a phone.
