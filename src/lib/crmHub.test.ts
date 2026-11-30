import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  anonymizeForRetention,
  collectRoles,
  cookPayoutCents,
  ledgerEntries,
  normalizeEmail,
  normalizePhone,
  orderFinancialValues,
  planPartnerSync,
  preserveCrmFields,
  readStripeFee,
  readStripeTransferId,
  ENTITY_CODE,
  SOURCE_CHANNEL,
} from '../../supabase/functions/_shared/hub.ts';

const buyer = 'bissabi-food:user:buyer_1';
const cook = 'bissabi-food:user:cook_1';

test('les partenaires et la commande se resynchronisent sur la même clé', () => {
  const incoming = { externalId: buyer, displayName: 'Awa', email: 'Awa@Bissabi.CH', phone: '079 123 45 67', roles: ['buyer'] };
  const first = planPartnerSync(incoming, []);
  const again = planPartnerSync({ ...incoming, displayName: 'Awa D.' }, []);
  assert.equal(first.upsert.external_id, again.upsert.external_id);
  assert.equal(first.upsert.entity_code, ENTITY_CODE);
  assert.equal(first.upsert.source_channel, SOURCE_CHANNEL);
  assert.equal(first.upsert.email, 'awa@bissabi.ch');
  assert.equal(first.upsert.phone, '+41791234567');
  assert.equal(first.proposals.length, 0);
  assert.deepEqual(again.proposals, first.proposals);

  const paid = orderFinancialValues({
    externalId: 'bissabi-food:order:ord_1',
    status: 'paid',
    subtotalCents: 2000,
    deliveryCents: 500,
    platformFeeCents: 200,
    totalCents: 2500,
    buyerExternalId: buyer,
    sellerExternalId: cook,
    stripePaymentIntentId: 'pi_1',
    stripeTransferId: 'tr_1',
    refundId: null,
  });
  const refunded = orderFinancialValues({ ...{
    externalId: 'bissabi-food:order:ord_1',
    status: 'refunded' as const,
    subtotalCents: 2000,
    deliveryCents: 500,
    platformFeeCents: 200,
    totalCents: 2500,
    buyerExternalId: buyer,
    sellerExternalId: cook,
    stripePaymentIntentId: 'pi_1',
    stripeTransferId: 'tr_1',
    refundId: 're_1',
  } });
  assert.equal(paid.external_id, refunded.external_id);
  assert.equal(paid.subtotal_cents, 2000);
  assert.equal(paid.delivery_cents, 500);
  assert.equal(paid.platform_fee_cents, 200);
  assert.equal(paid.commission_cents, 200);
  assert.equal(paid.cook_payout_cents, cookPayoutCents(2000, 200));
  assert.equal(paid.cook_payout_cents, 1800);
  assert.equal(paid.currency, 'CHF');
  assert.equal(paid.stripe_payment_intent_id, 'pi_1');
  assert.equal(paid.stripe_transfer_id, 'tr_1');
  assert.equal(refunded.refund_id, 're_1');
  assert.equal(paid.entity_code, 'bissabi_drinks_ba');
  assert.equal(paid.source_channel, 'hmf');
  assert.equal('vat_cents' in paid, false);
});

test('un champ CRM déjà rempli n’est pas écrasé par vide', () => {
  const kept = preserveCrmFields(
    { displayName: 'Awa', email: 'awa@bissabi.ch', phone: '+41791234567', roles: ['buyer'] },
    { externalId: buyer, displayName: null, email: null, phone: '   ', roles: ['cook'] },
  );
  assert.equal(kept.displayName, 'Awa');
  assert.equal(kept.email, 'awa@bissabi.ch');
  assert.equal(kept.phone, '+41791234567');
  assert.deepEqual(kept.roles, ['buyer', 'cook']);

  const planned = planPartnerSync(
    { externalId: buyer, displayName: null, email: null, phone: null, roles: ['buyer'] },
    [{ id: 'p1', externalId: buyer, displayName: 'Awa', emailNormalized: 'awa@bissabi.ch', phoneNormalized: '+41791234567', roles: ['buyer'] }],
  );
  assert.equal('display_name' in planned.upsert, false);
  assert.equal('email' in planned.upsert, false);
  assert.equal('email_normalized' in planned.upsert, false);
  assert.equal('phone' in planned.upsert, false);
  assert.equal(planned.proposals.length, 0);
});

