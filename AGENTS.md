# Working on PARICHAY In

- Treat [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) as the permanent product and architecture requirements. Update [BUILD_STATUS.md](BUILD_STATUS.md) with completed work, verification commands, results, and blockers.
- Prioritize the Round 2 sequence of speech, transcription, task extraction, clarification, itinerary approval, navigation, and manual completion. Keep City+, Community, and broader multilingual work out of scope unless explicitly requested.
- Default to browser speech recognition. Use Wispr only with authorized access. Keep startup independent of API credentials and `.env`.
- Ask for clarification when missing information affects the itinerary. Never invent addresses, reviews, travel times, or translation results.
- Store explicitly approved plans and their manual completion state in browser `localStorage`. Keep backend endpoints under `/api`.
- Keep changes modular and use the existing stack. Avoid unnecessary dependencies and unrelated features. Update the corresponding lockfile when a dependency manifest changes.
