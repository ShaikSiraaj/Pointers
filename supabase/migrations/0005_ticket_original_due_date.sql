alter table public.action_tickets
  add column if not exists original_due_date text;

update public.action_tickets
set original_due_date = due_date
where original_due_date is null
  and due_date is not null;
