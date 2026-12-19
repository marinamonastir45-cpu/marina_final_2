-- Undo of supabase/migrations/20261219150000_port_booking_follow_up.sql
-- Removes the "Traité" / "Annulé" marks (the four follow-up columns) and the function.
-- The booking requests themselves (every other column of boat_stays) are not touched.
-- After this, /admin/port-reservations shows every request as "À traiter" again.

begin;

drop function if exists public.set_boat_stay_follow_up(uuid, text);

alter table public.boat_stays
  drop column if exists handled_at,
  drop column if exists handled_by,
  drop column if exists cancelled_at,
  drop column if exists cancelled_by;

commit;

notify pgrst, 'reload schema';
