-- =============================================================================
-- Réservations Port: follow-up of the port booking requests in /admin/port-reservations.
--
-- * "Traité": the harbour office has contacted the client (handled_at, handled_by).
-- * "Annulé": duplicate request, or the client gave up (cancelled_at, cancelled_by).
--   Both can be undone from the page.
-- * Four new empty columns on public.boat_stays. Existing rows and columns, the
--   booking form, create_port_reservation() and the booking email do not change.
-- * New function public.set_boat_stay_follow_up(id, action) changes only these four
--   columns, and only for the port admin (capitainerie) or the admin / owner.
--
-- Run once, whole file, in the Supabase SQL editor.
-- Undo: supabase/rollback/20261219150000_port_booking_follow_up_rollback.sql
-- =============================================================================

begin;

-- 1. Safety checks: stop before changing anything if the database is not as expected.
do $$
begin
  if to_regclass('public.boat_stays') is null then
    raise exception 'Stopped, nothing changed: table public.boat_stays is missing.';
  end if;

  if to_regprocedure('public.is_port_tariff_manager()') is null then
    raise exception 'Stopped, nothing changed: function public.is_port_tariff_manager() is missing.';
  end if;

  if position('capitainerie' in pg_get_functiondef('public.is_port_tariff_manager()'::regprocedure)) = 0 then
    raise exception 'Stopped, nothing changed: public.is_port_tariff_manager() does not include the capitainerie role.';
  end if;

  if to_regprocedure('auth.uid()') is null then
    raise exception 'Stopped, nothing changed: function auth.uid() is missing.';
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'boat_stays'
      and column_name in ('handled_at', 'handled_by', 'cancelled_at', 'cancelled_by')
  ) then
    raise exception 'Stopped, nothing changed: boat_stays already has a follow-up column (handled_at, handled_by, cancelled_at or cancelled_by).';
  end if;

  if to_regprocedure('public.set_boat_stay_follow_up(uuid, text)') is not null then
    raise exception 'Stopped, nothing changed: function public.set_boat_stay_follow_up() already exists.';
  end if;
end;
$$;

-- 2. Four empty columns (empty = not done). Adding them changes no existing value.
alter table public.boat_stays
  add column handled_at timestamptz,
  add column handled_by uuid,
  add column cancelled_at timestamptz,
  add column cancelled_by uuid;

comment on column public.boat_stays.handled_at is
  'Set from /admin/port-reservations ("Traité"): the harbour office contacted the client.';
comment on column public.boat_stays.cancelled_at is
  'Set from /admin/port-reservations ("Annulé"): duplicate request, or the client gave up.';

-- 3. Mark or unmark one booking request. Changes only the four columns above.
create function public.set_boat_stay_follow_up(p_stay_id uuid, p_action text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_handled_at timestamptz;
  v_cancelled_at timestamptz;
begin
  if not coalesce(public.is_port_tariff_manager(), false) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  if p_action = 'handled' then
    update public.boat_stays
    set handled_at = now(), handled_by = auth.uid()
    where id = p_stay_id
    returning handled_at, cancelled_at into v_handled_at, v_cancelled_at;
  elsif p_action = 'to_handle' then
    update public.boat_stays
    set handled_at = null, handled_by = null
    where id = p_stay_id
    returning handled_at, cancelled_at into v_handled_at, v_cancelled_at;
  elsif p_action = 'cancelled' then
    update public.boat_stays
    set cancelled_at = now(), cancelled_by = auth.uid()
    where id = p_stay_id
    returning handled_at, cancelled_at into v_handled_at, v_cancelled_at;
  elsif p_action = 'restored' then
    update public.boat_stays
    set cancelled_at = null, cancelled_by = null
    where id = p_stay_id
    returning handled_at, cancelled_at into v_handled_at, v_cancelled_at;
  else
    raise exception 'Unknown action' using errcode = '22023';
  end if;

  if not found then
    raise exception 'Booking not found' using errcode = 'P0002';
  end if;

  return jsonb_build_object('handled_at', v_handled_at, 'cancelled_at', v_cancelled_at);
end;
$$;

revoke all on function public.set_boat_stay_follow_up(uuid, text) from public;
revoke all on function public.set_boat_stay_follow_up(uuid, text) from anon;
grant execute on function public.set_boat_stay_follow_up(uuid, text) to authenticated;

commit;

-- Let the Supabase API see the new columns and function right away.
notify pgrst, 'reload schema';
