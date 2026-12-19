alter table public.notifications
  add column if not exists channel text not null default 'in_app',
  add column if not exists delivery_status text,
  add column if not exists failure_reason text,
  add column if not exists attempt_count integer not null default 0,
  add column if not exists idempotency_key text,
  add column if not exists sent_at timestamptz;

create unique index if not exists notifications_idempotency_key_uidx
  on public.notifications(idempotency_key)
  where idempotency_key is not null;
