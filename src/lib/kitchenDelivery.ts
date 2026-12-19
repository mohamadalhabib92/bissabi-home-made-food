import type { Cook } from './model';
import { getSupabase } from './supabase';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Colonnes de `kitchens` pour les déclarations de livraison. « verified » n'est jamais envoyé : seul un admin le pose. */
export function kitchenDeliveryPatch(cook: Cook) {
  const status = (v: Cook['ofcoDeliveryStatus']) => (v === 'declared' || v === 'verified' ? 'declared' : 'none');
  return {
    delivers_by_seller: cook.delivers === true,
    delivery_ofco_status: status(cook.ofcoDeliveryStatus),
    delivery_ofco_declared_at: cook.ofcoDeliveryDeclaredAt ?? null,
    delivery_ofco_ref: cook.ofcoDeliveryRef ?? null,
    no_onsite_service_attested: cook.noOnsiteServiceAttested === true,
    ladb_licence_status: status(cook.ladbLicenceStatus),
    ladb_licence_ref: cook.ladbLicenceRef ?? null,
    premises_kind: cook.premisesKind ?? 'private',
    activity_started_on: cook.activityStartedAt ?? null,
  };
}

/**
 * Envoie les déclarations au serveur. Sans compte, sans projet Supabase ou sans fiche cuisine serveur : rien n'est envoyé,
 * la copie locale reste la référence. Le serveur refuse de toute façon une livraison sans cadre légal.
 */
export async function pushKitchenDelivery(cook: Cook): Promise<'sent' | 'local_only' | 'refused'> {
  const sb = getSupabase();
  if (!sb || !UUID.test(cook.id)) return 'local_only';
  const { data } = await sb.auth.getUser();
  if (!data.user) return 'local_only';
  const { error } = await sb.from('kitchens').update(kitchenDeliveryPatch(cook)).eq('cook_id', cook.id);
  return error ? 'refused' : 'sent';
}
