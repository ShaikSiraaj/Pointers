# Phase-2 changes (what was added and how to demo it)

| Req | What | Where | Demo / command |
| --- | --- | --- | --- |
| R2 | Naive Bayes classifier, evaluation report with macro-F1, confusion matrix, severity accuracy, code-mixed split | `src/lib/text-classifier.js`, `scripts/evaluate-classifier.mjs`, `docs/EVALUATION_REPORT.md` | `npm run evaluate` |
| R2 | 29 hand-written unseen sentences (5 languages/styles) | `test/data/handwritten_hard_set.csv` | included in the report |
| R3 | Spike detector (today > 2x 14-day average) and topic clustering with 3 examples | `src/lib/spike-detector.js`, `test/spike-detector.test.mjs` | `npm test` (5 injected spikes test) |
| R4 | Per-user rate limit, returns 429 | `src/lib/rate-limit.js`, `src/lib/auth-middleware.js` | set `API_RATE_LIMIT=5` in `.env`, click quickly |
| R5 | Voice (te-IN/hi-IN), buzzer, 5-step replayable tour in 3 languages | `src/lib/speech.js`, `src/components/app/OnboardingTour.jsx`, `AlertCueButton.jsx` | open app, tour appears; round "?" button replays it |
| Submit | Tag script | `scripts/tag-phase2.sh` | run once at the end |

Still not done (needs your team): WhatsApp-style input, Whisper voice-note transcription, store-staff/regional-manager roles,
the 2x14-day detector wired into the cron sweep, Lighthouse score, one-command Docker start with real keys.
