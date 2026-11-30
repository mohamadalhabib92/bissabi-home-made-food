-- Projet bissabi-crm (ppeovmfuhtidavdnrwxu). NON APPLIQUÉ.
-- Partenaires unifiés, en plus du schéma bissabi_food déjà en place.
-- Un e-mail ou un téléphone déjà porté par un autre partenaire ouvre une proposition.
-- crm-sync ne fusionne pas tout seul. anon et authenticated n’ont aucun droit.

create schema if not exists bissabi_erp;

create table if not exists bissabi_erp.partners (
  id uuid primary key default gen_random_uuid(),
  external_id text not null unique,
  entity_code text not null default 'bissabi_drinks_ba',
  source_channel text not null default 'hmf',
  display_name text,
  email text,
  email_normalized text,
  phone text,
  phone_normalized text,
  roles text[] not null default '{}',
  vat_number text,
  vat_registered boolean,
  updated_at timestamptz not null default now()
);

create index if not exists partners_email_normalized_idx
  on bissabi_erp.partners (email_normalized)
  where email_normalized is not null;

create index if not exists partners_phone_normalized_idx
  on bissabi_erp.partners (phone_normalized)
  where phone_normalized is not null;

create table if not exists bissabi_erp.partner_merge_proposals (
  id uuid primary key default gen_random_uuid(),
  entity_code text not null,
  source_channel text not null,
  incoming_external_id text not null,
  existing_partner_id uuid not null references bissabi_erp.partners (id),
  match_on text not null check (match_on in ('email', 'phone')),
  normalized_value text not null,
  status text not null default 'open' check (status in ('open', 'accepted', 'rejected')),
  created_at timestamptz not null default now(),
  unique (incoming_external_id, existing_partner_id, match_on)
);

alter table bissabi_erp.partners enable row level security;
alter table bissabi_erp.partner_merge_proposals enable row level security;

revoke all on bissabi_erp.partners from anon, authenticated;
revoke all on bissabi_erp.partner_merge_proposals from anon, authenticated;

grant usage on schema bissabi_erp to service_role;
grant all privileges on all tables in schema bissabi_erp to service_role;
grant all privileges on all sequences in schema bissabi_erp to service_role;
alter default privileges in schema bissabi_erp grant all privileges on tables to service_role;
grant usage on schema bissabi_erp to authenticator;

alter table bissabi_food.contacts add column if not exists phone text;
alter table bissabi_food.contacts add column if not exists entity_code text;
alter table bissabi_food.contacts add column if not exists source_channel text;

alter table bissabi_food.contacts drop constraint if exists contacts_kind_check;
alter table bissabi_food.contacts
  add constraint contacts_kind_check check (kind in ('buyer', 'seller', 'courier'));

alter table bissabi_food.orders add column if not exists delivery_cents integer;
alter table bissabi_food.orders add column if not exists platform_fee_cents integer;
alter table bissabi_food.orders add column if not exists cook_payout_cents integer;
alter table bissabi_food.orders add column if not exists stripe_payment_intent_id text;
alter table bissabi_food.orders add column if not exists stripe_transfer_id text;
alter table bissabi_food.orders add column if not exists refund_id text;
alter table bissabi_food.orders add column if not exists entity_code text;
alter table bissabi_food.orders add column if not exists source_channel text;
alter table bissabi_food.orders add column if not exists vat_cents integer;
alter table bissabi_food.orders add column if not exists vat_rate_bps integer;

comment on column bissabi_food.orders.vat_cents is
  'Nullable. Bissabi Drinks - BA n’est pas assujettie à la TVA (2026-11-28).';

comment on column bissabi_erp.partners.vat_registered is
  'Nullable. Pas d’assujettissement pour l’instant. Ne pas le forcer à false.';

do $$
begin
  execute 'alter role authenticator set pgrst.db_schemas = ''public, graphql_public, bissabi_food, bissabi_erp''';
  perform pg_notify('pgrst', 'reload config');
exception when others then
  raise notice 'Exposer bissabi_food et bissabi_erp à la main : Data API → Exposed schemas.';
end $$;
