-- Journal append-only. NON APPLIQUÉ. Ne pas lancer sans l’accord de Mohamed.
-- Ne modifie pas public.order_payments : les paiements Stripe restent la table déjà en place.
-- Bissabi Drinks - BA n’est pas assujettie à la TVA (décision du 2026-11-28).
-- Les colonnes vat_* restent nulles et prêtes. CRM Pro est l’outil comptable.
-- Pas d’accès fiduciaire. Les relevés mensuels vendeur se calculent plus tard depuis ce journal.
-- CO art. 958f : dix ans. La suppression de compte anonymise, elle n’efface pas les écritures.

create table if not exists public.accounting_ledger (
  id uuid primary key default gen_random_uuid(),
  entry_key text not null unique,
  entity_code text not null default 'bissabi_drinks_ba',
  source_channel text not null default 'hmf',
  order_id text not null,
  entry_kind text not null check (entry_kind in (
    'order_capture',
    'platform_commission',
    'stripe_fee',
    'cook_payout',
    'refund',
    'delivery_fee'
  )),
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null default 'CHF',
  vat_cents integer,
  vat_rate_bps integer,
  buyer_id text,
  seller_id text,
  courier_id text,
  party_name text,
  party_email text,
  party_phone text,
  stripe_payment_intent_id text,
  stripe_transfer_id text,
  stripe_balance_transaction_id text,
  refund_id text,
  posted_at timestamptz not null default now(),
  anonymized_at timestamptz
);

comment on table public.accounting_ledger is
  'Journal append-only, entité bissabi_drinks_ba, canal hmf. TVA non applicable pour l’instant. Les relevés mensuels vendeur s’appuieront sur ces lignes.';

comment on column public.accounting_ledger.vat_cents is
  'Nullable. Bissabi Drinks - BA n’est pas assujettie à la TVA (2026-11-28).';

create index if not exists accounting_ledger_order_idx on public.accounting_ledger (order_id);
create index if not exists accounting_ledger_buyer_idx on public.accounting_ledger (buyer_id);
create index if not exists accounting_ledger_seller_idx on public.accounting_ledger (seller_id);

alter table public.accounting_ledger enable row level security;
revoke all on public.accounting_ledger from public, anon, authenticated;

create or replace function public.accounting_ledger_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'accounting_ledger is append-only';
  end if;
  if new.entry_key is distinct from old.entry_key
    or new.entity_code is distinct from old.entity_code
    or new.source_channel is distinct from old.source_channel
    or new.order_id is distinct from old.order_id
    or new.entry_kind is distinct from old.entry_kind
    or new.amount_cents is distinct from old.amount_cents
    or new.currency is distinct from old.currency
    or new.vat_cents is distinct from old.vat_cents
    or new.vat_rate_bps is distinct from old.vat_rate_bps
    or new.buyer_id is distinct from old.buyer_id
    or new.seller_id is distinct from old.seller_id
    or new.courier_id is distinct from old.courier_id
    or new.stripe_payment_intent_id is distinct from old.stripe_payment_intent_id
    or new.refund_id is distinct from old.refund_id
    or (old.stripe_transfer_id is not null and new.stripe_transfer_id is distinct from old.stripe_transfer_id)
    or (old.stripe_balance_transaction_id is not null and new.stripe_balance_transaction_id is distinct from old.stripe_balance_transaction_id)
  then
    raise exception 'accounting_ledger amounts and keys are immutable';
  end if;
  if (new.party_name is not null and new.party_name is distinct from old.party_name)
    or (new.party_email is not null and new.party_email is distinct from old.party_email)
    or (new.party_phone is not null and new.party_phone is distinct from old.party_phone)
  then
    raise exception 'accounting_ledger personal fields can only be cleared';
  end if;
  return new;
end;
$$;

revoke all on function public.accounting_ledger_guard() from public, anon, authenticated;

drop trigger if exists accounting_ledger_no_update on public.accounting_ledger;
create trigger accounting_ledger_no_update
  before update on public.accounting_ledger
  for each row execute function public.accounting_ledger_guard();

drop trigger if exists accounting_ledger_no_delete on public.accounting_ledger;
create trigger accounting_ledger_no_delete
  before delete on public.accounting_ledger
  for each row execute function public.accounting_ledger_guard();

-- Le compte Auth peut disparaître. La commande et le cuisinier restent pour le journal.
alter table public.cooks drop constraint if exists cooks_user_id_fkey;
alter table public.cooks alter column user_id drop not null;
alter table public.cooks
  add constraint cooks_user_id_fkey
  foreign key (user_id) references auth.users (id) on delete set null;

alter table public.orders drop constraint if exists orders_buyer_id_fkey;
alter table public.orders alter column buyer_id drop not null;
alter table public.orders
  add constraint orders_buyer_id_fkey
  foreign key (buyer_id) references auth.users (id) on delete set null;

alter table public.courier_jobs drop constraint if exists courier_jobs_courier_user_id_fkey;
alter table public.courier_jobs
  add constraint courier_jobs_courier_user_id_fkey
  foreign key (courier_user_id) references auth.users (id) on delete set null;

create or replace function public.anonymize_account_for_retention(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if target is null then
    return;
  end if;

  update public.profiles
  set display_name = null,
      canton = null
  where id = target;

  update public.cooks
  set display_name = 'Anonymisé',
      commune = null,
      npa = null,
      lat = null,
      lng = null
  where user_id = target;

  update public.cook_private
  set exact_address = null
  where cook_id in (select id from public.cooks where user_id = target);

  update public.couriers_directory
  set display_name = 'Anonymisé'
  where user_id = target;

  update public.order_addresses
  set address = 'anonymized'
  where order_id in (
    select o.id
    from public.orders o
    left join public.cooks c on c.id = o.cook_id
    left join public.courier_jobs j on j.order_id = o.id
    where o.buyer_id = target
       or c.user_id = target
       or j.courier_user_id = target
  );

  update public.accounting_ledger
  set party_name = null,
      party_email = null,
      party_phone = null,
      anonymized_at = now()
  where buyer_id = target::text
     or seller_id = target::text
     or courier_id = target::text;

  delete from public.cook_documents
  where cook_id in (select id from public.cooks where user_id = target);
end;
$$;

revoke all on function public.anonymize_account_for_retention(uuid) from public, anon, authenticated;
grant execute on function public.anonymize_account_for_retention(uuid) to service_role;

create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid;
begin
  uid := (select auth.uid());
  if uid is null then
    raise exception 'auth required';
  end if;
  perform public.anonymize_account_for_retention(uid);
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
