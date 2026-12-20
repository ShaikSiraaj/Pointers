# Pointers — HWA26-EUQA Phase 2

Pointers converts multilingual retail and organisational feedback into categories, severity, action tickets and emerging-issue alerts.

## Phase-2 features

- Public and authenticated feedback forms, CSV/Excel import, category, severity, location, language and sentiment.
- Browser voice input for Telugu, Hindi and English using the Web Speech API.
- Immediate submission acknowledgement and reference-based tracking.
- Action owners, due dates, overdue highlighting and escalation.
- Store/category spike detection using today's count against the previous 14-day daily average.
- Admin and manager audit records, JWT authentication, role checks, public submission rate limiting and sensitive-feedback restrictions.
- Telugu/Hindi/English public language controls and browser text-to-speech acknowledgement.

## Requirements evidence

See [EVIDENCE.md](EVIDENCE.md), `test-evidence/README.md`, `test-evidence/classification_report.json`, `test-evidence/dataset_summary.json`, and `docs/architecture.md`.

Generate and run evidence:

```bash
npm ci
npm run evidence
npm run performance
npm test
npm run test:coverage
npm run build
```

## One-command setup

Copy the environment template to `.env`, fill in the Supabase values, then run:

```bash
docker compose up --build
```

The app is available at `http://localhost:3000`.

## Environment variables

Copy `feedback360.env.example` to `.env`:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `CRON_SECRET`
- `ALERT_WEBHOOK_URL` (optional email/push webhook)
- `LLM_PROVIDER`
- `LLM_API_KEY`
- `LLM_MODEL`

Never commit `.env` or service-role secrets.

## Database setup

Run all Supabase migrations in order:

```text
supabase/migrations/0001_schema.sql
supabase/migrations/0002_escalation.sql
supabase/migrations/0003_assignment_intelligence.sql
```

## Tests

```bash
npm test
npm run test:coverage
npm run evidence
npm run performance
npm run build
```

Tests cover escalation, ticket access, public import safeguards, spike detection and the five-injected-spike acceptance stream.
