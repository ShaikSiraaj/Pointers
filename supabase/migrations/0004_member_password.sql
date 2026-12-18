alter table public.organizations
  add column if not exists default_member_password_encrypted text;
