-- Additive escalation support for Voice of Store.
-- This migration preserves all existing rows and table structures.

alter table public.organizations
  add column if not exists escalation_config jsonb;

alter table public.locations
  add column if not exists region text,
  add column if not exists cluster text,
  add column if not exists manager_email text,
  add column if not exists area_manager_email text,
  add column if not exists regional_head_email text;

update public.locations l
set manager_email = o.contact_email
from public.organizations o
where l.organization_id = o.id
  and coalesce(trim(l.manager_email), '') = ''
  and coalesce(trim(o.contact_email), '') <> '';

alter table public.action_tickets
  add column if not exists escalation_level integer not null default 0,
  add column if not exists escalated_at timestamptz,
  add column if not exists escalated_to text,
  add column if not exists escalation_reason text,
  add column if not exists last_warning_at timestamptz,
  add column if not exists acknowledged_at timestamptz,
  add column if not exists acknowledged_by_email text,
  add column if not exists assigned_at timestamptz,
  add column if not exists assigned_by_email text,
  add column if not exists resolution_submitted_at timestamptz,
  add column if not exists verified_at timestamptz,
  add column if not exists verified_by_email text,
  add column if not exists closed_at timestamptz,
  add column if not exists reopened_at timestamptz,
  add column if not exists reopened_by_email text,
  add column if not exists root_cause_note text,
  add column if not exists on_hold_at timestamptz,
  add column if not exists on_hold_by_email text,
  add column if not exists on_hold_reason text,
  add column if not exists paused_sla_hours double precision not null default 0,
  add column if not exists resolution_deadline_hours double precision,
  add column if not exists escalation_after_hours double precision,
  add column if not exists repeat_complaint_refs jsonb;

alter table public.notifications
  add column if not exists channel text not null default 'in_app',
  add column if not exists delivery_status text not null default 'pending',
  add column if not exists attempt_count integer not null default 0,
  add column if not exists sent_at timestamptz,
  add column if not exists failure_reason text,
  add column if not exists idempotency_key text;

create table if not exists public.ticket_escalation_events (
  id text primary key default gen_random_uuid()::text,
  organization_id text not null,
  ticket_id text not null,
  from_level integer not null default 0,
  to_level integer not null check (to_level between 1 and 3),
  trigger_type text not null,
  reason text,
  triggered_at timestamptz not null default now(),
  triggered_by text not null default 'system',
  idempotency_key text not null,
  metadata jsonb
);

alter table public.ticket_escalation_events enable row level security;

create unique index if not exists ticket_escalation_events_idempotency_uq
  on public.ticket_escalation_events(idempotency_key);
create index if not exists ticket_escalation_events_org_ticket_idx
  on public.ticket_escalation_events(organization_id, ticket_id, triggered_at desc);

create index if not exists action_tickets_escalation_sweep_idx
  on public.action_tickets(organization_id, status, escalation_level, due_date);
create index if not exists action_tickets_repeat_complaint_idx
  on public.action_tickets(organization_id, location_id, category, created_at);
create index if not exists locations_org_hierarchy_idx
  on public.locations(organization_id, region, cluster);
create unique index if not exists notifications_idempotency_uq
  on public.notifications(idempotency_key)
  where idempotency_key is not null;
