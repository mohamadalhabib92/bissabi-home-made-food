/**
 * Modes de remise (réponse de la Police cantonale du commerce, Vaud, 3 décembre 2026).
 *
 * 1. Retrait : aucune licence LADB pour la vente à l’emporter de denrées et de boissons sans alcool.
 * 2. Livraison par le vendeur : livraison simple, sans service sur le lieu de livraison, aucune licence de
 *    traiteur. La personne qui livre annonce son activité à l’OFCO (art. 20 ODAlOUs). Vaut aussi pour la
 *    cuisine maison.
 * 3. Livraison par un traiteur titulaire d’une licence LADB : sous sa propre licence.
 * La plateforme ne livre pas et n’a besoin d’aucune licence. Pas d’alcool.
 *
 * Aucun badge n’est posé ici. « verified » n’est posé que par un admin qui a vu la pièce.
 * Aucune donnée existante n’est réécrite : une fiche sans ces champs se lit comme « none ».
 */

export const OFCO_DELIVERY_FORM_URL =
  'https://www.vd.ch/prestation/annoncer-une-activite-de-livreur-independant-de-denrees-alimentaires-art-20-odalous';

/** Absent = jamais déclaré. « declared » = attestation du vendeur. « verified » = pièce vue par un admin. */
export type Declaration = 'none' | 'declared' | 'verified';
export type DeliveryBasis = 'seller_ofco_announcement' | 'caterer_licence';
export type DeliveryMissing = 'ofco_delivery_announcement' | 'no_onsite_service_attestation';
export type PremisesKind = 'private' | 'professional';

export type DeliveryProfile = {
  sellerKind?: string | null;
  delivers?: boolean | null;
  ofcoDeliveryStatus?: Declaration | null;
  ofcoDeliveryDeclaredAt?: string | null;
  noOnsiteServiceAttested?: boolean | null;
  ladbLicenceStatus?: Declaration | null;
};

/** Seuil pour activer la livraison. « declared » : l’attestation suffit. « verified » : pièce vue par un admin. */
export const DELIVERY_GATE_MIN: 'declared' | 'verified' = 'declared';

export function declarationOf(value: unknown): Declaration {
  return value === 'declared' || value === 'verified' ? value : 'none';
}

export function declarationCounts(value: unknown, min: 'declared' | 'verified' = DELIVERY_GATE_MIN): boolean {
  const v = declarationOf(value);
  return min === 'declared' ? v === 'declared' || v === 'verified' : v === 'verified';
}

export type DeliveryEligibility = { allowed: boolean; basis: DeliveryBasis | null; missing: DeliveryMissing[] };

/** Peut-on ouvrir la livraison pour ce vendeur ? Indépendant du réglage « je livre » (`delivers`). */
export function deliveryEligibility(p: DeliveryProfile | null | undefined, min: 'declared' | 'verified' = DELIVERY_GATE_MIN): DeliveryEligibility {
  if (!p) return { allowed: false, basis: null, missing: ['ofco_delivery_announcement', 'no_onsite_service_attestation'] };
  if (p.sellerKind === 'caterer' && declarationCounts(p.ladbLicenceStatus, min)) {
    return { allowed: true, basis: 'caterer_licence', missing: [] };
  }
  const missing: DeliveryMissing[] = [];
  if (!declarationCounts(p.ofcoDeliveryStatus, min) || !p.ofcoDeliveryDeclaredAt) missing.push('ofco_delivery_announcement');
  if (p.noOnsiteServiceAttested !== true) missing.push('no_onsite_service_attestation');
  return missing.length
    ? { allowed: false, basis: null, missing }
    : { allowed: true, basis: 'seller_ofco_announcement', missing: [] };
}

/** La livraison est offerte aux acheteurs : le vendeur l’a activée ET le cadre légal est rempli. */
export function sellerDeliveryEnabled(p: DeliveryProfile | null | undefined, min: 'declared' | 'verified' = DELIVERY_GATE_MIN): boolean {
  return p?.delivers === true && deliveryEligibility(p, min).allowed;
}

/** Modes réellement proposés pour un créneau. Le créneau enregistré n’est jamais modifié. */
export function effectiveSlotModes<M extends string>(p: DeliveryProfile | null | undefined, modes: readonly M[]): M[] {
  const enabled = sellerDeliveryEnabled(p);
  return modes.filter((m) => m !== 'delivery' || enabled);
}

export function basisLabel(basis: DeliveryBasis | null, L: (fr: string, en: string) => string): string {
  if (basis === 'caterer_licence') return L('sous la licence de traiteur du vendeur', 'under the seller’s caterer licence');
  if (basis === 'seller_ofco_announcement') return L('par le vendeur, annoncé à l’OFCO comme livreur', 'by the seller, notified to the OFCO as a delivery person');
  return '';
}

/**
 * Cuisine privée : tolérée 3 mois par l’OFCO, ensuite des locaux adaptés sont exigés.
 * `startedAt` : date ISO (AAAA-MM-JJ) du début d’activité déclaré.
 */
export const PRIVATE_KITCHEN_TOLERANCE_MONTHS = 3;
export const PRIVATE_KITCHEN_WARN_DAYS = 30;

export type PrivateKitchenState =
  | { state: 'not_applicable' }
  | { state: 'not_declared' }
  | { state: 'running'; endsOn: string; daysLeft: number }
  | { state: 'ending'; endsOn: string; daysLeft: number }
  | { state: 'ended'; endsOn: string; daysOver: number };

function addMonthsISO(isoDate: string, months: number): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const total = mo + months;
  const ty = y + Math.floor(total / 12);
  const tm = ((total % 12) + 12) % 12;
  const last = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  const out = new Date(Date.UTC(ty, tm, Math.min(d, last)));
  return out.toISOString().slice(0, 10);
}

function dayDiff(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso}T12:00:00Z`) - Date.parse(`${fromIso}T12:00:00Z`)) / 86_400_000);
}

export function privateKitchenState(
  p: { premisesKind?: PremisesKind | null; sellerKind?: string | null; activityStartedAt?: string | null; premisesAnnouncedAt?: string | null } | null | undefined,
  todayIso: string,
): PrivateKitchenState {
  if (!p) return { state: 'not_applicable' };
  const kind: PremisesKind = p.premisesKind ?? (p.sellerKind === 'caterer' ? 'professional' : 'private');
  if (kind !== 'private') return { state: 'not_applicable' };
  if (!p.activityStartedAt) return { state: 'not_declared' };
  const endsOn = addMonthsISO(p.activityStartedAt, PRIVATE_KITCHEN_TOLERANCE_MONTHS);
  if (!endsOn) return { state: 'not_declared' };
  const left = dayDiff(todayIso, endsOn);
  if (left < 0) return { state: 'ended', endsOn, daysOver: -left };
  return left <= PRIVATE_KITCHEN_WARN_DAYS ? { state: 'ending', endsOn, daysLeft: left } : { state: 'running', endsOn, daysLeft: left };
}