test('un e-mail ou un téléphone déjà pris ouvre une proposition, sans fusion', () => {
  const planned = planPartnerSync(
    { externalId: 'bissabi-food:user:buyer_2', displayName: 'Bea', email: ' Awa@Bissabi.CH ', phone: '0041 79 123 45 67', roles: ['buyer'] },
    [{ id: '11111111-1111-4111-8111-111111111111', externalId: buyer, displayName: 'Awa', emailNormalized: 'awa@bissabi.ch', phoneNormalized: '+41791234567', roles: ['cook'] }],
  );
  const repeated = planPartnerSync(
    { externalId: 'bissabi-food:user:buyer_2', displayName: 'Bea', email: 'awa@bissabi.ch', phone: '+41791234567', roles: ['buyer'] },
    [{ id: '11111111-1111-4111-8111-111111111111', externalId: buyer, displayName: 'Awa', emailNormalized: 'awa@bissabi.ch', phoneNormalized: '+41791234567', roles: ['cook'] }],
  );
  assert.equal(planned.upsert.external_id, 'bissabi-food:user:buyer_2');
  assert.notEqual(planned.upsert.external_id, buyer);
  assert.equal(planned.proposals.length, 2);
  assert.deepEqual(planned.proposals.map((row) => row.match_on).sort(), ['email', 'phone']);
  assert.equal(planned.proposals[0].existing_partner_id, '11111111-1111-4111-8111-111111111111');
  assert.equal(planned.proposals[0].status, 'open');
  assert.equal(planned.proposals[0].entity_code, ENTITY_CODE);
  assert.equal(planned.proposals[0].source_channel, SOURCE_CHANNEL);
  assert.deepEqual(repeated.proposals, planned.proposals);
  assert.deepEqual(repeated.upsert, planned.upsert);
  assert.equal(normalizeEmail('  Awa@Bissabi.CH '), 'awa@bissabi.ch');
  assert.equal(normalizePhone('0791234567'), '+41791234567');
  assert.equal(normalizePhone('pas-un-numero'), null);
});

test('le journal ajoute les écritures sans les réécrire, frais Stripe seulement s’il est connu', () => {
  const input = {
    orderId: 'ord_1',
    subtotalCents: 2000,
    deliveryCents: 500,
    platformFeeCents: 200,
    totalCents: 2500,
    buyerId: 'buyer_1',
    sellerId: 'cook_1',
    stripePaymentIntentId: 'pi_1',
    stripeTransferId: 'tr_1',
    stripeFeeCents: 35,
    stripeBalanceTransactionId: 'txn_1',
    refundId: null,
    refundCents: null,
  };
  const first = ledgerEntries(input);
  const second = ledgerEntries(input);
  assert.deepEqual(second.map((row) => row.entryKey), first.map((row) => row.entryKey));
  assert.equal(new Set(first.map((row) => row.entryKey)).size, first.length);
  const byKind = Object.fromEntries(first.map((row) => [row.entryKind, row.amountCents]));
  assert.equal(byKind.order_capture, 2500);
  assert.equal(byKind.platform_commission, 200);
  assert.equal(byKind.stripe_fee, 35);
  assert.equal(byKind.cook_payout, 1800);
  assert.equal(byKind.delivery_fee, 500);
  assert.equal(byKind.refund, undefined);
  assert.equal(first.every((row) => row.vatCents === null && row.entityCode === 'bissabi_drinks_ba' && row.sourceChannel === 'hmf' && row.currency === 'CHF'), true);

  const withoutFee = ledgerEntries({ ...input, deliveryCents: 0, stripeFeeCents: null, stripeTransferId: null });
  assert.equal(withoutFee.some((row) => row.entryKind === 'stripe_fee'), false);
  assert.equal(withoutFee.some((row) => row.entryKind === 'delivery_fee'), false);
  const refunded = ledgerEntries({ ...input, refundId: 're_1', refundCents: 2500 });
  const refund = refunded.find((row) => row.entryKind === 'refund');
  assert.equal(refund?.amountCents, 2500);
  assert.equal(refund?.entryKey, 'hmf:bissabi_drinks_ba:ord_1:refund:re_1');
  assert.equal(ledgerEntries({ ...input, refundId: 're_1', refundCents: 2500 }).find((row) => row.entryKind === 'refund')?.entryKey, refund?.entryKey);

  assert.equal(readStripeFee({ balance_transaction: 'txn_only' }), null);
  assert.deepEqual(readStripeFee({ balance_transaction: { id: 'txn_1', fee: 35 } }), { feeCents: 35, balanceTransactionId: 'txn_1' });
  assert.equal(readStripeTransferId({ charges: { data: [{ transfer: 'tr_9', balance_transaction: { id: 'txn_9', fee: 40 } }] } }), 'tr_9');
  assert.equal(readStripeFee({ charges: { data: [{ transfer: 'tr_9', balance_transaction: { id: 'txn_9', fee: 40 } }] } })?.feeCents, 40);
});

