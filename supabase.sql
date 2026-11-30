-- One row per household list. Nobody can touch the table directly;
-- the app only goes through these functions, and needs the list's secret code.
create table if not exists public.lists (
  code text primary key check (code ~ '^[a-z0-9]{12,40}$'),
  data jsonb not null default '{}'::jsonb,
  version integer not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.lists enable row level security;
revoke all on public.lists from anon, authenticated;

create or replace function public.get_list(p_code text)
returns table(data jsonb, version integer)
language sql security definer set search_path = public as $$
  select l.data, l.version from public.lists l where l.code = p_code;
$$;

-- Saves only if nobody else saved in between (p_version must match). Returns the new version, or null.
create or replace function public.save_list(p_code text, p_data jsonb, p_version integer)
returns integer
language plpgsql security definer set search_path = public as $$
declare v integer;
begin
  if p_code !~ '^[a-z0-9]{12,40}$' then raise exception 'bad code'; end if;
  if octet_length(p_data::text) > 300000 then raise exception 'list too big'; end if;
  if p_version = 0 then
    insert into public.lists(code, data, version) values (p_code, p_data, 1)
    on conflict (code) do nothing returning version into v;
    return v;
  end if;
  update public.lists set data = p_data, version = version + 1, updated_at = now()
   where code = p_code and version = p_version returning version into v;
  return v;
end $$;

create or replace function public.household_exists(p_code text)
returns boolean
language sql security definer set search_path = public as $$
  select exists(select 1 from public.lists where code = p_code);
$$;

revoke all on function public.get_list(text), public.save_list(text, jsonb, integer), public.household_exists(text) from public;
grant execute on function public.get_list(text), public.save_list(text, jsonb, integer), public.household_exists(text) to anon, authenticated;
