import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { handleCreateOrder } from '../../supabase/functions/_shared/orders';
import type { EdgeEnv } from '../../supabase/functions/_shared/env';
import { allowsLocalDemoAfterServer } from './checkoutPayment';
import { en } from '../i18n/en';
import { fr } from '../i18n/fr';

const kitchenId = '11111111-1111-4111-8111-111111111111';
const dishId = '22222222-2222-4222-8222-222222222222';
const cookId = '33333333-3333-4333-8333-333333333333';
const buyerId = '44444444-4444-4444-8444-444444444444';
const orderId = '55555555-5555-4555-8555-555555555555';
const sellerId = '66666666-6666-4666-8666-666666666666';

const ALLERGENS = [
  'gluten', 'crustaceans', 'eggs', 'fish', 'peanuts', 'soy', 'milk', 'nuts',
  'celery', 'mustard', 'sesame', 'sulphites', 'lupin', 'molluscs',
];

const env: EdgeEnv = {
  supabaseUrl: 'https://example.supabase.co',
  serviceKey: 'service_food',
  stripeKey: 'sk_test',
  launch: '1',
};

function createOrderRequest(): Request {
  return new Request('https://example.test/create-order', {
    method: 'POST',
    headers: { Authorization: 'Bearer user_jwt', 'content-type': 'application/json' },
    body: JSON.stringify({
      kitchenId,
      items: [{ dishId, qty: 1 }],
      delivery: 'pickup',
      slotDate: '2026-12-20',
    }),
  });
}

type Call = { method: string; url: string; body: string };

function mockCreateOrderFetch(options: {
  failItems?: boolean;
  failStripe?: boolean;
}): { fetchImpl: typeof fetch; calls: Call[] } {
  const calls: Call[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? init.body : '';
    calls.push({ method, url, body });
    if (url.includes('/auth/v1/user')) return Response.json({ id: buyerId });
    if (url.includes('/kitchens?')) {
      return Response.json([{
        id: kitchenId,
        cook_id: cookId,
        hygiene_passed: true,
        kind: 'home',
        canton: 'VD',
        delivers_by_seller: false,
        delivery_ofco_status: 'none',
        delivery_ofco_declared_at: null,
        no_onsite_service_attested: false,
        ladb_licence_status: 'none',
      }]);
    }
    if (url.includes('/dishes?')) {
      return Response.json([{ id: dishId, cook_id: cookId, title: 'Mafé', price_chf: 18, active: true }]);
    }
    if (url.includes('/dish_allergens?')) {
      return Response.json(ALLERGENS.map((allergen) => ({ dish_id: dishId, allergen })));
    }
    if (url.includes('/cooks?')) return Response.json([{ user_id: sellerId, ofco_status: 'ofco_verified' }]);
    if (url.includes('/stripe_connect_accounts?')) return Response.json([{ stripe_account_id: 'acct_test' }]);
    if (url.includes('/orders') && method === 'POST') return Response.json([{ id: orderId }]);
    if (url.includes('/order_items') && method === 'POST') {
      if (options.failItems) return new Response('no', { status: 500 });
      return Response.json([{ id: 'item_1' }]);
    }
    if (url.includes('api.stripe.com') && method === 'POST') {
      if (options.failStripe) return Response.json({ error: { message: 'card' } }, { status: 402 });
      return Response.json({ id: 'pi_1', client_secret: 'sec_1' });
    }
    if (url.includes('/orders') && method === 'PATCH') return new Response(null, { status: 204 });
    if (method === 'DELETE') return new Response(null, { status: 204 });
    return new Response(url, { status: 500 });
  };
  return { fetchImpl, calls };
}

test('launch_closed n’autorise plus le paiement démo local', () => {
  assert.equal(allowsLocalDemoAfterServer('launch_closed'), false);
  assert.equal(allowsLocalDemoAfterServer('auth'), false);
  assert.equal(allowsLocalDemoAfterServer('refused'), false);
  assert.equal(allowsLocalDemoAfterServer('device_only'), true);
});

