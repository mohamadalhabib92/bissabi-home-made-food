-- Rollback de 20261219120000_week1_security_hardening.sql
-- NON APPLIQUÉ. Ne pas lancer sans l’accord de Mohamed.
-- Ne supprime aucune commande, aucune ligne courier_jobs, aucune donnée utilisateur.
-- Ne pas exécuter SET NOT NULL sur buyer_id s’il existe déjà des NULL (compte déjà anonymisé).
--
-- Contrôles AVANT rollback (lecture seule) :
--   select count(*) as orders_before from public.orders;
--   select count(*) as orders_buyer_null_before from public.orders where buyer_id is null;
--   select count(*) as order_items_before from public.order_items;
--   select count(*) as courier_jobs_before from public.courier_jobs;

drop policy if exists courier_jobs_select_open on public.courier_jobs;
drop policy if exists courier_jobs_select_assigned on public.courier_jobs;

grant select on public.courier_jobs to authenticated;

create or replace view public.courier_jobs_open
with (security_invoker = false) as
select j.id, j.order_id, j.state
from public.courier_jobs j
where j.courier_user_id is null
  and (
    exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'courier'
    )
    or exists (
      select 1 from public.account_profiles p
      where p.user_id = (select auth.uid()) and p.role = 'courier'
    )
  );

revoke all on public.courier_jobs_open from public, anon;
grant select on public.courier_jobs_open to authenticated;

create or replace view public.courier_jobs_assigned
with (security_invoker = false) as
select j.id, j.order_id, j.courier_user_id, j.state, j.pickup_code
from public.courier_jobs j
where j.courier_user_id = (select auth.uid());

revoke all on public.courier_jobs_assigned from public, anon;
grant select on public.courier_jobs_assigned to authenticated;

alter table public.orders drop constraint if exists orders_buyer_id_fkey;

alter table public.orders
  add constraint orders_buyer_id_fkey
  foreign key (buyer_id) references auth.users (id);

-- Colonnes ajoutées par la migration avant : on les laisse en place pour ne perdre aucun motif d’échec.
-- Pour les retirer plus tard, seulement après export :
--   alter table public.orders drop column if exists failure_reason;
--   alter table public.orders drop column if exists failed_at;
-- buyer_id reste nullable : rétablir NOT NULL casserait les commandes déjà anonymisées.

-- Contrôles APRÈS rollback (lecture seule). Les comptes de lignes doivent être inchangés.
--   select count(*) as orders_after from public.orders;
--   select count(*) as orders_buyer_null_after from public.orders where buyer_id is null;
--   select count(*) as order_items_after from public.order_items;
--   select count(*) as courier_jobs_after from public.courier_jobs;
--   select c.relname, c.reloptions
--     from pg_class c
--     join pg_namespace n on n.oid = c.relnamespace
--    where n.nspname = 'public' and c.relname in ('courier_jobs_open', 'courier_jobs_assigned');
