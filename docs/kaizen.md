# Kaizen

Petites améliorations sûres. `main` n’est pas fusionné depuis ici.

## 2026-11-23

Contexte TestFlight : 9 plantages au lancement sur les builds 13 et 14 (iPhone et iPad), `DYLD Symbol missing`, ExpoFont vers ExpoModulesCore `_classTypes`. Aucun signalement sur les builds 15 à 17. Règles décidées : Stripe Connect, commission 10 %, pas de vente avant la checklist hygiène.

### 1. Versions Expo alignées sur le SDK

Avant : `expo` 58.0.23, `expo-font` 58.0.11, `expo-modules-core` résolu par cet Expo. `expo install --check` signalait le SDK en retard, dont la police native. Pas de contrôle en CI.

Après : `expo` 58.0.26, `expo-font` 58.0.12, `expo-modules-core` 58.1.0 (au-dessus de 58.0.30, qui exporte `_classTypes`). La CI échoue si `npx expo install --check` n’est pas vert. Aucun identifiant de signature modifié.

Fichiers : `package.json`, `package-lock.json`, `.github/workflows/pr-checks.yml`, `src/lib/expoSdk.test.ts`.

Tests : `src/lib/expoSdk.test.ts` ; `npx expo install --check`.

### 2. Les 14 allergènes et la checklist avant toute vente

Avant : le studio demandait les 14 statuts pour publier, mais un plat actif sans déclaration complète restait listé et achetable. La checklist incomplète n’empêchait pas l’achat. Aucun badge OFCO n’était affiché ; rien ne l’interdisait dans le code.

Après : un plat n’est listé ni ajouté au panier ni commandé tant que chaque allergène n’est pas Présent, Traces ou Absent, et tant que les 8 points d’hygiène ne sont pas attestés. Les fiches déjà enregistrées ne sont pas réécrites. Le badge « Annonce OFCO (VD) » n’apparaît que si `ofcoStatus` vaut `ofco_verified`. La démo neuve déclare les 14 allergènes ; une démo déjà stockée sans cette déclaration disparaît de la vitrine jusqu’au rechargement des données de démo.

Fichiers : `src/lib/saleGate.ts`, `src/lib/saleGate.test.ts`, `src/lib/data.tsx`, `src/lib/seed.ts`, `src/app/(tabs)/index.tsx`, `src/app/(tabs)/cart.tsx`, `src/app/checkout.tsx`, `src/app/dish/[id].tsx`, `src/app/cook/[id].tsx`.

Tests : `src/lib/saleGate.test.ts`.

### 3. Commission 10 % et libellé des avis

Avant : 15 % ajoutés au total client. L’écran cuisinier titrait « Avis vérifiés ».

Après : les nouvelles commandes retiennent 10 % sur le cuisinier. Le total à payer est le sous-total des plats (plus la livraison hors lancement). Une commande déjà stockée dont le total incluait la commission n’est pas recalculée. Le titre devient « Avis publiés ». Stripe Connect est la décision de versement ; aucun encaissement n’est branché.

Fichiers : `src/lib/pricing.ts`, `src/lib/pricing.test.ts`, `src/components/brand.tsx`, `src/app/legal.tsx`, `src/app/order/[id].tsx`, `src/app/studio/order/[id].tsx`, `src/app/studio/earnings.tsx`, `src/app/cook/[id].tsx`.

Tests : `src/lib/pricing.test.ts`.

### Bloquant

Le paiement Stripe Connect (PR #8, TWINT et cartes) n’est pas intégré. Le branchement demande le module natif et un serveur. Rien n’est encaissé.

## 2026-12-04

Commission laissée à 10 % dans le code. Mohamed doit encore trancher 10 % ou 15 %. Aucune migration hébergée. `main` n’est pas fusionné.

### 1. Garde de publication : 14 allergènes et 8 points d’hygiène

Avant : le test de vente couvrait le blocage à l’achat. Le studio pouvait encore enregistrer un plat actif sans les 8 points d’hygiène.

Après : `publishGuard` refuse la publication tant que les 14 allergènes ne sont pas chacun Présent, Traces ou Absent, ou tant que les 8 points ne sont pas attestés. Une fiche déjà enregistrée n’est pas réécrite toute seule. Le bouton Enregistrer reste fermé si le plat est marqué visible et que la garde échoue.

Fichiers : `src/lib/saleGate.ts`, `src/lib/saleGate.test.ts`, `src/app/studio/dish/[id].tsx`.

Tests : `src/lib/saleGate.test.ts`.

### 2. Badge OFCO

Avant : le badge vert « Annonce OFCO (VD) » n’apparaissait que pour `ofco_verified`. Un dossier en attente ne montrait rien.

Après : le badge vert reste réservé à la validation admin (`ofco_verified`). `pending` et `identity_verified` affichent « En cours de vérification ». `none` et une fiche sans statut ne montrent pas de badge. Le champ stocké n’est pas modifié.

Fichiers : `src/lib/saleGate.ts`, `src/app/cook/[id].tsx`.

Tests : `src/lib/saleGate.test.ts`.

### 3. Fumée de démarrage ExpoFont

Avant : le test de versions comparait `expo-font` et `expo-modules-core` dans le lockfile. Il ne vérifiait pas que l’écran racine charge bien la police par `useFonts`.

Après : le test de fumée exige un cœur au moins 58.0.30 (celui qui exporte `_classTypes`), `expo-font` 58.0.12, `FontProvider` dans la racine, et un repli sur la police système si le chargement échoue. Un cœur 58.0.26 est refusé, comme les builds 13 et 14. Il lit aussi `_classTypes` dans le paquet installé et la dépendance `ExpoModulesCore` du pod ExpoFont.

La CI du 4 décembre refusait encore `expo install --check` : le registre demande maintenant `expo` ~58.1.1. Alignement sans toucher aux identifiants de signature : `expo` 58.1.1, `@expo/metro-runtime` 58.0.18, `expo-location` 58.0.24, `expo-router` 58.0.34, `expo-splash-screen` 58.0.15. `expo-font` reste 58.0.12. `expo-modules-core` passe de 58.1.0 à 58.2.1.

Fichiers : `src/lib/startupFont.test.ts`, `src/lib/expoSdk.test.ts`, `package.json`, `package-lock.json`.

Tests : `src/lib/startupFont.test.ts`.

### Bloquant

Mohamed n’a pas tranché 10 % contre 15 %. Le code reste à 10 %. Pas de build, pas de migration appliquée.
