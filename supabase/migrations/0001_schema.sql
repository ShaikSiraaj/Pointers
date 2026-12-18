-- Feedback360 schema for Supabase (generated from the original entity definitions)
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  role text not null default 'user',
  "organization_id" text,
  "organization_ids" jsonb,
  "job_title" text,
  "phone" text
);
create index if not exists profiles_org_idx on public.profiles(organization_id);
alter table public.profiles enable row level security;

create table if not exists public.action_tickets (
  id text primary key default gen_random_uuid()::text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  "organization_id" text,
  "ticket_number" text,
  "issue_id" text,
  "feedback_id" text,
  "feedback_reference" text,
  "location_id" text,
  "department_id" text,
  "department_name" text,
  "title" text,
  "description" text,
  "category" text,
  "severity" text,
  "priority_score" double precision,
  "owner_email" text,
  "owner_name" text,
  "status" text,
  "due_date" text,
  "created_at" text,
  "resolution_notes" text,
  "resolution_date" text,
  "resolved_by_email" text,
  "resolved_by_name" text,
  "verification_status" text,
  "recommended_action" text,
  "history" jsonb,
  "attachments" jsonb,
  "sla_hours" double precision,
  "created_by_name" text
);
create index if not exists action_tickets_org_idx on public.action_tickets(organization_id);
alter table public.action_tickets enable row level security;

create table if not exists public.audit_logs (
  id text primary key default gen_random_uuid()::text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  "organization_id" text,
  "actor_email" text,
  "actor_name" text,
  "action" text,
  "entity_type" text,
  "entity_id" text,
  "details" text
);
create index if not exists audit_logs_org_idx on public.audit_logs(organization_id);
alter table public.audit_logs enable row level security;

create table if not exists public.departments (
  id text primary key default gen_random_uuid()::text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  "organization_id" text,
  "name" text,
  "code" text,
  "description" text,
  "email" text,
  "active" boolean
);
create index if not exists departments_org_idx on public.departments(organization_id);
alter table public.departments enable row level security;

create table if not exists public.emerging_alerts (
  id text primary key default gen_random_uuid()::text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  "organization_id" text,
  "location_id" text,
  "location_name" text,
  "department_id" text,
  "department_name" text,
  "category" text,
  "current_count" double precision,
  "baseline_rate" double precision,
  "change_percent" double precision,
  "severity" text,
  "confidence" double precision,
  "evidence_ids" jsonb,
  "recommended_action" text,
  "status" text,
  "window_days" double precision,
  "detected_at" text,
  "note" text
);
create index if not exists emerging_alerts_org_idx on public.emerging_alerts(organization_id);
alter table public.emerging_alerts enable row level security;

create table if not exists public.extracted_issues (
  id text primary key default gen_random_uuid()::text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  "organization_id" text,
  "feedback_id" text,
  "location_id" text,
  "department_id" text,
  "department_name" text,
  "category" text,
  "subcategory" text,
  "sentiment" text,
  "severity" text,
  "actionable" boolean,
  "recommended_action" text,
  "long_term_action" text,
  "priority_score" double precision,
  "priority_breakdown" jsonb,
  "confidence" double precision,
  "evidence" text,
  "status" text,
  "ticket_id" text,
  "submitted_at" text
);
create index if not exists extracted_issues_org_idx on public.extracted_issues(organization_id);
alter table public.extracted_issues enable row level security;

create table if not exists public.feedback (
  id text primary key default gen_random_uuid()::text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  "organization_id" text,
  "reference" text,
  "location_id" text,
  "department_id" text,
  "category" text,
  "rating" double precision,
  "text" text,
  "source" text,
  "language" text,
  "detected_language" text,
  "translated_text" text,
  "summary" text,
  "is_anonymous" boolean,
  "submitter_name" text,
  "submitter_email" text,
  "submitter_phone" text,
  "submitter_user_id" text,
  "attachments" jsonb,
  "status" text,
  "analysis_error" text,
  "sentiment" text,
  "severity" text,
  "priority_score" double precision,
  "actionable" boolean,
  "confidence" double precision,
  "human_review_required" boolean,
  "ai_model" text,
  "analyzed_at" text,
  "visibility" text,
  "issue_count" double precision,
  "related_count" double precision,
  "duplicate_of" text,
  "submitted_at" text,
  "created_by_name" text
);
create index if not exists feedback_org_idx on public.feedback(organization_id);
alter table public.feedback enable row level security;

