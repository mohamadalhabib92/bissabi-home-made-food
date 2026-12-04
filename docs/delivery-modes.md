# Modes de remise — 4 décembre 2026

Source : réponse de la Police cantonale du commerce du canton de Vaud (Charlotte Pittet, juriste), 3 décembre 2026, qui reprend sa réponse du 17 septembre 2026. Mohamed a approuvé l’adaptation le 4 décembre 2026.

## Règles

| Sujet | Règle |
|---|---|
| Vente à l’emporter (nourriture, boissons sans alcool) | Aucune licence LADB, quel que soit le vendeur (cuisine maison, traiteur, restaurateur). |
| Plateforme | Aucune licence, aucune autorisation de la PCC. |
| Livraison par un traiteur titulaire d’une licence LADB | Possible sous sa propre licence, pour les commandes passées par l’app. |
| Livraison simple, sans service sur le lieu de livraison | Pas de licence de traiteur. La personne qui livre annonce son activité à l’OFCO. Vaut aussi pour la cuisine maison. |
| OFCO | Chaque vendeur annonce son lieu de préparation. Cuisine privée tolérée 3 mois, puis locaux adaptés. |
| Alcool | Exclu. |

Formulaire OFCO de livreur : https://www.vd.ch/prestation/annoncer-une-activite-de-livreur-independant-de-denrees-alimentaires-art-20-odalous

## Ce que fait l’app

- **Retrait** : toujours disponible.
- **Livraison par le vendeur** : le vendeur l’active dans « Livraison et annonces OFCO » (`src/app/studio/delivery.tsx`). Elle n’est offerte aux clients que si le vendeur a déclaré l’annonce OFCO de livreur (avec sa date) et attesté qu’il livre sans service sur place. Un traiteur peut à la place déclarer sa licence LADB.
- **Plateforme** : ne livre pas. Frais de livraison conservés par le vendeur, commission sur les plats seulement.
- **Cuisine privée** : date de début et compte à rebours de 3 mois, avec avertissement. Pas de blocage automatique (décision de Mohamed).
- **Aucun badge** n’est posé par l’app. `verified` n’est posé que par un admin qui a vu la pièce (`set_kitchen_delivery_verified`).

## Où dans le code

| Fichier | Rôle |
|---|---|
| `src/lib/deliveryModes.ts` | Règle d’éligibilité (client), compte à rebours des 3 mois, lien du formulaire OFCO. |
| `supabase/functions/_shared/delivery.ts` | Même règle côté serveur (`create-order` refuse avec `delivery_not_allowed`). |
| `supabase/migrations/20261204120000_delivery_modes_ofco.sql` | Colonnes sur `kitchens` et `orders.delivery_basis`, déclencheur de protection. Non appliquée. |
| `src/lib/kitchenDelivery.ts` | Envoi des déclarations au serveur, au mieux. |
| `src/lib/launchCheckout.ts`, `src/app/checkout.tsx`, `src/app/(tabs)/cart.tsx`, `src/app/studio/slots.tsx` | Retrait par défaut, livraison derrière la règle. |

## Variables

- `DELIVERY_ENABLED`, `COURIER_FEE_CENTS` : inchangés. Sans tarif défini, la livraison reste masquée.
- `DELIVERY_GATE_MIN` (edge, facultatif) : `verified` pour exiger la pièce vue par un admin. Défaut : `declared`.