test('le checkout affiche une erreur FR/EN si le lancement est fermé, sans commande démo', () => {
  const checkout = readFileSync(new URL('../app/checkout.tsx', import.meta.url), 'utf8');
  assert.equal(checkout.includes("remote.reason !== 'launch_closed' && remote.reason !== 'device_only'"), false);
  assert.match(checkout, /launch_closed/);
  assert.match(checkout, /launchClosedTitle/);
  assert.match(checkout, /launchClosedBody/);
  assert.equal(fr.launchClosedTitle.length > 0, true);
  assert.equal(en.launchClosedTitle.length > 0, true);
  assert.equal(fr.launchClosedBody.length > 0, true);
  assert.equal(en.launchClosedBody.length > 0, true);
  assert.match(fr.launchClosedBody, /aucune commande/i);
  assert.match(en.launchClosedBody, /no order/i);
});

test('create-order conserve la commande en failed si Stripe refuse, sans DELETE', async () => {
  const { fetchImpl, calls } = mockCreateOrderFetch({ failStripe: true });
  const response = await handleCreateOrder(createOrderRequest(), env, fetchImpl);
  assert.equal(response.status, 502);
  const body = await response.json() as { reason?: string };
  assert.equal(body.reason, 'stripe');
  assert.equal(calls.some((call) => call.method === 'DELETE' && (call.url.includes('/orders') || call.url.includes('/order_items'))), false);
  const patch = calls.find((call) => call.method === 'PATCH' && call.url.includes('/orders'));
  assert.ok(patch, 'order patched');
  const patched = JSON.parse(patch.body) as { status?: string; failure_reason?: string };
  assert.equal(patched.status, 'failed');
  assert.equal(patched.failure_reason, 'stripe');
});

test('create-order conserve la commande en failed si les lignes n’ont pas pu être écrites', async () => {
  const { fetchImpl, calls } = mockCreateOrderFetch({ failItems: true });
  const response = await handleCreateOrder(createOrderRequest(), env, fetchImpl);
  assert.equal(response.status, 500);
  assert.equal(calls.some((call) => call.method === 'DELETE' && (call.url.includes('/orders') || call.url.includes('/order_items'))), false);
  const patch = calls.find((call) => call.method === 'PATCH' && call.url.includes('/orders'));
  assert.ok(patch, 'order patched');
  const patched = JSON.parse(patch.body) as { status?: string; failure_reason?: string };
  assert.equal(patched.status, 'failed');
  assert.equal(patched.failure_reason, 'order_items');
});

test('le source create-order n’efface plus une commande après un échec', () => {
  const source = readFileSync(new URL('../../supabase/functions/_shared/orders.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /restDelete/);
  assert.match(source, /status: 'failed'/);
  assert.match(source, /failure_reason/);
});

test('la migration semaine 1 est additive, réversible, et ne détruit aucune donnée', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/20261219120000_week1_security_hardening.sql', import.meta.url), 'utf8');
  const rollback = readFileSync(new URL('../../supabase/rollbacks/20261219120000_week1_security_hardening_rollback.sql', import.meta.url), 'utf8');
  assert.match(sql, /NON APPLIQU/);
  assert.match(sql, /courier_jobs_open/);
  assert.match(sql, /courier_jobs_assigned/);
  assert.match(sql, /security_invoker\s*=\s*true/);
  assert.doesNotMatch(sql, /security_invoker\s*=\s*false/);
  assert.match(sql, /on delete set null/i);
  assert.match(sql, /alter column buyer_id drop not null/i);
  assert.match(sql, /failure_reason/);
  assert.match(sql, /row-count|count\(\*\)/i);
  assert.doesNotMatch(sql, /drop table|drop column|delete from|truncate/i);
  assert.doesNotMatch(sql, /grant .* to anon/i);
  assert.match(sql, /revoke select \(proof_code\)|revoke all on public\.courier_jobs/i);
  assert.match(rollback, /security_invoker\s*=\s*false/);
  assert.match(rollback, /orders_buyer_id_fkey/);
  assert.doesNotMatch(rollback, /drop table|delete from public\.orders|truncate/i);
});