test('l’anonymisation garde le journal et les paiements', () => {
  const books = {
    orders: [
      { id: 'ord_1', buyerId: 'user_1', sellerId: 'cook_1', courierId: null, address: 'Rue du Marché 1', buyerName: 'Awa', email: 'awa@bissabi.ch', phone: '+41791234567' },
      { id: 'ord_2', buyerId: 'other', sellerId: 'cook_9', courierId: null, address: 'Ailleurs 2', buyerName: 'Bea', email: 'bea@bissabi.ch', phone: '+41790000000' },
    ],
    ledger: [
      { entryKey: 'hmf:bissabi_drinks_ba:ord_1:order_capture', orderId: 'ord_1', entryKind: 'order_capture', amountCents: 2500, currency: 'CHF', buyerId: 'user_1', sellerId: 'cook_1', partyName: 'Awa', partyEmail: 'awa@bissabi.ch', partyPhone: '+41791234567' },
      { entryKey: 'hmf:bissabi_drinks_ba:ord_2:order_capture', orderId: 'ord_2', entryKind: 'order_capture', amountCents: 900, currency: 'CHF', buyerId: 'other', sellerId: 'cook_9', partyName: 'Bea', partyEmail: 'bea@bissabi.ch', partyPhone: '+41790000000' },
    ],
    payments: [{ orderId: 'ord_1', amountCents: 2500, status: 'paid' }],
  };
  const cleared = anonymizeForRetention('user_1', books);
  assert.equal(cleared.orders.length, books.orders.length);
  assert.equal(cleared.ledger.length, books.ledger.length);
  assert.deepEqual(cleared.payments, books.payments);
  assert.equal(cleared.orders[0].id, 'ord_1');
  assert.equal(cleared.orders[0].address, null);
  assert.equal(cleared.orders[0].buyerName, null);
  assert.equal(cleared.orders[0].email, null);
  assert.equal(cleared.orders[0].phone, null);
  assert.equal(cleared.orders[0].buyerId, 'user_1');
  assert.equal(cleared.ledger[0].entryKey, books.ledger[0].entryKey);
  assert.equal(cleared.ledger[0].amountCents, 2500);
  assert.equal(cleared.ledger[0].currency, 'CHF');
  assert.equal(cleared.ledger[0].partyName, null);
  assert.equal(cleared.ledger[0].partyEmail, null);
  assert.equal(cleared.ledger[0].partyPhone, null);
  assert.equal(cleared.orders[1].address, 'Ailleurs 2');
  assert.equal(cleared.ledger[1].partyEmail, 'bea@bissabi.ch');
  assert.deepEqual(collectRoles({ accountRole: 'courier', hasCourier: true }), ['courier']);
  assert.deepEqual(collectRoles({ accountRole: 'traiteur', kitchenKind: 'caterer', hasCook: true }), ['caterer']);
  assert.deepEqual(collectRoles({ accountRole: 'cook', kitchenKind: 'home', hasCook: true }), ['cook']);
  assert.deepEqual(collectRoles({ accountRole: 'client' }), ['buyer']);
});

