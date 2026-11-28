# Deployment

## Docker

From a clean checkout, run `docker compose up --build --wait`. Verify the dashboard on port 3000 and `GET /api/health`. The tracked configuration is `docker-compose.yml`. Optional values are documented in `.env.example`.

## Vercel

1. Sign in to the account that owns the Vercel project. From the repository root, run `npx vercel login` and finish browser authorization. For Git import, authorize the Vercel GitHub app for `mayankranjan-dev/Parichay_In` and use the repository root as the project root.
2. Use an account with Vercel Services access. The root `vercel.json` routes `/api/*` to the FastAPI service and other paths to Vite. If Vercel requires a paid plan, stop before creating paid resources.
3. Link the repository with `npx vercel link` and deploy the verified commit with `npx vercel deploy --prod`, or deploy `main` from the linked GitHub project. Browser calls use relative `/api/` URLs.
4. Leave provider variables blank for the keyless flow. Authorized provider credentials belong in server-side environment settings. Confirm the uploaded source excludes local env files and caches.
5. Check the production URL in a signed-out browser. Verify onboarding loads without login and compare Vercel's Git commit with the submitted commit. Check health, extraction, itinerary review, document upload, Maps handoff, and mobile layouts.

Document inputs are capped at 4,000,000 bytes and processed in memory. Request throttling is per worker. Public deployments can apply shared rate limiting at the edge. Approved plans and locations remain on the device.

[Vercel Services](https://vercel.com/docs/services) · [Vite](https://vercel.com/docs/frameworks/frontend/vite) · [FastAPI](https://vercel.com/docs/frameworks/backend/fastapi) · [Deploy CLI](https://vercel.com/docs/cli/deploy)
