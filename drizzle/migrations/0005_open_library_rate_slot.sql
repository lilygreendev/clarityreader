-- One shared request slot for the in-app Open Library search.
--
-- Clarity's server function claims a slot before it asks Open Library anything.
-- The table is never readable or writable from the app: only the function below
-- can touch it, and only the server function is allowed to run that function.
create table if not exists public.service_rate_slots (
  service text not null primary key,
  last_claim_at timestamptz not null default '1970-01-01T00:00:00+00'
);

grant all on public.service_rate_slots to service_role;

alter table public.service_rate_slots enable row level security;

-- No policies on purpose: the app has no direct access to this table.

-- Claims the single Open Library slot. Returns true for at most one caller per
-- second, no matter how many devices or copies of the server function ask.
create or replace function public.claim_open_library_slot()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  claimed boolean;
begin
  insert into public.service_rate_slots (service, last_claim_at)
  values ('open-library-search', '1970-01-01T00:00:00+00')
  on conflict (service) do nothing;

  update public.service_rate_slots
     set last_claim_at = now()
   where service = 'open-library-search'
     and last_claim_at <= now() - interval '1 second'
  returning true into claimed;

  return coalesce(claimed, false);
end;
$$;

revoke execute on function public.claim_open_library_slot() from public, anon, authenticated;
grant execute on function public.claim_open_library_slot() to service_role;
