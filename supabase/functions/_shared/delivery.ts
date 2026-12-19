/**
 * Livraison : même règle que `src/lib/deliveryModes.ts`, sur les colonnes de `kitchens`.
 * Réponse de la Police cantonale du commerce (Vaud), 3 décembre 2026 :
 * - livraison simple, sans service sur place : pas de licence de traiteur, mais la personne qui livre annonce
 *   son activité à l'OFCO (art. 20 ODAlOUs) ;
 * - un traiteur titulaire d'une licence LADB livre sous sa licence ;
 * - la plateforme ne livre pas et n'a besoin d'aucune licence.
 */
export type KitchenDeliveryRow = {
  kind?: string | null;
  delivers_by_seller?: boolean | null;
  delivery_ofco_status?: string | null;
  delivery_ofco_declared_at?: string | null;
  no_onsite_service_attested?: boolean | null;
  ladb_licence_status?: string | null;
};

export type DeliveryBasis = 'seller_ofco_announcement' | 'caterer_licence';

/** « declared » : attestation du vendeur. « verified » : pièce vue par un admin. Réglable : DELIVERY_GATE_MIN. */
export function deliveryGateMin(raw: string | undefined): 'declared' | 'verified' {
  return (raw ?? '').trim() === 'verified' ? 'verified' : 'declared';
}

function counts(value: string | null | undefined, min: 'declared' | 'verified'): boolean {
  return min === 'declared' ? value === 'declared' || value === 'verified' : value === 'verified';
}

/** Base légale de la livraison, ou null : la commande en livraison est alors refusée. */
export function kitchenDeliveryBasis(row: KitchenDeliveryRow | null | undefined, min: 'declared' | 'verified' = 'declared'): DeliveryBasis | null {
  if (!row || row.delivers_by_seller !== true) return null;
  if (row.kind === 'caterer' && counts(row.ladb_licence_status, min)) return 'caterer_licence';
  if (counts(row.delivery_ofco_status, min) && !!row.delivery_ofco_declared_at && row.no_onsite_service_attested === true) return 'seller_ofco_announcement';
  return null;
}
