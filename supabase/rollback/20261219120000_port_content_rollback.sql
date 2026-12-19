-- =============================================================================
-- Undo of supabase/migrations/20261219120000_port_content.sql
--
-- * Deletes the texts saved by the port admin: the site goes back to its
--   original texts.
-- * Phones / email already saved stay in hotel_settings. To put the original
--   ones back, uncomment the UPDATE below (or use the admin "Paramètres" page).
--
-- Run the whole file in the Supabase SQL editor.
-- =============================================================================

begin;

drop function if exists public.update_capitainerie_contacts(text, text[]);
drop table if exists public.port_content;
drop function if exists public.port_content_touch();

-- update public.hotel_settings
-- set capitainerie_email = 'capitainerie@marinamonastir.tn',
--     capitainerie_phones = array['(+216) 73 46 23 05', '(+216) 73 46 20 66']
-- where id = (select id from public.hotel_settings order by created_at limit 1);

commit;

notify pgrst, 'reload schema';