test('les migrations ajoutent le journal et les partenaires sans toucher order_payments', () => {
  const food = readFileSync(new URL('../../supabase/migrations/20261130120000_accounting_ledger.sql', import.meta.url), 'utf8');
  assert.match(food, /create table if not exists public.accounting_ledger/);
  assert.match(food, /entity_code text not null default 'bissabi_drinks_ba'/);
  assert.match(food, /source_channel text not null default 'hmf'/);
  assert.match(food, /'order_capture'/);
  assert.match(food, /'platform_commission'/);
  assert.match(food, /'stripe_fee'/);
  assert.match(food, /'cook_payout'/);
  assert.match(food, /'refund'/);
  assert.match(food, /'delivery_fee'/);
  assert.match(food, /vat_cents integer,/);
  assert.doesNotMatch(food, /vat_cents integer not null/);
  assert.match(food, /accounting_ledger is append-only/);
  assert.match(food, /accounting_ledger amounts and keys are immutable/);
  assert.match(food, /anonymize_account_for_retention/);
  assert.match(food, /party_email = null/);
  assert.match(food, /delete from public.cook_documents/);
  assert.doesNotMatch(food, /delete from public\.accounting_ledger/i);
  assert.doesNotMatch(food, /delete from public\.order_payments/i);
  assert.doesNotMatch(food, /delete from public\.orders/i);
  assert.doesNotMatch(food, /alter table public\.order_payments/i);
  assert.doesNotMatch(food, /drop table/i);
  assert.match(food, /on delete set null/);
  assert.match(food, /revoke all on public.accounting_ledger from public, anon, authenticated/);
  assert.doesNotMatch(food, /grant .* to anon/i);

  const crm = readFileSync(new URL('../../supabase/crm-migrations/20261130120000_erp_partners.sql', import.meta.url), 'utf8');
  assert.match(crm, /create schema if not exists bissabi_erp/);
  assert.match(crm, /bissabi_erp.partners/);
  assert.match(crm, /bissabi_erp.partner_merge_proposals/);
  assert.match(crm, /email_normalized/);
  assert.match(crm, /phone_normalized/);
  assert.match(crm, /entity_code text not null default 'bissabi_drinks_ba'/);
  assert.match(crm, /source_channel text not null default 'hmf'/);
  assert.match(crm, /platform_fee_cents/);
  assert.match(crm, /cook_payout_cents/);
  assert.match(crm, /stripe_payment_intent_id/);
  assert.match(crm, /stripe_transfer_id/);
  assert.match(crm, /refund_id/);
  assert.match(crm, /vat_cents integer/);
  assert.match(crm, /vat_registered boolean/);
  assert.doesNotMatch(crm, /vat_registered boolean not null/);
  assert.match(crm, /kind in \('buyer', 'seller', 'courier'\)/);
  assert.match(crm, /revoke all on bissabi_erp.partners from anon, authenticated/);
  assert.doesNotMatch(crm, /grant .* to anon/i);

  const crmSync = readFileSync(new URL('../../supabase/functions/_shared/crm.ts', import.meta.url), 'utf8');
  assert.match(crmSync, /bissabi_erp/);
  assert.match(crmSync, /partner_merge_proposals/);
  assert.match(crmSync, /source_channel/);
  assert.doesNotMatch(crmSync, /from ['"][^'"]*src\/lib/);
  const webhook = readFileSync(new URL('../../supabase/functions/_shared/webhook.ts', import.meta.url), 'utf8');
  assert.match(webhook, /accounting_ledger\?on_conflict=entry_key/);
  assert.match(webhook, /payment_intent.succeeded/);
  assert.match(webhook, /account.updated/);
  assert.match(webhook, /payout.paid/);
  const money = readFileSync(new URL('../../supabase/functions/_shared/money.ts', import.meta.url), 'utf8');
  assert.match(money, /refund_application_fee/);
  assert.match(money, /reverse_transfer/);
  assert.match(money, /application_fee_amount/);
  const payments = readFileSync(new URL('../../supabase/functions/_shared/payments.ts', import.meta.url), 'utf8');
  assert.match(payments, /handleCreatePaymentIntent/);
  assert.match(payments, /handleConnectOnboarding/);
  assert.match(payments, /handleCreateRefund/);
  const accounts = readFileSync(new URL('../../supabase/functions/_shared/accounts.ts', import.meta.url), 'utf8');
  assert.match(accounts, /anonymize_account_for_retention/);
  assert.match(accounts, /auth\/v1\/admin\/users/);
});
