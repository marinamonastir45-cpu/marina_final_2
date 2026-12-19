-- =============================================================================
-- Contenu Port: the port admin (role capitainerie) edits, from /admin/port-contenu,
-- the port texts of the homepage and of /port-de-plaisance, and the capitainerie
-- phones / email.
--
-- * New table public.port_content keeps ONLY the texts he changed (key, fr, en).
--   While the table is empty the site shows its original texts, exactly as today.
-- * New function public.update_capitainerie_contacts(email, phones) changes only
--   hotel_settings.capitainerie_email and hotel_settings.capitainerie_phones.
-- * Nothing that already exists is modified: no existing table, policy or function.
--
-- Run once, whole file, in the Supabase SQL editor.
-- Undo: supabase/rollback/20261219120000_port_content_rollback.sql
-- =============================================================================

begin;

-- 1. Safety checks: stop before changing anything if the database is not as expected.
do $$
begin
  if to_regprocedure('public.is_port_tariff_manager()') is null then
    raise exception 'Stopped, nothing changed: function public.is_port_tariff_manager() is missing.';
  end if;

  if position('capitainerie' in pg_get_functiondef('public.is_port_tariff_manager()'::regprocedure)) = 0 then
    raise exception 'Stopped, nothing changed: public.is_port_tariff_manager() does not include the capitainerie role.';
  end if;

  if to_regprocedure('auth.uid()') is null then
    raise exception 'Stopped, nothing changed: function auth.uid() is missing.';
  end if;

  if to_regclass('public.port_content') is not null then
    raise exception 'Stopped, nothing changed: table public.port_content already exists.';
  end if;

  if to_regprocedure('public.port_content_touch()') is not null then
    raise exception 'Stopped, nothing changed: function public.port_content_touch() already exists.';
  end if;

  if to_regprocedure('public.update_capitainerie_contacts(text, text[])') is not null then
    raise exception 'Stopped, nothing changed: function public.update_capitainerie_contacts() already exists.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'hotel_settings'
      and column_name = 'capitainerie_email'
      and data_type = 'text'
  ) then
    raise exception 'Stopped, nothing changed: column hotel_settings.capitainerie_email (text) is missing.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'hotel_settings'
      and column_name = 'capitainerie_phones'
      and udt_name = '_text'
  ) then
    raise exception 'Stopped, nothing changed: column hotel_settings.capitainerie_phones (text[]) is missing.';
  end if;

  if not exists (select 1 from public.hotel_settings) then
    raise exception 'Stopped, nothing changed: table public.hotel_settings has no row.';
  end if;
end;
$$;

-- 2. Texts changed by the port admin. A missing key = the original text is shown.
create table public.port_content (
  key text primary key check (key ~ '^[a-z0-9]+(\.[a-z0-9]+)+$'),
  fr text not null check (length(btrim(fr)) > 0 and length(fr) <= 2000),
  en text not null check (length(btrim(en)) > 0 and length(en) <= 2000),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

comment on table public.port_content is
  'Port texts changed from /admin/port-contenu. Only changed texts are stored; a missing key shows the original text.';

create function public.port_content_touch()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

create trigger port_content_touch
before insert or update on public.port_content
for each row execute function public.port_content_touch();

alter table public.port_content enable row level security;

create policy "port_content_public_read"
on public.port_content
for select
using (true);

create policy "port_content_manager"
on public.port_content
for all
using (public.is_port_tariff_manager())
with check (public.is_port_tariff_manager());

-- Exact rights, whatever the default privileges of the database give to new tables.
revoke all on public.port_content from anon, authenticated;
grant select on public.port_content to anon, authenticated;
grant insert, update, delete on public.port_content to authenticated;

-- 3. Capitainerie phones / email: only these two columns, only for the port admin or the admin.
create function public.update_capitainerie_contacts(p_email text, p_phones text[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_settings_id uuid;
  v_email text := btrim(coalesce(p_email, ''));
  v_phones text[];
begin
  if not coalesce(public.is_port_tariff_manager(), false) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or length(v_email) > 200 then
    raise exception 'Invalid email' using errcode = '22023';
  end if;

  select coalesce(array_agg(btrim(item.phone) order by item.position), '{}'::text[])
  into v_phones
  from unnest(coalesce(p_phones, '{}'::text[])) with ordinality as item(phone, position)
  where btrim(item.phone) <> '';

  if cardinality(v_phones) not between 1 and 4 then
    raise exception 'Give between 1 and 4 phone numbers' using errcode = '22023';
  end if;

  if exists (select 1 from unnest(v_phones) as phone where length(phone) > 40) then
    raise exception 'Phone number too long' using errcode = '22023';
  end if;

  -- Same row the website reads: the first hotel_settings row by created_at.
  select id
  into v_settings_id
  from public.hotel_settings
  order by created_at
  limit 1;

  if v_settings_id is null then
    raise exception 'No hotel_settings row' using errcode = 'P0002';
  end if;

  update public.hotel_settings
  set capitainerie_email = v_email,
      capitainerie_phones = v_phones
  where id = v_settings_id;
end;
$$;

revoke all on function public.update_capitainerie_contacts(text, text[]) from public;
revoke all on function public.update_capitainerie_contacts(text, text[]) from anon;
grant execute on function public.update_capitainerie_contacts(text, text[]) to authenticated;

commit;

-- Let the Supabase API see the new table and function right away.
notify pgrst, 'reload schema';
