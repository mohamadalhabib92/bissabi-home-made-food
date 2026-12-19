import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deliveryGateMin, kitchenDeliveryBasis } from '../../supabase/functions/_shared/delivery';
import { paymentIntentForm } from '../../supabase/functions/_shared/money';
import {
  OFCO_DELIVERY_FORM_URL,
  deliveryEligibility,
  effectiveSlotModes,
  privateKitchenState,
  sellerDeliveryEnabled,
} from './deliveryModes';

const announced = { ofcoDeliveryStatus: 'declared' as const, ofcoDeliveryDeclaredAt: '2026-12-05', noOnsiteServiceAttested: true };

test('une fiche sans déclaration ne peut pas livrer, même si « je livre » est coché', () => {
  assert.equal(deliveryEligibility(undefined).allowed, false);
  assert.equal(deliveryEligibility({}).allowed, false);
  assert.deepEqual(deliveryEligibility({ delivers: true }).missing, ['ofco_delivery_announcement', 'no_onsite_service_attestation']);
  assert.equal(sellerDeliveryEnabled({ delivers: true }), false);
});

test('une cuisine maison livre après l’annonce OFCO de livreur et l’attestation « sans service sur place »', () => {
  assert.equal(deliveryEligibility({ sellerKind: 'home', ...announced }).basis, 'seller_ofco_announcement');
  assert.equal(sellerDeliveryEnabled({ sellerKind: 'home', delivers: true, ...announced }), true);
  assert.equal(sellerDeliveryEnabled({ sellerKind: 'home', delivers: false, ...announced }), false);
  assert.deepEqual(deliveryEligibility({ ...announced, noOnsiteServiceAttested: false }).missing, ['no_onsite_service_attestation']);
  assert.deepEqual(deliveryEligibility({ ...announced, ofcoDeliveryDeclaredAt: undefined }).missing, ['ofco_delivery_announcement']);
  assert.equal(deliveryEligibility({ ...announced, ofcoDeliveryStatus: 'none' }).allowed, false);
});

test('un traiteur titulaire d’une licence LADB livre sous sa licence, pas une cuisine maison', () => {
  assert.equal(deliveryEligibility({ sellerKind: 'caterer', ladbLicenceStatus: 'declared' }).basis, 'caterer_licence');
  assert.equal(sellerDeliveryEnabled({ sellerKind: 'caterer', delivers: true, ladbLicenceStatus: 'verified' }), true);
  assert.equal(deliveryEligibility({ sellerKind: 'home', ladbLicenceStatus: 'verified' }).allowed, false);
  assert.equal(deliveryEligibility({ sellerKind: 'caterer', ladbLicenceStatus: 'none' }).allowed, false);
});

test('« verified » exigé : une simple attestation ne suffit plus', () => {
  assert.equal(deliveryEligibility({ ...announced }, 'verified').allowed, false);
  assert.equal(deliveryEligibility({ ...announced, ofcoDeliveryStatus: 'verified' }, 'verified').allowed, true);
});

test('les créneaux enregistrés ne sont pas réécrits : seul l’affichage retire la livraison', () => {
  const modes = ['pickup', 'delivery'] as const;
  assert.deepEqual(effectiveSlotModes({}, modes), ['pickup']);
  assert.deepEqual(effectiveSlotModes({ delivers: true, ...announced }, modes), ['pickup', 'delivery']);
  assert.deepEqual([...modes], ['pickup', 'delivery']);
});

test('cuisine privée : 3 mois de tolérance, puis avertissement, puis échéance dépassée', () => {
  assert.equal(privateKitchenState({ sellerKind: 'caterer' }, '2026-12-05').state, 'not_applicable');
  assert.equal(privateKitchenState({ sellerKind: 'home' }, '2026-12-05').state, 'not_declared');
  const base = { sellerKind: 'home', activityStartedAt: '2026-12-01' };
  const running = privateKitchenState(base, '2026-12-05');
  assert.equal(running.state, 'running');
  assert.equal(running.state === 'running' && running.endsOn, '2027-03-01');
  assert.equal(privateKitchenState(base, '2027-02-10').state, 'ending');
  const ended = privateKitchenState(base, '2027-03-05');
  assert.equal(ended.state, 'ended');
  assert.equal(ended.state === 'ended' && ended.daysOver, 4);
  assert.equal(privateKitchenState({ ...base, premisesKind: 'professional' }, '2028-01-01').state, 'not_applicable');
  assert.equal(privateKitchenState({ sellerKind: 'home', activityStartedAt: '2026-11-30' }, '2027-02-28').state, 'ending');
  // fin de mois : 31 mai + 3 mois = 31 août ; 30 nov + 3 mois = 28 fév
  const feb = privateKitchenState({ sellerKind: 'home', activityStartedAt: '2026-11-30' }, '2026-12-01');
  assert.equal(feb.state === 'running' && feb.endsOn, '2027-02-28');
});

test('le lien du formulaire OFCO est celui de la PCC', () => {
  assert.match(OFCO_DELIVERY_FORM_URL, /^https:\/\/www\.vd\.ch\/prestation\/annoncer-une-activite-de-livreur-independant/);
});

const row = { kind: 'home', delivers_by_seller: true, delivery_ofco_status: 'declared', delivery_ofco_declared_at: '2026-12-05', no_onsite_service_attested: true };

test('le serveur refuse la livraison sans annonce OFCO ni licence, quoi que dise le client', () => {
  assert.equal(kitchenDeliveryBasis(null), null);
  assert.equal(kitchenDeliveryBasis({ kind: 'home', delivers_by_seller: true }), null);
  assert.equal(kitchenDeliveryBasis({ ...row, delivers_by_seller: false }), null);
  assert.equal(kitchenDeliveryBasis({ ...row, no_onsite_service_attested: false }), null);
  assert.equal(kitchenDeliveryBasis({ ...row, delivery_ofco_declared_at: null }), null);
  assert.equal(kitchenDeliveryBasis({ ...row, kind: 'home', ladb_licence_status: 'verified', delivery_ofco_status: 'none' }), null);
});

test('le serveur accepte l’annonce OFCO ou la licence de traiteur, et peut exiger « verified »', () => {
  assert.equal(kitchenDeliveryBasis(row), 'seller_ofco_announcement');
  assert.equal(kitchenDeliveryBasis({ kind: 'caterer', delivers_by_seller: true, ladb_licence_status: 'declared' }), 'caterer_licence');
  assert.equal(kitchenDeliveryBasis(row, deliveryGateMin('verified')), null);
  assert.equal(kitchenDeliveryBasis({ ...row, delivery_ofco_status: 'verified' }, deliveryGateMin('verified')), 'seller_ofco_announcement');
  assert.equal(deliveryGateMin(undefined), 'declared');
});

test('livraison par le vendeur : les frais de livraison lui restent, la commission porte sur les plats', () => {
  const base = { amountCents: 2300, feeCents: 200, destination: 'acct_x', orderId: 'o', buyerId: 'b', sellerId: 's', sellerKind: 'home', subtotalCents: 2000, deliveryCents: 300, fulfilment: 'delivery' as const };
  assert.equal(paymentIntentForm({ ...base, deliveryBy: 'seller' }).get('application_fee_amount'), '200');
  assert.equal(paymentIntentForm({ ...base, deliveryBy: 'seller' }).get('metadata[deliveryBy]'), 'seller');
  assert.equal(paymentIntentForm(base).get('application_fee_amount'), '500');
  assert.equal(paymentIntentForm(base).get('metadata[deliveryBy]'), null);
});
