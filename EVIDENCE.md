# Phase-2 Evidence — Team Megatrons (HWA26-EUQA), POINTERS

How to read this: each requirement lists the **files** that implement it, the **tests** that prove it, and the **screenshot**.
Screenshots named `NN-*.png` already exist in `docs/evidence/` (real command output). Screenshots named `UI-*.png` are
**to be captured by the team** from the running app (instructions in the last section).
Status:  done and tested ·  partly done ·  not done. Nothing below is claimed beyond what the tests and code show.

Commands used: `npm test`, `npm run test:coverage`, `npm run evaluate`, `npm run benchmark`, `npm run test:integration`.

---

## R1 — Feedback ingestion and manager action board (10) — 

| Done-when | Status | Files | Tests | Screenshot |
| --- | --- | --- | --- | --- |
| 1a. Web form |  | `src/routes/f.$code.jsx`, `src/lib/fns/public.js`, `src/routes/_authed/submit.jsx` | `workflow-intelligence.test.mjs` (public feedback migration) | `UI-01-web-form.png` |
| 1b. CSV upload |  | `src/lib/fns/imports.js`, `src/lib/csv.js`, `src/lib/import-batches.js` | `import-batches.test.mjs` (2), `member-import.test.mjs` (2) | `UI-02-csv-import.png` |
| 1c. WhatsApp-style text |  | — | — | — |
| 1d. Voice notes (transcribed) |  | — | — | — |
| 2. Category, severity, store, language, sentiment per item |  | `src/lib/analysis.server.js`, `src/lib/analysis-processor.server.js`, `src/lib/analysis-validation.server.js` | `workflow-intelligence.test.mjs` (AI evidence, retry identity), `analysis-queue.test.mjs` (4) | `UI-03-feedback-list.png` |
| 3. Owner + due date; overdue turns red |  | `src/lib/escalation.server.js`, `src/routes/_authed/tickets.index.jsx`, `src/lib/ticket-access.server.js` | `escalation.test.mjs` (9), `workflow-intelligence.test.mjs` (SLA, deadlines) | `UI-04-tickets-owner-due.png` (confirm the overdue colour is red) |
| 4. Customer acknowledgement within 1 minute |  | `src/lib/email-notifications.server.js` (email to opted-in customer on ticket creation and on resolution) | `email-notifications.test.mjs` (8) | not measured: timing of the 1-minute rule has no test |

Terminal evidence: `01-unit-tests.png`.

## R2 — Multilingual classification with measured accuracy (9) — 

| Done-when | Status | Files | Tests | Screenshot |
| --- | --- | --- | --- | --- |
| 1. ≥ 300 labelled items committed |  320 (synthetic template data; 29 extra hand-written) | `test/data/multilingual_customer_feedback.csv`, `test/data/handwritten_hard_set.csv` | `datasets.test.mjs` (balanced labels, 20% held-out) | `03-evaluation.png` |
| 2. Category macro-F1 ≥ 0.75 + confusion matrix |  1.000 on held-out (see caveat) | `src/lib/text-classifier.js`, `scripts/evaluate-classifier.mjs`, `docs/EVALUATION_REPORT.md` | run `npm run evaluate` | `03-evaluation.png` |
| 3. Severity accuracy ≥ 80% |  100% held-out ·  62% on hand-written set | same | same | `03-evaluation.png` |
| 4. Code-mixed evaluated separately |  | same (report section "Per language" and code-mixed row) | same | `03-evaluation.png` |

**Caveat to state openly at the demo:** the 320 items are templates, so the held-out score is optimistic. On the 29 unseen
hand-written sentences category accuracy is 82.8% and severity accuracy is 62.1%. The in-app analysis still uses the LLM;
`text-classifier.js` is the measured offline method.

## R3 — Early-warning detection (7) — 

| Done-when | Status | Files | Tests | Screenshot |
| --- | --- | --- | --- | --- |
| 1. Spike when today > 2× 14-day average |  function ·  not yet wired into the cron sweep | `src/lib/spike-detector.js` (`detectSpikes`) | `spike-detector.test.mjs` tests 1–2 | `06-r3-r4-tests.png` |
| 2. New topics clustered with 3 examples |  function ·   app uses its own "semantic themes" | `src/lib/spike-detector.js` (`clusterTopics`), `src/routes/_authed/emerging.jsx` | `spike-detector.test.mjs` test 4 | `UI-05-emerging-issues.png` |
| 3. Alert by email within 2 minutes |   email sending exists; 2-minute timing not tested | `src/lib/email-notifications.server.js`, `src/routes/api/cron/escalate.js` | `email-notifications.test.mjs` (escalation email) | — |
| 4. 5 injected spikes: ≥ 4 found, ≤ 1 false alarm |  | `test/spike-detector.test.mjs` | test 3 | `06-r3-r4-tests.png` |

## R4 — Role-based access and data protection (7) —  

