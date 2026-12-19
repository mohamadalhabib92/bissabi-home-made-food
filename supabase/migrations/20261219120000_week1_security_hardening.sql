-- Semaine 1 : vues security_invoker, buyer_id anonymisable, motif d’échec de commande.
-- NON APPLIQUÉ. Ne pas lancer sur le projet hébergé sans l’accord de Mohamed.
-- Additif : aucune table, aucune colonne existante, aucune ligne n’est supprimée.
-- Rollback : supabase/rollbacks/20261219120000_week1_security_hardening_rollback.sql
--
-- Contrôles AVANT (à coller dans l’éditeur SQL, lecture seule) :
--   select count(*) as orders_before from public.orders;
--   select count(*) as orders_buyer_null_before from public.orders where buyer_id is null;
--   select count(*) as order_items_before from public.order_items;
--   select count(*) as courier_jobs_before from public.courier_jobs;
--   select conname, pg_get_constraintdef(oid) as def
--     from pg_constraint
--    where conrelid = 'public.orders'::regclass and contype = 'f';
--   select c.relname, c.reloptions
--     from pg_class c
--     join pg_namespace n on n.oid = c.relnamespace
--    where n.nspname = 'public' and c.relname in ('courier_jobs_open', 'courier_jobs_assigned');

-- Motif d’échec : create-order conserve la ligne au lieu de l’effacer.
alter table public.orders add column if not exists failure_reason text;
alter table public.orders add column if not exists failed_at timestamptz;

-- nLPD / RGPD : la suppression du compte Auth ne doit plus être bloquée par orders.buyer_id.
-- Les commandes restent. buyer_id passe à NULL. L’historique financier n’est pas effacé.
alter table public.orders alter column buyer_id drop not null;

do $$
declare
  fk_name text;
begin
  select c.conname into fk_name
  from pg_constraint c
  where c.conrelid = 'public.orders'::regclass
    and c.contype = 'f'
    and pg_get_constraintdef(c.oid) ilike '%buyer_id%';
  if fk_name is not null then
    execute format('alter table public.orders drop constraint %I', fk_name);
  end if;
end $$;

alter table public.orders
  add constraint orders_buyer_id_fkey
  foreign key (buyer_id) references auth.users (id) on delete set null;

-- Les vues SECURITY DEFINER contournaient la RLS. Elles passent en security_invoker.
-- Les livreurs lisent alors la table via des policies, sans le code de preuve.
drop policy if exists courier_jobs_select_open on public.courier_jobs;
create policy courier_jobs_select_open on public.courier_jobs
  for select to authenticated
  using (
    courier_user_id is null
    and public.is_courier()
  );

drop policy if exists courier_jobs_select_assigned on public.courier_jobs;
create policy courier_jobs_select_assigned on public.courier_jobs
  for select to authenticated
  using (courier_user_id = (select auth.uid()));

revoke select on public.courier_jobs from authenticated;
grant select (
  id,
  order_id,
  courier_user_id,
  state,
  pickup_code,
  proof_attempts,
  proof_locked,
  pickup_attempts,
  pickup_locked
) on public.courier_jobs to authenticated;
revoke select (proof_code) on public.courier_jobs from authenticated;

create or replace view public.courier_jobs_open
with (security_invoker = true) as
select j.id, j.order_id, j.state
from public.courier_jobs j
where j.courier_user_id is null
  and public.is_courier();

revoke all on public.courier_jobs_open from public, anon;
grant select on public.courier_jobs_open to authenticated;

create or replace view public.courier_jobs_assigned
with (security_invoker = true) as
select j.id, j.order_id, j.courier_user_id, j.state, j.pickup_code
from public.courier_jobs j
where j.courier_user_id = (select auth.uid());

revoke all on public.courier_jobs_assigned from public, anon;
grant select on public.courier_jobs_assigned to authenticated;

-- Contrôles APRÈS (lecture seule). Les comptes doivent être identiques à AVANT.
-- orders_buyer_null_after peut seulement augmenter si un compte a déjà été effacé plus tard.
--   select count(*) as orders_after from public.orders;
--   select count(*) as orders_buyer_null_after from public.orders where buyer_id is null;
--   select count(*) as order_items_after from public.order_items;
--   select count(*) as courier_jobs_after from public.courier_jobs;
--   select count(*) as orders_orphan_buyer
--     from public.orders o
--    where o.buyer_id is not null
--      and not exists (select 1 from auth.users u where u.id = o.buyer_id);
--   select conname, pg_get_constraintdef(oid) as def
--     from pg_constraint
--    where conrelid = 'public.orders'::regclass and conname = 'orders_buyer_id_fkey';
--   select c.relname, c.reloptions
--     from pg_class c
--     join pg_namespace n on n.oid = c.relnamespace
--    where n.nspname = 'public' and c.relname in ('courier_jobs_open', 'courier_jobs_assigned');
--   select grantee, privilege_type, column_name
--     from information_schema.column_privileges
--    where table_schema = 'public' and table_name = 'courier_jobs' and column_name = 'proof_code';
