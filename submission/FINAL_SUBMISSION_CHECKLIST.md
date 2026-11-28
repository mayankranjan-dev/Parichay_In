# Final submission checklist

Reviewed 28 November 2026.

| Requirement | Status | Evidence |
| --- | --- | --- |
| Public GitHub repository | PASS | GitHub's anonymous repository API returned `private: false`. [PARICHAY In on GitHub](https://github.com/mayankranjan-dev/Parichay_In) |
| Tracked Docker Compose submission file | PASS | `docker-compose.yml` defines the frontend and backend. Git records the rename from `compose.yaml`. |
| Clean-checkout Docker startup | PASS | Clean checkout started on port 3000 and the app passed browser tests. See [TEST_REPORT.md](../TEST_REPORT.md). |
| No mandatory environment file or API keys | PASS | The clean checkout had no project environment file or provider keys. The FastAPI capability check and browser planning workflow passed. `.env.example` describes the optional settings. |
| Approximately 300 or more original application lines | PASS | The source-only count exceeded 2,800 nonblank lines across frontend TypeScript/CSS and backend Python. It excludes dependencies, lockfiles, test code and generated files. |
| Public or unlisted YouTube demo within three minutes | NOT VERIFIED | The video requires user recording and upload. [2:45 demo script](DEMO_SCRIPT.md) |
| Pitch deck has at most 30 pages and is under 10 MB | PASS | Eight rendered pages, 2,807,271 bytes, and selectable text verified on each page. [Pitch deck](PARICHAY_In_Pitch_Deck.pdf) |
| Optional public production URL | NOT VERIFIED | Vercel CLI returned Logged out. No GitHub deployments were visible. Run `npx vercel login` and complete browser authorization, or authorize the GitHub integration. [Deployment instructions](../DEPLOYMENT.md) |
| Production release matches submitted application code | NOT VERIFIED | Requires a production deployment and a Git commit comparison in Vercel. |
| Real phone, microphone and public Maps handoff | NOT VERIFIED | Automated checks cover browser-emulated widths, speech callbacks and the Maps URL. Run the physical-device checklist before recording. |
| Hackathon form submitted | NOT VERIFIED | The user will submit the form after verifying the YouTube link. |

**NOT READY** until the mandatory YouTube recording and public or unlisted playback are verified.
