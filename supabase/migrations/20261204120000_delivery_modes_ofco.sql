-- Modes de remise après la réponse de la Police cantonale du commerce (Vaud) du 3 décembre 2026.
-- NON APPLIQUÉ. Ne pas lancer sans l'accord de Mohamed. Additif : aucune ligne n'est modifiée ni supprimée.
--
-- Retrait : aucune licence LADB. Livraison par le vendeur : annonce OFCO de livreur (art. 20 ODAlOUs),
-- aussi pour une cuisine maison. Livraison par un traiteur titulaire d'une licence LADB : sous sa licence.
-- La plateforme ne livre pas.

alter table public.kitchens
  add column if not exists delivers_by_seller boolean not null default false,
  add column if not exists delivery_ofco_status text not null default 'none'
    check (delivery_ofco_status in ('none', 'declared', 'verified')),
  add column if not exists delivery_ofco_declared_at date,
  add column if not exists delivery_ofco_ref text,
  add column if not exists no_onsite_service_attested boolean not null default false,
  add column if not exists ladb_licence_status text not null default 'none'
    check (ladb_licence_status in ('none', 'declared', 'verified')),
  add column if not exists ladb_licence_ref text,
  add column if not exists premises_kind text not null default 'private'
    check (premises_kind in ('private', 'professional')),
  add column if not exists activity_started_on date,
  add column if not exists premises_announced_on date;

alter table public.orders
  add column if not exists delivery_basis text
    check (delivery_basis is null or delivery_basis in ('seller_ofco_announcement', 'caterer_licence'));

-- « verified » : réservé à un admin qui a vu la pièce. Le vendeur ne peut poser que « declared ».
-- La livraison par le vendeur ne s'active que si le cadre légal est rempli.
create or replace function public.protect_kitchen_delivery()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  admin boolean := exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role = 'admin'
  );
begin
  if not admin then
    if tg_op = 'INSERT' then
      if new.delivery_ofco_status = 'verified' then new.delivery_ofco_status := 'declared'; end if;
      if new.ladb_licence_status = 'verified' then new.ladb_licence_status := 'declared'; end if;
    else
      if new.delivery_ofco_status = 'verified' and old.delivery_ofco_status is distinct from 'verified' then
        new.delivery_ofco_status := old.delivery_ofco_status;
      end if;
      if new.ladb_licence_status = 'verified' and old.ladb_licence_status is distinct from 'verified' then
        new.ladb_licence_status := old.ladb_licence_status;
      end if;
    end if;
  end if;

  if new.delivers_by_seller then
    if not (
      (new.kind = 'caterer' and new.ladb_licence_status in ('declared', 'verified'))
      or (
        new.delivery_ofco_status in ('declared', 'verified')
        and new.delivery_ofco_declared_at is not null
        and new.no_onsite_service_attested
      )
    ) then
      raise exception 'delivery_requires_ofco_announcement';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.protect_kitchen_delivery() from public, anon, authenticated;

drop trigger if exists kitchens_protect_delivery on public.kitchens;
create trigger kitchens_protect_delivery
  before insert or update on public.kitchens
  for each row execute function public.protect_kitchen_delivery();

-- Admin : seule voie pour poser « verified » (pièce vue). Le journal d'audit reste à brancher.
create or replace function public.set_kitchen_delivery_verified(target_kitchen uuid, ofco_delivery boolean, ladb_licence boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.is_admin()) then
    raise exception 'admin only';
  end if;
  update public.kitchens
  set delivery_ofco_status = case when ofco_delivery and delivery_ofco_status in ('declared', 'verified') then 'verified' else delivery_ofco_status end,
      ladb_licence_status = case when ladb_licence and ladb_licence_status in ('declared', 'verified') then 'verified' else ladb_licence_status end
  where id = target_kitchen;
end;
$$;

revoke all on function public.set_kitchen_delivery_verified(uuid, boolean, boolean) from public, anon;
grant execute on function public.set_kitchen_delivery_verified(uuid, boolean, boolean) to authenticated;
