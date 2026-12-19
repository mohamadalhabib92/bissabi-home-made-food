/** Décision de paiement après un essai serveur. Fichier volontairement sans import React Native. */
export type ServerCheckoutFailure = 'device_only' | 'launch_closed' | 'auth' | 'refused';

/** Le paiement démo local reste possible seulement hors serveur. Un lancement fermé bloque la commande. */
export function allowsLocalDemoAfterServer(reason: ServerCheckoutFailure): boolean {
  return reason === 'device_only';
}
