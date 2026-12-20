-- Additive assignment, QR feedback-point, review, impact, and intelligence support.

create table if not exists public.location_department_assignments (
  id text primary key default gen_random_uuid()::text,
  organization_id text not null,
  location_id text not null references public.locations(id) on delete cascade,
  department_id text not null references public.departments(id) on delete cascade,
  primary_membership_id text references public.memberships(id) on delete set null,
  backup_membership_id text references public.memberships(id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, location_id, department_id)
);
alter table public.location_department_assignments enable row level security;
create index if not exists location_department_assignments_org_location_idx
  on public.location_department_assignments(organization_id, location_id, active);

create table if not exists public.feedback_points (
  id text primary key default gen_random_uuid()::text,
  organization_id text not null,
  location_id text not null references public.locations(id) on delete cascade,
  name text not null,
  public_code text not null unique default replace(gen_random_uuid()::text, '-', ''),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.feedback_points enable row level security;
create index if not exists feedback_points_org_location_idx
  on public.feedback_points(organization_id, location_id, active);

alter table public.feedback
  add column if not exists feedback_point_id text references public.feedback_points(id) on delete set null,
  add column if not exists analysis_prompt_version text,
  add column if not exists acknowledged_at timestamptz;

alter table public.extracted_issues
  add column if not exists theme_label text,
  add column if not exists theme_confidence double precision,
  add column if not exists theme_review_status text not null default 'pending',
  add column if not exists business_impact jsonb,
  add column if not exists analysis_prompt_version text,
  add column if not exists analysis_model_version text,
  add column if not exists analysis_identity text,
  add column if not exists human_corrected_fields jsonb not null default '[]'::jsonb;
create unique index if not exists extracted_issues_analysis_identity_uq
  on public.extracted_issues(analysis_identity)
  where analysis_identity is not null;
create index if not exists extracted_issues_org_theme_idx
  on public.extracted_issues(organization_id, theme_label, submitted_at);

alter table public.action_tickets
  add column if not exists owner_membership_id text references public.memberships(id) on delete set null,
  add column if not exists backup_owner_membership_id text references public.memberships(id) on delete set null,
  add column if not exists assignment_source text,
  add column if not exists sla_cycle_started_at timestamptz,
  add column if not exists resolution_evidence jsonb,
  add column if not exists estimated_customers_affected integer,
  add column if not exists affected_branch_count integer,
  add column if not exists business_hours_disrupted double precision,
  add column if not exists impact_source text,
  add column if not exists financial_exposure numeric,
  add column if not exists financial_exposure_source text,
  add column if not exists ticket_creation_key text;
create unique index if not exists action_tickets_creation_key_uq
  on public.action_tickets(ticket_creation_key)
  where ticket_creation_key is not null;

create table if not exists public.ai_review_events (
  id text primary key default gen_random_uuid()::text,
  organization_id text not null,
  feedback_id text not null references public.feedback(id) on delete cascade,
  issue_id text references public.extracted_issues(id) on delete set null,
  reviewer_email text not null,
  field_name text not null,
  previous_value jsonb,
  corrected_value jsonb,
  reason text,
  created_at timestamptz not null default now()
);
alter table public.ai_review_events enable row level security;
create index if not exists ai_review_events_org_feedback_idx
  on public.ai_review_events(organization_id, feedback_id, created_at desc);

alter table public.emerging_alerts
  add column if not exists scope_type text not null default 'branch',
  add column if not exists scope_key text,
  add column if not exists theme_label text,
  add column if not exists affected_location_ids jsonb not null default '[]'::jsonb,
  add column if not exists change_details jsonb not null default '{}'::jsonb,
  add column if not exists idempotency_key text;
create unique index if not exists emerging_alerts_idempotency_uq
  on public.emerging_alerts(idempotency_key)
  where idempotency_key is not null;
create index if not exists emerging_alerts_org_scope_idx
  on public.emerging_alerts(organization_id, scope_type, scope_key, detected_at desc);

create table if not exists public.location_daily_metrics (
  id text primary key default gen_random_uuid()::text,
  organization_id text not null,
  location_id text not null references public.locations(id) on delete cascade,
  metric_date date not null,
  transaction_count bigint not null check (transaction_count >= 0),
  source text not null default 'manual',
  created_by_email text,
  created_at timestamptz not null default now(),
  unique (organization_id, location_id, metric_date)
);
alter table public.location_daily_metrics enable row level security;
create index if not exists location_daily_metrics_org_date_idx
  on public.location_daily_metrics(organization_id, metric_date desc, location_id);

create table if not exists public.operational_events (
  id text primary key default gen_random_uuid()::text,
  organization_id text not null,
  location_id text not null references public.locations(id) on delete cascade,
  title text not null,
  details text,
  event_at timestamptz not null,
  created_by_email text,
  created_at timestamptz not null default now()
);
alter table public.operational_events enable row level security;
create index if not exists operational_events_org_location_time_idx
  on public.operational_events(organization_id, location_id, event_at desc);

create table if not exists public.public_feedback_rate_limits (
  bucket_key text primary key,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0),
  updated_at timestamptz not null default now()
);
alter table public.public_feedback_rate_limits enable row level security;

create table if not exists public.escalation_sweep_locks (
  organization_id text primary key,
  lock_token text not null,
  lease_expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);
alter table public.escalation_sweep_locks enable row level security;

create or replace function public.claim_escalation_sweep(
  p_organization_id text,
  p_lock_token text,
  p_lease_seconds integer default 900
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_claimed boolean;
begin
  insert into public.escalation_sweep_locks as current_lock(organization_id, lock_token, lease_expires_at, updated_at)
  values (p_organization_id, p_lock_token, now() + make_interval(secs => p_lease_seconds), now())
  on conflict (organization_id) do update
  set
    lock_token = excluded.lock_token,
    lease_expires_at = excluded.lease_expires_at,
    updated_at = now()
  where current_lock.lease_expires_at <= now()
  returning true into v_claimed;
  return coalesce(v_claimed, false);
end;
$$;

create or replace function public.release_escalation_sweep(
  p_organization_id text,
  p_lock_token text
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_released boolean;
begin
  delete from public.escalation_sweep_locks
  where organization_id = p_organization_id and lock_token = p_lock_token
  returning true into v_released;
  return coalesce(v_released, false);
end;
$$;

create or replace function public.consume_public_feedback_rate_limit(
  p_bucket_key text,
  p_max_requests integer default 5,
  p_window_seconds integer default 600
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  insert into public.public_feedback_rate_limits as current_limit(bucket_key, window_started_at, request_count, updated_at)
  values (p_bucket_key, now(), 1, now())
  on conflict (bucket_key) do update
  set
    window_started_at = case
      when current_limit.window_started_at <= now() - make_interval(secs => p_window_seconds)
      then now()
      else current_limit.window_started_at
    end,
    request_count = case
      when current_limit.window_started_at <= now() - make_interval(secs => p_window_seconds)
      then 1
      else current_limit.request_count + 1
    end,
    updated_at = now()
  returning request_count into v_count;
  return v_count <= p_max_requests;
end;
$$;
revoke all on function public.consume_public_feedback_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_public_feedback_rate_limit(text, integer, integer) to service_role;
revoke all on function public.claim_escalation_sweep(text, text, integer) from public, anon, authenticated;
grant execute on function public.claim_escalation_sweep(text, text, integer) to service_role;
revoke all on function public.release_escalation_sweep(text, text) from public, anon, authenticated;
grant execute on function public.release_escalation_sweep(text, text) to service_role;
