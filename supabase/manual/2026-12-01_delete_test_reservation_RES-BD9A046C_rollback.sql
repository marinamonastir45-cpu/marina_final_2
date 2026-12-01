-- =============================================================================
-- ANNULATION de la suppression de la réservation test RES-BD9A046C
-- Remet en place la réservation, sa facture, sa messagerie et le lien des
-- conversations depuis la copie du schéma « backup », puis efface la copie.
-- Tout ou rien : en cas de problème, rien n'est modifié.
-- =============================================================================

begin;

do $$
begin
  if to_regclass('backup.res_bd9a046c_reservations') is null then
    raise exception 'Arrêt : aucune copie de sauvegarde trouvée. Rien n''a été modifié.';
  end if;
  if exists (select 1 from public.reservations where reservation_number = 'RES-BD9A046C') then
    raise exception 'Arrêt : la réservation RES-BD9A046C existe déjà. Rien n''a été modifié.';
  end if;
end $$;

insert into public.reservations select * from backup.res_bd9a046c_reservations;
insert into public.invoices select * from backup.res_bd9a046c_invoices;
insert into public.invoice_items select * from backup.res_bd9a046c_invoice_items;
insert into public.reservation_conversations select * from backup.res_bd9a046c_reservation_conversations;
insert into public.reservation_messages select * from backup.res_bd9a046c_reservation_messages;

update public.conversations c
set reservation_id = b.reservation_id
from backup.res_bd9a046c_conversation_links b
where c.id = b.id and c.reservation_id is null;

do $$
begin
  if not exists (select 1 from public.reservations where reservation_number = 'RES-BD9A046C') then
    raise exception 'Arrêt : la réservation n''a pas pu être remise. Rien n''a été modifié.';
  end if;
end $$;

drop table backup.res_bd9a046c_conversation_links;
drop table backup.res_bd9a046c_reservation_messages;
drop table backup.res_bd9a046c_reservation_conversations;
drop table backup.res_bd9a046c_invoice_items;
drop table backup.res_bd9a046c_invoices;
drop table backup.res_bd9a046c_reservations;

commit;

select 'OK : réservation RES-BD9A046C remise en place' as resultat;
