# POINTERS — Every Pointer Matters. Every Feedback Counts.

AI-powered feedback intelligence platform. React 19 + TanStack Start, with **Supabase** (Postgres, Auth, Storage) as the backend.

## 1. Set up Supabase (once)
1. Create a free project at https://supabase.com.
2. Open **SQL Editor -> New query**, paste the whole file `supabase/migrations/0001_schema.sql`, and click **Run**.
   This creates all tables, the access rules, the automatic profile trigger and the private `uploads` storage bucket.
3. Run `supabase/migrations/0002_escalation.sql`, then `supabase/migrations/0003_assignment_intelligence.sql` in the same SQL Editor. Existing installations that already ran `0002_escalation.sql` should apply only `0003_assignment_intelligence.sql`.
4. **Project Settings -> API**: copy the Project URL, the `anon` key and the `service_role` key.
5. **Authentication -> Providers -> Email**: for quick local testing turn **Confirm email** OFF (sign-up then signs you in instantly).
   If you keep it ON, open **Authentication -> Email Templates -> Confirm signup** and include `{{ .Token }}` in the message so people receive the 6-digit code the sign-up screen asks for.
6. **Authentication -> URL Configuration**: set Site URL to `http://localhost:3000` (and add your real domain later under Redirect URLs).
7. Optional - Google sign-in: **Authentication -> Providers -> Google**, add your Google OAuth client ID/secret.

## 2. Run it
```bash
npm install
cp feedback360.env.example .env  # then fill in the keys from step 1.3 and your LLM key
npm run dev                 # http://localhost:3000
```
Production: `npm run build` then `npm start`.

## 3. Bring your old data (optional)
Put exported files in `data-export/` (see the note inside) and run `npm run import-data`.

## Settings you need
| Variable | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Browser access to Auth/Storage |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Server-only database access - never expose or commit |
| `MEMBER_PASSWORD_ENCRYPTION_KEY` | Server-only base64-encoded 32-byte key for encrypted organization default member passwords |
| `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL` | AI analysis, assistant and reports (`anthropic` or `openai`) |
| `CRON_SECRET` | Server-only secret required to authorize the scheduled escalation and emerging-issue sweep |

Configure your hosting scheduler to call `POST /api/cron/escalate` with `Authorization: Bearer <CRON_SECRET>`. The endpoint runs ticket escalation and emerging-issue detection; no external scheduler is provisioned by this repository.

## How it works
- All data is read/written on the server (`src/lib/db.server.js`) with the service-role key; every server function checks the signed-in user and their organization role. Row-level security is enabled with no public policies, so the tables cannot be reached directly from a browser.
- Sign-in uses Supabase Auth (email + password, Google, optional authenticator-app two-step verification).
- Uploads go to the private `uploads` bucket; spreadsheet imports are parsed on the server.
- Organization managers can assign primary/backup owners by branch and department, create feedback points with printable QR posters, log operational changes, and record daily transaction counts. Transaction-normalized rates remain unavailable until the selected period has complete daily counts; unsupported financial exposure is shown as unknown.
- Semantic themes are confidence-scored candidates with manager approval/rejection and supporting feedback. Public feedback submissions are rate-limited per source and location.