create table if not exists public.feedback_sources (
  id text primary key default gen_random_uuid()::text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  "organization_id" text,
  "name" text,
  "active" boolean
);
create index if not exists feedback_sources_org_idx on public.feedback_sources(organization_id);
alter table public.feedback_sources enable row level security;

create table if not exists public.issue_categories (
  id text primary key default gen_random_uuid()::text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  "organization_id" text,
  "domain" text,
  "name" text,
  "description" text,
  "department_id" text,
  "department_name" text,
  "subcategories" jsonb,
  "min_severity" text,
  "resolution_deadline_hours" double precision,
  "escalation_after_hours" double precision,
  "sensitive" boolean,
  "active" boolean,
  "sort_order" double precision
);
create index if not exists issue_categories_org_idx on public.issue_categories(organization_id);
alter table public.issue_categories enable row level security;

create table if not exists public.knowledge_documents (
  id text primary key default gen_random_uuid()::text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  "organization_id" text,
  "title" text,
  "doc_type" text,
  "content" text,
  "department_id" text,
  "tags" jsonb,
  "active" boolean,
  "created_by_name" text
);
create index if not exists knowledge_documents_org_idx on public.knowledge_documents(organization_id);
alter table public.knowledge_documents enable row level security;

create table if not exists public.locations (
  id text primary key default gen_random_uuid()::text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  "organization_id" text,
  "name" text,
  "code" text,
  "type" text,
  "city" text,
  "address" text,
  "active" boolean
);
create index if not exists locations_org_idx on public.locations(organization_id);
alter table public.locations enable row level security;

create table if not exists public.memberships (
  id text primary key default gen_random_uuid()::text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  "organization_id" text,
  "user_id" text,
  "user_email" text,
  "full_name" text,
  "role" text,
  "location_ids" jsonb,
  "department_ids" jsonb,
  "status" text,
  "job_title" text,
  "phone" text
);
create index if not exists memberships_org_idx on public.memberships(organization_id);
alter table public.memberships enable row level security;

create table if not exists public.notifications (
  id text primary key default gen_random_uuid()::text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  "organization_id" text,
  "user_email" text,
  "type" text,
  "title" text,
  "message" text,
  "link" text,
  "read" boolean,
  "severity" text
);
create index if not exists notifications_org_idx on public.notifications(organization_id);
alter table public.notifications enable row level security;

create table if not exists public.organizations (
  id text primary key default gen_random_uuid()::text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  "name" text,
  "domain" text,
  "type" text,
  "city" text,
  "address" text,
  "contact_email" text,
  "contact_phone" text,
  "is_demo" boolean,
  "demo_key" text,
  "status" text,
  "members" jsonb,
  "admin_ids" jsonb,
  "priority_weights" jsonb,
  "priority_thresholds" jsonb,
  "default_member_password_encrypted" text,
  "sla_hours" double precision,
  "retention_days" double precision,
  "emerging_multiplier" double precision,
  "ai_provider" text,
  "external_api_url" text,
  "external_model_id" text,
  "taxonomy_file_uri" text,
  "taxonomy_file_name" text,
  "taxonomy_imported_at" text
);
alter table public.organizations enable row level security;

create table if not exists public.reports (
  id text primary key default gen_random_uuid()::text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  "organization_id" text,
  "title" text,
  "report_type" text,
  "period_start" text,
  "period_end" text,
  "summary" jsonb,
  "narrative" text,
  "created_by_name" text,
  "status" text
);
create index if not exists reports_org_idx on public.reports(organization_id);
alter table public.reports enable row level security;

create table if not exists public.ticket_comments (
  id text primary key default gen_random_uuid()::text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text,
  "organization_id" text,
  "ticket_id" text,
  "author_email" text,
  "author_name" text,
  "body" text
);
create index if not exists ticket_comments_org_idx on public.ticket_comments(organization_id);
alter table public.ticket_comments enable row level security;

-- ACCESS MODEL
-- All app data is read and written by the server with the service-role key, which bypasses RLS;
-- the server code enforces organisation scoping. RLS is enabled with NO policies on every table so the
-- public (anon / authenticated) API can never read or write them directly. The one exception: a signed-in
-- user may read their own profile row.
create policy "profiles read own" on public.profiles for select to authenticated using (id = auth.uid());

-- Create a profile row automatically when someone signs up.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)), 'user')
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Private storage bucket for feedback attachments and import files.
insert into storage.buckets (id, name, public) values ('uploads', 'uploads', false) on conflict (id) do nothing;
drop policy if exists "uploads insert own folder" on storage.objects;
create policy "uploads insert own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'uploads' and (storage.foldername(name))[1] = auth.uid()::text);
