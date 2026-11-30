create table if not exists public.login_attempts (
  id uuid primary key default gen_random_uuid(),
  ip_hash text not null,
  identifier_hash text not null,
  succeeded boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists login_attempts_ip_identifier_created_idx
  on public.login_attempts(ip_hash,identifier_hash,created_at desc);
alter table public.login_attempts enable row level security;
revoke all on public.login_attempts from anon,authenticated;
grant select,insert,update,delete on public.login_attempts to service_role;
