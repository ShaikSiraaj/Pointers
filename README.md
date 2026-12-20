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
<div align="center">

<img src="public/brand/pointers-full.png" alt="POINTERS logo" width="320" />

# POINTERS

**Every Pointer Matters. Every Feedback Counts.**

An AI-powered feedback intelligence platform that turns raw, multilingual feedback into prioritised, owned and tracked action, and warns you about emerging problems before they spread.

![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white)
![TanStack Start](https://img.shields.io/badge/TanStack_Start-SSR-ef4444)
![Vite](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres_%2B_Auth-3ecf8e?logo=supabase&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind-3.4-38bdf8?logo=tailwindcss&logoColor=white)
![Tests](https://img.shields.io/badge/tests-node:test-green)
![License](https://img.shields.io/badge/license-MIT-blue)

</div>

---

## Table of contents

1. [Overview](#1-overview)
2. [Key features](#2-key-features)
3. [Tech stack](#3-tech-stack)
4. [System architecture](#4-system-architecture)
5. [How feedback becomes action](#5-how-feedback-becomes-action)
6. [Roles and access control](#6-roles-and-access-control)
7. [API reference](#7-api-reference)
8. [Database design](#8-database-design)
9. [AI layer](#9-ai-layer)
10. [Priority scoring](#10-priority-scoring)
11. [SLA and escalation engine](#11-sla-and-escalation-engine)
12. [Application routes (pages)](#12-application-routes-pages)
13. [Project structure](#13-project-structure)
14. [Getting started](#14-getting-started)
15. [Environment variables](#15-environment-variables)
16. [Deployment](#16-deployment)
17. [Scheduled jobs](#17-scheduled-jobs)
18. [Importing existing data](#18-importing-existing-data)
19. [Testing and linting](#19-testing-and-linting)
20. [Security model](#20-security-model)
21. [Troubleshooting](#21-troubleshooting)
22. [License](#22-license)

---

## 1. Overview

Organisations collect feedback from reviews, forms, staff notes, call transcripts and spreadsheets, but most of it is never read, and what is read is rarely turned into a fix that somebody owns.

POINTERS closes that gap. It:

- collects feedback through **QR-code feedback points**, a public form, manual entry and spreadsheet import;
- uses an **LLM** to detect the language, translate, summarise, classify each issue by category, severity and sentiment, and recommend an action, with evidence quoted from the original text;
- routes every issue to the right **department and owner** (primary and backup) for that branch;
- creates **action tickets** with SLAs, comments, verification and a full audit trail;
- **escalates automatically** (L1 warning, L2, L3) when tickets are at risk or overdue;
- detects **emerging issues** across branches and themes;
- offers an **AI assistant** and **generated reports** grounded only in the organisation's own data.

It ships with two built-in domains: **Retail** (stores and chains) and **Education** (schools, colleges, universities), each with its own departments, categories and feedback sources.

---

## 2. Key features

| Area | What you get |
| --- | --- |
| **Collection** | Public feedback form per location or feedback point (`/f/:code`), printable QR posters, in-app submission, CSV/XLSX import |
| **Tracking for submitters** | Anyone with a reference code can see status at `/track`, with no login needed |
| **AI analysis** | Language detection, translation, summary, multi-issue extraction, severity, sentiment, theme, confidence, human-review flag |
| **Human in the loop** | Managers can correct AI output; every correction is stored in `ai_review_events` |
| **Routing** | Branch-by-department assignments with primary and backup owners |
| **Ticketing** | Statuses from Open to Closed, comments, resolution evidence, verification, reopen, on-hold SLA pause |
| **Escalation** | 75% SLA warning, repeat-complaint and critical-ack rules, L2/L3 levels, idempotent notifications |
| **Emerging issues** | Branch and chain-wide spikes against a baseline, with evidence ids |
| **Analytics** | Dashboard KPIs, charts, trends, resolution KPIs, drill-down per metric |
| **Assistant and reports** | Chat over your data with cited feedback references; generated narrative reports with PDF export |
| **Administration** | Organisations, locations, departments, categories, members, knowledge base, audit logs, settings |
| **Security** | Supabase Auth (email, Google), optional authenticator-app MFA, row-level security, server-side role checks, rate-limited public form |
| **Demo mode** | One-click demo data seed and reset |

---

## 3. Tech stack

| Layer | Technology |
| --- | --- |
| Framework | **TanStack Start** (SSR) on **React 19**, file-based routing with **TanStack Router** |
| Build and server | **Vite 8** with the **Nitro** plugin (portable server output, Vercel-ready) |
| Data fetching | **TanStack Query** with SSR hydration |
| UI | **Tailwind CSS 3**, **Radix UI** primitives (shadcn/ui style components), Lucide icons, Framer Motion, Recharts |
| Forms and validation | React Hook Form, **Zod** (all server inputs are validated) |
| Backend as a service | **Supabase**: Postgres, Auth (with MFA), Storage |
| AI | Anthropic Messages API by default, or any OpenAI-compatible API (OpenAI, Groq and others) |
| Other | `qrcode` (QR posters), `jspdf` + `html2canvas` (PDF export), `xlsx` (spreadsheet import), `react-leaflet`, `three` |
| Quality | ESLint 9, Node's built-in test runner |

---

## 4. System architecture

POINTERS is a single full-stack application. The browser never talks to the database tables directly. All reads and writes go through **server functions** that verify the caller, check the caller's role in their organisation, and then use the Supabase service-role key on the server.

```mermaid
flowchart LR
    subgraph Client["Browser"]
        UI["React 19 UI<br/>TanStack Router + Query"]
        SBJS["Supabase JS client<br/>(anon key: Auth only)"]
    end

    subgraph Server["TanStack Start server (Nitro)"]
        MW["Middleware<br/>dbRequestMiddleware<br/>authMiddleware / requireUser"]
        SF["Server functions<br/>(typed RPC, Zod-validated)"]
        CRON["/api/cron/escalate<br/>(secret-protected)"]
        DOM["Domain modules<br/>analysis, escalation,<br/>workspace-core, imports"]
        LLMC["llm.server.js"]
    end

    subgraph Supabase["Supabase"]
        AUTH["Auth<br/>email, Google, TOTP MFA"]
        PG[("Postgres<br/>RLS on, no public policies")]
        STO[("Storage<br/>private 'uploads' bucket")]
    end

    LLM["LLM provider<br/>Anthropic or OpenAI-compatible"]
    SCHED["Hosting scheduler<br/>(e.g. Vercel Cron)"]

    UI -->|"sign in"| SBJS --> AUTH
    UI -->|"RPC + Bearer access token"| MW --> SF
    SF --> DOM
    DOM -->|"service-role key"| PG
    SF --> STO
    DOM --> LLMC --> LLM
    MW -->|"auth.getUser(token)"| AUTH
    SCHED -->|"Authorization: Bearer CRON_SECRET"| CRON --> DOM
```

### Request lifecycle

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant S as Server function
    participant A as Supabase Auth
    participant D as Postgres
    B->>B: supabase.auth.getSession()
    B->>S: POST server fn (Authorization: Bearer access_token)
    S->>A: auth.getUser(token)
    A-->>S: user (or 401 UNAUTHORIZED)
    S->>D: load profile + membership
    S->>S: requireOrg(roles) → 403 if role not allowed
    S->>S: validate input with Zod
    S->>D: read/write scoped to organization_id
    S-->>B: JSON result
```

### Design decisions

- **Server-side data access only.** Row-level security is enabled on every table with no public policies, so the anon key cannot read or write data. The service-role key is only used on the server.
- **Multi-tenant by `organization_id`.** Every row carries an organisation id and every server function resolves the caller's organisation and membership first.
- **Typed RPC instead of hand-written REST.** Server functions give end-to-end types, validation and middleware. The only plain HTTP routes are the secret-protected cron endpoints.
- **Idempotent background work.** Escalation sweeps use a database lease lock, and notifications, tickets, alerts and AI analyses use idempotency keys with unique indexes.
- **Additive migrations.** `0002` through `0006` add columns and tables without dropping existing data.

---

## 5. How feedback becomes action

```mermaid
flowchart TD
    A["Feedback arrives<br/>QR / public form / in-app / import"] --> B["Stored as feedback<br/>status: pending, reference code FB-XXXX"]
    B --> C{"AI analysis<br/>(manager triggers, or automatic)"}
    C --> D["Language, translation, summary<br/>1..n extracted issues"]
    D --> E["Evidence check<br/>evidence must appear in original text"]
    E --> F["Priority score 0-100<br/>+ routing to department / owner"]
    F --> G{"Needs human review?"}
    G -- yes --> H["Manager reviews and corrects<br/>(logged in ai_review_events)"]
    G -- no --> I
    H --> I["Action ticket created<br/>owner, SLA, recommended action"]
    I --> J["In progress → Resolved → Verified → Closed"]
    I --> K["SLA clock runs"]
    K -->|"75% elapsed"| L["L1 warning"]
    L -->|"overdue / repeat complaints / critical unacknowledged"| M["L2 escalation"]
    M -->|"still unresolved"| N["L3 escalation"]
    D --> O["Emerging-issue detector<br/>compares to baseline per branch and chain"]
    O --> P["Alert with evidence ids"]
```

A submitter can follow progress at any time with their reference code on the **Track** page. They see status, severity, issue categories and ticket progress, but never internal comments or personal data.

---

## 6. Roles and access control

Roles are stored per organisation in `memberships.role`:

| Role | Purpose |
| --- | --- |
| `org_admin` | Full control of the organisation: settings, departments, categories, members, taxonomy import, AI configuration |
| `manager` | Runs the feedback workflow: analysis, routing, review, locations, feedback points, imports, alerts, reports |
| `department_owner` | Works tickets for their own departments (and branches) |
| `submitter` | Can submit and follow their own feedback |

Access is enforced in two layers: `requireUser` (valid Supabase token) and `requireOrg(db, user, roles)` (membership and role). Ticket visibility for department owners is further limited by explicit branch-department assignments and by `visibility = restricted` for sensitive categories.

---

## 7. API reference

POINTERS exposes **two HTTP cron endpoints** and a set of **typed server functions**.

### 7.1 HTTP endpoint

#### `POST | GET /api/cron/analyze`

Automatically analyses queued feedback from CSV imports and retries records left in `processing` for more than ten minutes. Public QR submissions are analysed immediately; this endpoint drains the remaining queue in batches.

| | |
| --- | --- |
| **Auth** | `Authorization: Bearer <CRON_SECRET>` or header `x-cron-secret: <CRON_SECRET>` |
| **Batching** | Up to 15 feedback records per run, with at most three analyses in parallel |
| **Schedule** | Vercel Hobby uses the included daily fallback schedule. While an authorized manager is signed in, the app automatically drains the pending queue. Vercel Pro can use a per-minute schedule. |

#### `POST | GET /api/cron/escalate`

Runs the scheduled sweep for **every active organisation**: ticket escalation (warnings, L2, L3) and emerging-issue detection.

| | |
| --- | --- |
| **Auth** | `Authorization: Bearer <CRON_SECRET>` or header `x-cron-secret: <CRON_SECRET>`. If `CRON_SECRET` is unset, every call returns `401`. |
| **Concurrency** | Per-organisation lease lock (`claim_escalation_sweep`, 900 s) so overlapping runs never double-process |
| **Batching** | Organisations paged 100 at a time, up to 300 tickets per organisation per run |

Example:

```bash
curl -X POST https://YOUR-APP.vercel.app/api/cron/escalate \
  -H "Authorization: Bearer $CRON_SECRET"
```

Response `200`:

```json
{
  "ok": true,
  "organizations": 3,
  "processed": 128,
  "warnings": 9,
  "escalatedL2": 2,
  "escalatedL3": 0,
  "emergingAlerts": 1,
  "failures": []
}
```

`ok` is `false` and `failures` lists `{ organizationId, error }` when an organisation failed, was already being swept, or its lock could not be released. Unauthorised calls return `401 {"error":"Unauthorized"}`.

### 7.2 Server functions (typed RPC)

Server functions are defined with `createServerFn` in `src/lib/fns/*.js`. The app calls them through TanStack Start's generated client, which sends them to the framework's internal RPC route (`/_serverFn/…`). **Those URLs are generated at build time and are not a stable public API**, so call them from the app code, not from external scripts. Every function validates its input with Zod.

Unless stated, the caller must be signed in and belong to an organisation. "Any member" means any role.

#### Public (no sign-in) · `fns/public.js`

| Function | Method | Input | Returns | Notes |
| --- | --- | --- | --- | --- |
| `getPublicForm` | POST | `code` (3–40 chars, letters/digits/`-`) | Organisation, location, point name, categories, sources, or `{found:false}` | Resolves a location code or feedback-point code; hides suspended organisations |
| `submitPublicFeedback` | POST | `code`, `text` (5–4000), optional `rating` (1–5), `category`, `is_anonymous`, `name`, `email`, `phone`, `language`, `source` | `{ reference }` | **Rate limited: 5 per 10 minutes** per hashed IP + location (`429` when exceeded). Anonymous submissions drop all personal fields. Notifies admins and managers |
| `trackFeedback` | POST | `reference` | Status, sentiment, severity, summary, issues and tickets (limited fields), or `{found:false}` | Read-only status lookup |

#### Workspace and reading data · `fns/workspace.js`, `fns/metrics.js`

| Function | Method | Roles | Purpose |
| --- | --- | --- | --- |
| `getWorkspace` | GET | Any member | Current user, organisation, membership and settings |
| `getMyOrganizations` | GET | Signed-in | Organisations the user belongs to |
| `getDashboard` | POST | Any member | KPIs, charts, trends and resolution metrics with filters |
| `getMetricDetail` | POST | Any member | Drill-down behind a dashboard metric |
| `listFeedback` / `getFeedbackDetail` | POST | Any member | Paged, filtered feedback and one feedback record with its issues and tickets |
| `listIssues` | POST | Any member | Extracted issues |
| `listTickets` / `getTicket` | POST | Any member | Tickets (scoped by role and assignment) and one ticket with comments and history |
| `listAlerts` | GET | Any member | Emerging-issue alerts |
| `listNotifications` | GET | Any member | The caller's notifications |
| `listKnowledge` | GET | Any member | Knowledge-base documents |
| `listReports` | GET | Any member | Generated reports |
| `listMembers` | GET | `org_admin`, `manager` | Organisation members |
| `listAuditLogs` | GET | `org_admin`, `manager` | Audit trail |

#### Feedback workflow · `fns/feedback.js`

| Function | Method | Roles | Purpose |
| --- | --- | --- | --- |
| `submitFeedback` | POST | Any member | Submit feedback from inside the app (text 5–4000, rating, category, department, location, …) |
| `analyzeFeedback` | POST | `org_admin`, `manager` | Run AI analysis on one feedback record (`id`) |
| `analyzePending` | POST | `org_admin`, `manager` | Analyse up to `limit` (1–5) pending records per call |
| `routeIssue` | POST | `org_admin`, `manager` | Route an issue to a department; optionally override `severity` and `priority_score`, add a `comment` |
| `reviewIssue` | POST | `org_admin`, `manager` | Human correction of category, subcategory, severity, evidence; logged for audit |
| `createTicket` | POST | `org_admin`, `manager`, `department_owner` | Create a ticket from an issue (duplicate-safe via `ticket_creation_key`) |
| `updateTicket` | POST | `org_admin`, `manager`, `department_owner` | Change status, owner, resolution notes, verification, evidence, hold or reopen. `Closed` requires `Verified`. |
| `addTicketComment` | POST | `org_admin`, `manager`, `department_owner` | Comment on a ticket |
| `detectEmerging` | POST | `org_admin`, `manager` | Run the emerging-issue detector on demand |
| `updateAlert` | POST | `org_admin`, `manager` | Acknowledge, resolve or dismiss an alert |
| `markNotificationsRead` | POST | Any member | Mark notifications as read |
| `escalateOverdueTickets` | POST | `org_admin`, `manager` | Run the escalation sweep on demand |

Ticket statuses: `Open`, `Assigned`, `In Progress`, `Resolved`, `Verified`, `Closed`, `Reopened`, `Escalated`, `On Hold`.

#### Imports · `fns/imports.js`

| Function | Method | Roles | Purpose |
| --- | --- | --- | --- |
| `importTaxonomy` | POST | `org_admin` | Import departments and categories from a spreadsheet |
| `importLocations` | POST | `org_admin`, `manager` | Import branches or locations |
| `importFeedback` | POST | `org_admin`, `manager` | Import historical feedback (parsed on the server) |

#### Administration · `fns/admin.js`

| Function | Method | Roles | Purpose |
| --- | --- | --- | --- |
| `updateProfile` | POST | Signed-in | Update own name, title, phone |
| `createOrganization` / `switchOrganization` | POST | Signed-in | Create an organisation (creator becomes `org_admin`) or switch the active one |
| `saveSettings` | POST | `org_admin` | Organization configuration, scoring, escalation and encrypted default member password |
| `saveDepartment` | POST | `org_admin` | Create or edit a department |
| `saveCategory` / `deleteCategory` | POST | `org_admin` | Manage issue categories (department, minimum severity, resolution and escalation hours, sensitivity) |
| `saveMember` / `removeMember` | POST | `org_admin` | Manage members and roles (`org_admin`, `manager`, `department_owner`, `submitter`). New members use the configured organization default password, or a unique cryptographically random password if none is set; existing accounts keep their passwords. |
| `saveLocation` | POST | `org_admin`, `manager` | Manage locations (region, cluster, manager and escalation emails) |
| `saveLocationDepartmentAssignment` | POST | `org_admin`, `manager` | Set primary and backup owner for a branch and department |
| `saveFeedbackPoint` | POST | `org_admin`, `manager` | Create a QR feedback point (unique `public_code`) |
| `saveOperationalEvent` | POST | `org_admin`, `manager` | Log an operational change (used to explain trends) |
| `saveLocationDailyMetric` | POST | `org_admin`, `manager` | Record daily transaction counts for normalised rates |
| `saveKnowledge` / `deleteKnowledge` | POST | `org_admin`, `manager` | Manage knowledge-base documents |
| `seedDemo` / `resetDemo` | POST | Signed-in / `org_admin` | Load or clear demo data |

Org admins can configure the default for new members in **Settings → Default password for new members**. That same password is assigned to each new account until the admin changes or clears it; clearing it restores unique random passwords. The password is encrypted at rest and is never included in workspace data. Members can change their own password in **Settings → Change your password** after logging in. The app does not email passwords, so admins must share the configured or generated login password through a secure channel.

#### AI · `fns/ai.js`

| Function | Method | Roles | Purpose |
| --- | --- | --- | --- |
| `askAssistant` | POST | Any member | Ask a question (2–500 chars, up to 8 history turns). Answers only from aggregated organisation data and returns `answer` plus `references` (feedback codes used) |
| `generateReport` | POST | `org_admin`, `manager` | Generate and store a narrative report for a period |
| `testMlConnection` | POST | `org_admin` | Health-check an external model endpoint (`GET {url}/health`). Blocks private and local addresses to prevent SSRF |

### 7.3 Error conventions

| Status | Meaning |
| --- | --- |
| `400` / validation error | Input failed Zod validation |
| `401` | Missing or invalid session (`code: "UNAUTHORIZED"`) or bad cron secret |
| `403` | Role does not allow the action |
| `404` | Record not found, or invalid public code |
| `429` | Public feedback rate limit exceeded |
| `500` | Configuration problem (for example missing `LLM_API_KEY`) or unexpected failure |

---

## 8. Database design

PostgreSQL on Supabase. Tables use text UUID primary keys and are scoped by `organization_id`. RLS is enabled on all of them; only `profiles` has a self-read policy.

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ LOCATIONS : has
    ORGANIZATIONS ||--o{ DEPARTMENTS : has
    ORGANIZATIONS ||--o{ ISSUE_CATEGORIES : defines
    ORGANIZATIONS ||--o{ MEMBERSHIPS : has
    ORGANIZATIONS ||--o{ FEEDBACK : receives
    LOCATIONS ||--o{ FEEDBACK_POINTS : "QR points"
    LOCATIONS ||--o{ LOCATION_DEPARTMENT_ASSIGNMENTS : staffed_by
    DEPARTMENTS ||--o{ LOCATION_DEPARTMENT_ASSIGNMENTS : covers
    MEMBERSHIPS ||--o{ LOCATION_DEPARTMENT_ASSIGNMENTS : "primary / backup"
    FEEDBACK_POINTS ||--o{ FEEDBACK : collects
    FEEDBACK ||--o{ EXTRACTED_ISSUES : yields
    FEEDBACK ||--o{ AI_REVIEW_EVENTS : corrected_by
    EXTRACTED_ISSUES ||--o| ACTION_TICKETS : becomes
    ACTION_TICKETS ||--o{ TICKET_COMMENTS : has
    ACTION_TICKETS ||--o{ TICKET_ESCALATION_EVENTS : logs
    LOCATIONS ||--o{ EMERGING_ALERTS : triggers
    LOCATIONS ||--o{ LOCATION_DAILY_METRICS : measures
    LOCATIONS ||--o{ OPERATIONAL_EVENTS : records
    ORGANIZATIONS ||--o{ REPORTS : generates
    ORGANIZATIONS ||--o{ KNOWLEDGE_DOCUMENTS : stores
    ORGANIZATIONS ||--o{ NOTIFICATIONS : sends
    ORGANIZATIONS ||--o{ AUDIT_LOGS : records

    ORGANIZATIONS {
        text id PK
        text name
        text domain "retail or education"
        text status
        jsonb priority_weights
        jsonb escalation_config
    }
    FEEDBACK {
        text id PK
        text reference "FB-XXXX"
        text text
        text status
        text sentiment
        text severity
        float confidence
        bool human_review_required
    }
    EXTRACTED_ISSUES {
        text id PK
        text category
        text severity
        float priority_score
        text theme_label
        text analysis_identity "unique"
    }
    ACTION_TICKETS {
        text id PK
        text ticket_number
        text status
        int escalation_level
        text owner_email
        timestamptz closed_at
    }
```

### Tables

| Table | Purpose | Migration |
| --- | --- | --- |
| `profiles` | One row per auth user (auto-created by a trigger on `auth.users`) | 0001 |
| `organizations` | Tenant, domain, SLA and priority settings, AI provider | 0001, 0002 |
| `locations` | Branches, campuses and stores, with region, cluster and escalation contacts | 0001, 0002 |
| `departments`, `issue_categories` | Routing taxonomy with severity floor and deadlines | 0001 |
| `memberships` | User role per organisation, with branch and department scope | 0001 |
| `feedback`, `feedback_sources` | Raw feedback and AI results; allowed sources | 0001, 0003 |
| `extracted_issues` | One row per issue found in a feedback record | 0001, 0003 |
| `action_tickets`, `ticket_comments` | Work items, SLA and verification data, discussion | 0001, 0002, 0003 |
| `ticket_escalation_events` | History of L1/L2/L3 transitions and their triggers | 0002 |
| `emerging_alerts` | Branch and chain-wide spike alerts with evidence | 0001, 0003 |
| `notifications` | In-app notifications with delivery status and idempotency key | 0001, 0002 |
| `knowledge_documents`, `reports`, `audit_logs` | Knowledge base, generated reports, audit trail | 0001 |
| `location_department_assignments` | Primary and backup owner per branch and department | 0003 |
| `feedback_points` | QR feedback points with unique `public_code` | 0003 |
| `ai_review_events` | Human corrections of AI output | 0003 |
| `location_daily_metrics`, `operational_events` | Transaction counts and operational context | 0003 |
| `public_feedback_rate_limits`, `escalation_sweep_locks` | Rate-limit buckets and sweep leases | 0003 |

### Database functions

| Function | Purpose |
| --- | --- |
| `handle_new_user()` | Trigger that creates a `profiles` row on sign-up |
| `consume_public_feedback_rate_limit(bucket, max, window)` | Atomic rate limiting for the public form |
| `claim_escalation_sweep(org, token, lease_seconds)` | Acquire the per-organisation sweep lock |
| `release_escalation_sweep(org, token)` | Release the lock |

**Storage:** a private `uploads` bucket; authenticated users may only insert into their own folder.

---

## 9. AI layer

`src/lib/llm.server.js` is the single entry point (`invokeLLM`). It is server-only and supports:

| `LLM_PROVIDER` | Endpoint | Default model |
| --- | --- | --- |
| `anthropic` (default) | `https://api.anthropic.com/v1/messages` | `claude-sonnet-5-5` |
| `openai` | `${LLM_BASE_URL}/chat/completions` (any OpenAI-compatible API, such as OpenAI or Groq) | `gpt-4o-mini` |

Structured results are requested as strict JSON against a JSON schema and parsed defensively.

**Analysis pipeline** (`analysis.server.js`, prompt version `feedback360-analysis-v2`):

1. Detect language, translate to English, write a summary.
2. Extract one or more issues, each with category, subcategory, sentiment, severity, actionability, department, short-term and long-term action, a canonical theme, evidence and confidence.
3. **Validate** (`analysis-validation.server.js`): evidence must literally appear in the original feedback, and unsupported recommendations are replaced instead of accepted.
4. Apply the category's minimum severity, compute the priority score and resolve the department and owner.
5. Store an `analysis_identity` hash so retries never create duplicate issues.
6. Flag `human_review_required` when confidence is low.

**Assistant safety:** the assistant prompt treats feedback text as untrusted data and ignores instructions inside it; it must quote exact numbers from the supplied data and end with the feedback references it relied on.

An organisation can alternatively point to its own model through `ai_provider = external` and an `external_api_url`; the endpoint is health-checked via `testMlConnection`.

---

## 10. Priority scoring

Every issue gets a score from 0 to 100:

```
score = 100 × ( 0.35·severity + 0.20·frequency + 0.20·trend + 0.15·impact + 0.10·actionability )
```

Each factor is normalised to 0–1. Severity maps as Low 0.25, Medium 0.50, High 0.75, Critical 1.00. Weights and the Low / Medium / High thresholds (defaults **34 / 59 / 79**) are configurable per organisation in **Settings**. Each score is stored with a human-readable breakdown (`priority_breakdown`), so a manager can always see why something ranked where it did.

---

## 11. SLA and escalation engine

Escalation runs from the cron endpoint, or manually with `escalateOverdueTickets`.

```mermaid
stateDiagram-v2
    [*] --> Open
    Open --> Assigned: owner set
    Assigned --> InProgress: work started
    InProgress --> OnHold: SLA clock paused
    OnHold --> InProgress
    InProgress --> Resolved: resolution submitted
    Resolved --> Verified: verified
    Resolved --> Reopened: rejected
    Verified --> Closed
    Closed --> Reopened: new SLA cycle
    Reopened --> InProgress
    InProgress --> Escalated: L2 or L3 rule fires
    Escalated --> Resolved
```

| Level | Trigger | Notified |
| --- | --- | --- |
| **L1 warning** | 75% of the SLA elapsed (`warning_percentage`) | Branch manager and department owner |
| **L2** | Repeat complaints (3 or more in 7 days), unacknowledged critical ticket after 2 hours, or the category's own escalation deadline | Area manager and central department lead |
| **L3** | SLA exceeded by the L3 multiplier (default 2×), or a Critical/High ticket still unresolved 24 hours after L2 | Regional head and organisation admin |

Defaults (`DEFAULT_ESCALATION_CONFIG`, editable per organisation):

```js
{ warning_percentage: 75, critical_acknowledgement_hours: 2,
  repeat_complaint_threshold: 3, repeat_complaint_lookback_days: 7,
  l3_sla_multiplier: 2, l2_to_l3_hours: 24, pause_sla_on_hold: true }
```

Other rules worth knowing:

- An escalation never **downgrades** a ticket (an L2 warning cannot reset an L2 or L3 ticket).
- **On Hold** pauses the SLA (`pause_sla_on_hold`); the paused time is accumulated and excluded.
- **Reopening** starts a new SLA cycle (`sla_cycle_started_at`).
- Ten similar reports for the same department and branch **auto-create** a ticket.
- Every transition is stored in `ticket_escalation_events`, and notifications use idempotency keys, so repeated sweeps never spam anyone.

---

## 12. Application routes (pages)

**Public**

| Path | Page |
| --- | --- |
| `/` | Landing page (hero, features, how it works, domains, FAQ) |
| `/login`, `/register` | Sign in and sign up (email and password, Google, 6-digit email code, MFA challenge) |
| `/forgot-password`, `/reset-password` | Password recovery |
| `/f/:code` | Public feedback form for a location or feedback point |
| `/feedback-poster/:code` | Printable QR poster |
| `/track` | Track feedback by reference code |

**Signed-in (`_authed`)**

| Path | Page |
| --- | --- |
| `/onboarding` | Create or choose an organisation |
| `/dashboard`, `/analytics`, `/insights/:metric` | KPIs, charts, drill-downs |
| `/submit` | Submit feedback |
| `/feedback`, `/feedback/:id` | Feedback list and detail with AI output |
| `/analyzer` | AI analysis queue |
| `/issues` | Extracted issues, routing and review |
| `/tickets`, `/tickets/:id` | Ticket board and detail |
| `/emerging` | Emerging-issue alerts |
| `/assistant` | AI assistant chat |
| `/reports` | Generated reports and PDF export |
| `/notifications` | Notification centre |
| `/locations`, `/departments`, `/users` | Organisation structure and team |
| `/knowledge` | Knowledge base |
| `/settings` | Weights, SLAs, escalation, AI provider |

---

## 13. Project structure

```text
.
├── public/brand/                 Logos
├── scripts/
│   └── import-data.mjs           Bulk import from data-export/ into Supabase
├── supabase/migrations/
│   ├── 0001_schema.sql           Core tables, RLS, profile trigger, storage bucket
│   ├── 0002_escalation.sql       Escalation columns and events
│   ├── 0003_assignment_intelligence.sql  Assignments, QR points, reviews, locks, rate limits
│   ├── 0004_member_password.sql           Encrypted organization default member password
│   ├── 0005_ticket_original_due_date.sql   Preserve ticket's initial due date for escalation notices
│   └── 0006_email_notification_delivery.sql  Email delivery status and idempotency fields
├── src/
│   ├── start.js                  Global request and function middleware
│   ├── router.jsx                Router + query client + SSR integration
│   ├── routeTree.gen.ts          Generated route tree (do not edit)
│   ├── routes/                   File-based routes (+ api/cron/escalate.js)
│   ├── components/
│   │   ├── ui/                   Radix / shadcn-style primitives
│   │   ├── app/                  App shell, sidebar, topbar, stat cards
│   │   ├── auth/                 Login, register, MFA, reset flows
│   │   ├── dashboard/            KPIs, charts, filters, tables
│   │   ├── landing/              Marketing sections
│   │   └── imports/              Import UI
│   ├── lib/
│   │   ├── fns/                  Server functions (the API): public, workspace, feedback,
│   │   │                         admin, imports, metrics, ai
│   │   ├── analysis.server.js    AI analysis, ticket creation, emerging detection
│   │   ├── escalation.server.js  SLA and escalation engine
│   │   ├── workspace-core.js     Roles, audit, notifications, priority and dashboard maths
│   │   ├── llm.server.js         LLM provider adapter
│   │   ├── db.server.js          Supabase admin client, authenticate()
│   │   ├── auth-middleware.js    requireUser and related middleware
│   │   ├── taxonomy.js           Default retail and education taxonomies, weights
│   │   ├── demo.server.js        Demo data generator
│   │   └── report-export.js      PDF export helpers
│   └── hooks/
├── test/                         escalation.test.mjs, workflow-intelligence.test.mjs
├── feedback360.env.example       Environment template
├── vite.config.js                TanStack Start + Nitro + React plugins
└── package.json
```

---

## 14. Getting started

### Prerequisites

- **Node.js 20 or newer** (the `start` script uses `node --env-file`) and npm
- A free **Supabase** project
- An API key for an LLM provider (Anthropic by default)

### 1. Set up Supabase (once)

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New query**, and run in order:
   `supabase/migrations/0001_schema.sql`, then `0002_escalation.sql`, `0003_assignment_intelligence.sql`,
   `0004_member_password.sql`, `0005_ticket_original_due_date.sql`, and `0006_email_notification_delivery.sql`.
   Existing installations should run migrations they have not applied yet.
3. **Project Settings → API**: copy the Project URL, the `anon` key and the `service_role` key.
4. **Authentication → Providers → Email**: for quick local testing turn **Confirm email** off. If you keep it on, edit **Email Templates → Confirm signup** to include `{{ .Token }}` so people receive the 6-digit code the sign-up screen asks for.
5. **Authentication → URL Configuration**: set Site URL to `http://localhost:3000` and add your production domain under Redirect URLs later.
6. Optional: enable **Google** under Providers with your OAuth client id and secret.

### 2. Run locally

```bash
git clone https://github.com/ShaikSiraaj/Pointers.git
cd Pointers
npm install
cp feedback360.env.example .env     # then fill in the values
npm run dev                          # http://localhost:3000
```

### 3. Production build

```bash
npm run build
npm start        # node --env-file=.env .output/server/index.mjs
```

### Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server with SSR |
| `npm run build` | Production build (Nitro output) |
| `npm start` | Run the built server with `.env` |
| `npm test` | Run the unit tests (`node --test test/*.test.mjs`) |
| `npm run test:coverage` | Run tests and require at least 60% line coverage |
| `npm run test:integration` | Run the public-route HTTP integration smoke test |
| `npm run benchmark` | Classify 1,000 synthetic items and enforce the 60-second budget |
| `npm run setup` | Copy the env template (if needed), install dependencies, and start development |
| `npm run lint` / `lint:fix` | ESLint |
| `npm run import-data` | Import exported data into Supabase |

---

### Phase-2 one-command/container options

For the local start script:

```bash
npm run setup
```

The script creates `.env` from `feedback360.env.example` when `.env` is absent, runs `npm ci`, and starts Vite.
Fill in real Supabase and optional provider values before using authenticated or live-provider flows.

With Docker Engine and Docker Compose installed:

```bash
docker compose up --build
```

Compose uses `feedback360.env.example` for the application container; replace placeholder values with deployment/test values.

Phase-2 evidence commands:

```bash
npm run benchmark
npm test
npm run test:coverage
npm run test:integration
```

## 15. Environment variables

Copy `feedback360.env.example` to `.env`.

| Variable | Required | Scope | Description |
| --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | Yes | Browser | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Yes | Browser | Public anon key (Auth and Storage only) |
| `SUPABASE_URL` | Yes | Server | Same project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | **Server only** | Full database access. Never expose or commit it. Also used to hash IPs for rate limiting |
| `MEMBER_PASSWORD_ENCRYPTION_KEY` | When using organization default passwords | **Server only** | Base64-encoded 32-byte encryption key; keep stable and secret so saved passwords remain decryptable |
| `CRON_SECRET` | Yes for cron | **Server only** | Long random string that authorises `/api/cron/escalate` |
| `SMTP_HOST` | For email notifications | **Server only** | SMTP server hostname |
| `SMTP_PORT` | For email notifications | **Server only** | SMTP port (465 uses implicit TLS; other ports use STARTTLS when available) |
| `SMTP_USERNAME` | Optional | **Server only** | SMTP username; configure together with `SMTP_PASSWORD` |
| `SMTP_PASSWORD` | Optional | **Server only** | SMTP password; configure together with `SMTP_USERNAME` |
| `EMAIL_FROM` | For email notifications | **Server only** | Valid sender email address |
| `EMAIL_FROM_NAME` | No | **Server only** | Sender display name |
| `LLM_PROVIDER` | No | Server | `anthropic` (default) or `openai` |
| `LLM_API_KEY` | Yes for AI | **Server only** | Provider API key |
| `LLM_MODEL` | No | Server | Overrides the default model |
| `LLM_BASE_URL` | No | Server | Only for `openai`; for example `https://api.groq.com/openai/v1` |

Groq example: `LLM_PROVIDER=openai`, `LLM_BASE_URL=https://api.groq.com/openai/v1`, `LLM_MODEL=openai/gpt-oss-120b`.

When the provider returns HTTP 429, the feedback remains pending and the queue honors `Retry-After` (capped at 24 hours) before retrying. Actual throughput is bounded by the selected model's RPM and TPM quotas; a 1,000-analysis-per-minute rate is not guaranteed by the application.

Generate `MEMBER_PASSWORD_ENCRYPTION_KEY` with:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Changing this key makes existing organization default passwords unreadable. Set the same secret in local and deployed server environments; it is never needed by the browser.

Set the SMTP variables in the server's `.env` file and in the deployment platform's server environment to enable assignment, customer-confirmation, customer-resolution, and escalation emails. Keep SMTP credentials server-only; an email delivery failure is recorded in `notifications` and does not undo ticket creation, resolution, or escalation.

Action-ticket creation and resolution emails use the signed-in staff member's email address as `From` and their profile name as the display name. When using Gmail SMTP, each such address must be configured as a verified “Send mail as” alias on the authenticated Gmail account. Other automated email uses `EMAIL_FROM` and `EMAIL_FROM_NAME`.

---

## 16. Deployment

### Vercel

1. Import the GitHub repository.
2. **Application Preset:** `Vite` (the Nitro plugin emits `.vercel/output`). Do **not** use the plain `Node` preset; it looks for a server entry file and the build fails with `No entrypoint found`.
3. **Build Command:** `npm run build`. Leave **Output Directory** and **Install Command** empty.
4. Add every variable from [section 15](#15-environment-variables) under **Environment Variables**.
5. In Supabase, add your Vercel domain to **Authentication → URL Configuration → Redirect URLs** and set it as the Site URL.
6. Deploy, then add the cron job from [section 17](#17-scheduled-jobs).

### Self-hosted

```bash
npm ci && npm run build
node --env-file=.env .output/server/index.mjs
```

Put it behind a reverse proxy that sets `x-forwarded-for` or `x-real-ip`; the public form's rate limiter uses it.

---

## 17. Scheduled jobs

Vercel Hobby allows cron jobs only once per day, so `vercel.json` uses a daily fallback schedule. An authenticated manager session automatically processes the queue while the app is open. To have server-side queue processing continue with no manager signed in, use a host/plan that supports frequent scheduled jobs and configure `/api/cron/analyze` accordingly. Set `CRON_SECRET` in the deployment environment.

For self-hosted deployments, configure a scheduler to call `/api/cron/analyze` frequently enough to drain the feedback queue. Configure `/api/cron/escalate` separately if scheduled ticket escalation and emerging-issue detection are required.

Example Vercel schedule (`vercel.json`). When `CRON_SECRET` is set as an environment variable, Vercel sends it as a Bearer token automatically:

```json
{
  "crons": [{ "path": "/api/cron/escalate", "schedule": "*/30 * * * *" }]
}
```

Check Vercel's current plan limits for cron frequency (Hobby plans are restricted to infrequent schedules). Any other scheduler can call it directly:

```bash
curl -fsS -X POST "$APP_URL/api/cron/escalate" -H "Authorization: Bearer $CRON_SECRET"
```

---

## 18. Importing existing data

1. Create `data-export/` and place one file per entity, as JSON or CSV (`Organization`, `Location`, `Department`, `IssueCategory`, `FeedbackSource`, `Membership`, `Feedback`, `ExtractedIssue`, `ActionTicket`, `TicketComment`, `EmergingAlert`, `KnowledgeDocument`, `Notification`, `Report`, `AuditLog`).
2. Make sure `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are in `.env`.
3. Run `npm run import-data`. Original ids are preserved and tables are loaded in dependency order.

Inside the app, admins and managers can also import taxonomy, locations and feedback from spreadsheets.

---

## 19. Testing and linting

```bash
npm test
npm run lint
```

The test suite uses Node's built-in runner and covers:

- ticket auto-creation at ten similar reports;
- SLA baseline and the 75% warning, and On Hold pause accounting;
- L2 and L3 eligibility, no downgrades, and sweeps that let L2 reach L3;
- AI evidence validation and replacement of unsupported recommendations;
- stable analysis identity across whitespace and case changes;
- branch-department assignments constraining ticket access;
- reopened SLA cycles and category-level escalation deadlines;
- semantic repeat complaints across branches;
- migration safety (additive, idempotency constraints, rate-limit and lock safeguards);
- QR code generation for feedback URLs.

---

## 20. Security model

| Concern | Control |
| --- | --- |
| Direct database access | RLS on every table with no public policies; data only reachable through server functions |
| Authentication | Supabase Auth with email and password, Google, email OTP and optional TOTP authenticator MFA |
| Authorisation | `requireUser` then `requireOrg(roles)` on every protected function; tenant scoping by organisation |
| Sensitive categories | `visibility = restricted` limits who can see the record |
| Input safety | Zod validation with length limits on every server function |
| Public form abuse | Rate limit of 5 requests per 10 minutes per hashed IP and location; submitter data dropped for anonymous submissions |
| Secrets | Service-role, LLM and cron keys are server-only and never sent to the browser |
| Prompt injection | Feedback text is treated as untrusted; AI evidence must exist in the source text |
| SSRF | External model endpoints cannot be private, local or link-local addresses |
| Audit | Admin and workflow actions are written to `audit_logs`; AI corrections to `ai_review_events` |
| Cron | Fails closed when `CRON_SECRET` is missing |

Report vulnerabilities privately to the repository owner rather than opening a public issue.

---

## 21. Troubleshooting

| Problem | Fix |
| --- | --- |
| Vercel build fails with `No entrypoint found in "/vercel/build"` | The preset is `Node`. Change **Framework Preset** to `Vite` and redeploy |
| `AI is not configured: set LLM_API_KEY` | Add `LLM_API_KEY` (and `LLM_PROVIDER` if not using Anthropic) |
| Sign-up asks for a 6-digit code but none arrives | Add `{{ .Token }}` to the Supabase **Confirm signup** template, or turn Confirm email off for testing |
| Redirected to the wrong URL after login or reset | Set Supabase **Site URL** and **Redirect URLs** to your real domain |
| `/api/cron/escalate` returns `401` | `CRON_SECRET` is unset on the server, or the header does not match |
| `Sweep is active on another worker` in cron response | A previous run holds the 15-minute lease. It expires on its own |
| Public form returns `429` | The rate limit was hit; wait about 10 minutes |
| Empty dashboard | No feedback has been analysed yet. Use **Analyzer**, or load demo data from **Onboarding** (Load demo data) or **Settings** (Load demo organizations) |

---

## 22. License

Released under the [MIT License](LICENSE). Copyright (c) 2026 Shaik Siraaj.