| Done-when | Status | Files | Tests | Screenshot |
| --- | --- | --- | --- | --- |
| 1. Roles; 403 on wrong role |   roles are `user`, `manager`, `department_owner`, `org_admin`, `super_admin`; no separate store-staff / regional-manager roles | `src/lib/access-scope.js`, `src/lib/ticket-access.server.js`, `src/lib/auth-middleware.js` | `access-scope.test.mjs` (2), `workflow-intelligence.test.mjs` (branch-department access) | `UI-06-two-roles.png` |
| 2. Validation + rate limit (429) |  per-user limit on signed-in calls; public form already limited | `src/lib/rate-limit.js`, `src/lib/auth-middleware.js`, `src/lib/fns/public.js` | `rate-limit.test.mjs` (2) | `06-r3-r4-tests.png`, `UI-07-rate-limit-429.png` |
| 3. Passwords hashed, secrets in `.env`, no sensitive fields exposed |  Supabase Auth hashes passwords; organization default passwords encrypted at rest | `src/lib/member-password.server.js`, `feedback360.env.example` | `member-password.test.mjs` (5) | — |
| 4. Audit log viewable by admin |   audit table and settings view exist; not covered by an automated test | `supabase/migrations/0001_schema.sql`, `src/lib/fns/workspace.js`, `src/routes/_authed/settings.jsx` | — | `UI-08-audit-log.png` |

## R5 — Telugu/Hindi and accessible web app (5) —  

| Done-when | Status | Files | Tests | Screenshot |
| --- | --- | --- | --- | --- |
| 1. English/Telugu/Hindi with language switch |   switch and dictionary exist; screens not all verified for hard-coded English | `src/lib/LanguageContext.jsx`, `src/components/app/LanguageSelector.jsx` | — | `UI-09-telugu-screen.png` |
| 2. Alerts clear without reading (icon, colour, buzzer/voice) |  buzzer + vibration + te-IN/hi-IN voice | `src/lib/speech.js`, `src/components/app/AlertCueButton.jsx` | — (browser API; manual) | `UI-05-emerging-issues.png` |
| 3. 360 px, no horizontal scroll, Lighthouse ≥ 90 |  not measured | — | — | `UI-10-mobile-360.png`, `UI-11-lighthouse.png` |
| 4. Onboarding ≤ 5 steps, replayable |  5 steps, 3 languages, "?" button replays | `src/components/app/OnboardingTour.jsx`, `src/components/app/AppShell.jsx` | — (manual) | `UI-12-tour.png` |

## NFR — Performance, tests, one-command setup (4) —  

| Done-when | Status | Files | Tests / command | Screenshot |
| --- | --- | --- | --- | --- |
| 1. Classify 1,000 items < 1 minute |  ~0.3 s for category + severity with the real classifier | `scripts/evaluate-classifier.mjs` (timing row), `scripts/performance-benchmark.mjs` (keyword stub, ~9 ms) | `npm run evaluate`, `npm run benchmark` | `03-evaluation.png`, `04-benchmark.png` |
| 2. Coverage ≥ 60%, one command |  93.66% lines | `scripts/test-with-coverage.mjs` | `npm run test:coverage` | `02-coverage.png` |
| 3. End-to-end / integration test |   starts the app and checks public routes load; does not walk the full user flow | `test/e2e-smoke.test.mjs` | `npm run test:integration` | `05-integration.png` |
| 4. One-command setup + README |   `docker-compose.yml` and README exist; needs real Supabase/LLM keys, so a clean machine will not fully work from one command | `docker-compose.yml`, `Dockerfile`, `README.md`, `docs/PHASE2_CHANGES.md` | — | `UI-13-docker-start.png` |

---

## Screenshots the team must capture (cannot be generated without the live app)

| File | What to show |
| --- | --- |
| `UI-01-web-form.png` | Public feedback form open (`/f/<code>`), ideally with Telugu text typed |
| `UI-02-csv-import.png` | Import screen after a CSV upload with the success summary |
| `UI-03-feedback-list.png` | Feedback list with category, severity, store, language, sentiment visible |
| `UI-04-tickets-owner-due.png` | Tickets page with owner, due date and one overdue ticket |
| `UI-05-emerging-issues.png` | Emerging issues page with an alert and the alert-sound button |
| `UI-06-two-roles.png` | Two browser windows: admin vs manager, and the "not allowed" message for the wrong role |
| `UI-07-rate-limit-429.png` | The "Too many requests" error (set `API_RATE_LIMIT=5` in `.env`) |
| `UI-08-audit-log.png` | Settings page audit log with a critical action |
| `UI-09-telugu-screen.png` | Main screen with the language set to Telugu |
| `UI-10-mobile-360.png` | Browser dev tools at 360 px width, no horizontal scrollbar |
| `UI-11-lighthouse.png` | Lighthouse report, Accessibility score |
| `UI-12-tour.png` | Onboarding tour step in Hindi or Telugu |
| `UI-13-docker-start.png` | Terminal after the one-command start |

Put the images in `docs/evidence/` so the links in this file work.
