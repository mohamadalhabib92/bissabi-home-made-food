/**
 * Retrait par défaut. La livraison n'est offerte que si le vendeur remplit le cadre légal
 * (voir `deliveryModes.ts` : annonce OFCO de livreur, ou licence LADB de traiteur) et l'a activée.
 * Remplace le « retrait seul » du 6 novembre 2026, levé le 4 décembre 2026 après la réponse de la PCC du 3.12.
 * Les commandes, paniers et adresses déjà enregistrés ne sont pas réécrits.
 */

export const LAUNCH_CHECKOUT_MODE = 'pickup' as const;

export type CheckoutOffer = {
  mode: typeof LAUNCH_CHECKOUT_MODE;
  selectable: readonly ['pickup'] | readonly ['pickup', 'delivery'];
  deliveryOffered: boolean;
  /** Livraison demandée (panier, URL) mais non offerte pour ce vendeur : inviter au retrait, sans toucher à l'historique. */
  promptPickup: boolean;
};

export function checkoutOffer(requested: string | null | undefined, deliveryAllowed = false): CheckoutOffer {
  return {
    mode: LAUNCH_CHECKOUT_MODE,
    selectable: deliveryAllowed ? ['pickup', 'delivery'] : ['pickup'],
    deliveryOffered: deliveryAllowed,
    promptPickup: requested === 'delivery' && !deliveryAllowed,
  };
}

/** Paiement du lancement : simulation locale. Aucun appel Stripe ni serveur. */
export function launchPayment(): { callsStripe: false; callsBackend: false; simulated: true } {
  return { callsStripe: false, callsBackend: false, simulated: true };
}

export function newOrderFulfilment(): { mode: 'pickup'; address: undefined } {
  return { mode: 'pickup', address: undefined };
}

/**
 * Créneaux proposés à l'acheteur. Les créneaux déjà enregistrés ne sont pas modifiés.
 * Un créneau « livraison seule » n'apparaît que si la livraison est offerte par ce vendeur.
 */
export function buyerVisibleSlots<T extends { modes: readonly string[] }>(slots: readonly T[], deliveryAllowed: boolean | ((slot: T) => boolean) = false): T[] {
  return slots.filter((slot) => {
    const allowed = typeof deliveryAllowed === 'function' ? deliveryAllowed(slot) : deliveryAllowed;
    return slot.modes.includes('pickup') || (allowed && slot.modes.includes('delivery'));
  });
}

/**
 * Ouvrir le checkout ne transforme pas l'historique.
 * La même référence est renvoyée : aucune copie, aucun changement de mode ni d'adresse.
 */
export function historicalRecordsUnchanged<T>(records: readonly T[]): readonly T[] {
  return records;
}

export function prepareLaunchCheckout<T extends { mode: string; address?: string }>(
  history: readonly T[],
  cart: readonly unknown[],
  requested: string | null | undefined,
  deliveryAllowed = false,
): {
  history: readonly T[];
  cart: readonly unknown[];
  next: { mode: 'pickup'; address: undefined };
  offer: CheckoutOffer;
} {
  return {
    history: historicalRecordsUnchanged(history),
    cart: historicalRecordsUnchanged(cart),
    next: newOrderFulfilment(),
    offer: checkoutOffer(requested, deliveryAllowed),
  };
}
