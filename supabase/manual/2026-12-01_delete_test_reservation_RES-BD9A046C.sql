-- =============================================================================
-- Suppression de la réservation TEST RES-BD9A046C
-- Appartement S+2, du 01/01/2027 au 08/01/2027 (7 nuits), 1 170 DT, demande "test".
--
-- Tout ou rien : si une seule vérification échoue, le script s'arrête avec
-- « Arrêt : ... Rien n'a été modifié. » et la base reste exactement comme avant.
-- Une copie de tout ce qui est supprimé est gardée dans le schéma « backup »
-- (invisible pour le site) ; le fichier *_rollback.sql la remet en place.
-- Aucune autre réservation, aucun client (guest) et aucun paiement n'est touché.
-- =============================================================================

begin;

-- 1) Vérifications de sécurité ------------------------------------------------
do $$
declare
  v_count integer;
  v_res public.reservations%rowtype;
  v_n integer;
  r record;
begin
  select count(*) into v_count from public.reservations where reservation_number = 'RES-BD9A046C';
  if v_count = 0 then
    raise exception 'Arrêt : la réservation RES-BD9A046C est introuvable (déjà supprimée ?). Rien n''a été modifié.';
  end if;
  if v_count > 1 then
    raise exception 'Arrêt : plusieurs réservations portent le numéro RES-BD9A046C. Rien n''a été modifié.';
  end if;

  select * into v_res from public.reservations where reservation_number = 'RES-BD9A046C';
  if v_res.id <> 'bd9a046c-ff7e-45ec-92a7-585a737a0b83'::uuid
     or v_res.room_type_id <> 'de47c5a0-5915-4e45-a355-bcda4a85bb5d'::uuid
     or v_res.check_in <> date '2027-01-01'
     or v_res.check_out <> date '2027-01-08'
     or v_res.total <> 1170
     or coalesce(trim(v_res.special_requests), '') <> 'test' then
    raise exception 'Arrêt : cette réservation ne correspond pas à la réservation test attendue. Rien n''a été modifié.';
  end if;

  select count(*) into v_n from public.payments where reservation_id = v_res.id;
  if v_n > 0 then
    raise exception 'Arrêt : un paiement est enregistré pour cette réservation. Rien n''a été modifié.';
  end if;

  select count(*) into v_n from public.invoices where reservation_id = v_res.id and status = 'paid';
  if v_n > 0 then
    raise exception 'Arrêt : une facture payée existe pour cette réservation. Rien n''a été modifié.';
  end if;

  -- Toute autre table liée aux réservations (ajoutée à la main) doit être vide pour celle-ci.
  for r in
    select n.nspname as schema_name, cl.relname as table_name, a.attname as column_name
    from pg_constraint c
    join pg_class cl on cl.oid = c.conrelid
    join pg_namespace n on n.oid = cl.relnamespace
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f'
      and c.confrelid = 'public.reservations'::regclass
      and not (n.nspname = 'public'
               and cl.relname in ('payments', 'invoices', 'reservation_conversations', 'conversations'))
  loop
    execute format('select count(*) from %I.%I where %I = $1', r.schema_name, r.table_name, r.column_name)
      into v_n using v_res.id;
    if v_n > 0 then
      raise exception 'Arrêt : la table %.% contient des données liées à cette réservation. Rien n''a été modifié.',
        r.schema_name, r.table_name;
    end if;
  end loop;
end $$;

-- 2) Copie de sauvegarde (pour pouvoir annuler) -----------------------------
create schema if not exists backup;

create table backup.res_bd9a046c_reservations as
  select * from public.reservations
  where id = 'bd9a046c-ff7e-45ec-92a7-585a737a0b83';

create table backup.res_bd9a046c_invoices as
  select * from public.invoices
  where reservation_id = 'bd9a046c-ff7e-45ec-92a7-585a737a0b83';

create table backup.res_bd9a046c_invoice_items as
  select ii.* from public.invoice_items ii
  join public.invoices i on i.id = ii.invoice_id
  where i.reservation_id = 'bd9a046c-ff7e-45ec-92a7-585a737a0b83';

create table backup.res_bd9a046c_reservation_conversations as
  select * from public.reservation_conversations
  where reservation_id = 'bd9a046c-ff7e-45ec-92a7-585a737a0b83';

create table backup.res_bd9a046c_reservation_messages as
  select rm.* from public.reservation_messages rm
  join public.reservation_conversations rc on rc.id = rm.conversation_id
  where rc.reservation_id = 'bd9a046c-ff7e-45ec-92a7-585a737a0b83';

create table backup.res_bd9a046c_conversation_links as
  select id, reservation_id from public.conversations
  where reservation_id = 'bd9a046c-ff7e-45ec-92a7-585a737a0b83';

-- 3) Suppression --------------------------------------------------------------
-- Sa facture (et ses lignes) et sa messagerie de réservation partent avec elle ;
-- une conversation client liée reste, simplement détachée de la réservation.
delete from public.reservations
where id = 'bd9a046c-ff7e-45ec-92a7-585a737a0b83'
  and reservation_number = 'RES-BD9A046C';

-- 4) Contrôle final -----------------------------------------------------------
do $$
begin
  if exists (select 1 from public.reservations where reservation_number = 'RES-BD9A046C') then
    raise exception 'Arrêt : la réservation est toujours présente. Rien n''a été modifié.';
  end if;
  if (select count(*) from backup.res_bd9a046c_reservations) <> 1 then
    raise exception 'Arrêt : la copie de sauvegarde est incomplète. Rien n''a été modifié.';
  end if;
end $$;

commit;

select 'OK : réservation test RES-BD9A046C supprimée (copie dans le schéma backup)' as resultat,
       (select count(*) from public.reservations) as reservations_restantes;
