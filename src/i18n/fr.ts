/** Chaînes de fondation (Passe 1). Le reste de l'app reste bilingue via useL. */
import { LOCATION_STORED_FR } from '../lib/privacyCopy';

export const fr = {
  ofcoTitle: 'Prochaine étape : Annonce OFCO (VD)',
  ofcoBody:
    'Dans le canton de Vaud, l’autorité compétente est l’OFCO (Office de la consommation, Epalinges). Chaque cuisinier annonce son activité : le badge « Annonce OFCO (VD) » n’apparaît qu’après vérification par un admin Bissabi. Aucune certification n’est affichée. Délais et textes juridiques : à valider.',
  ofcoShort:
    'Les cuisiniers sont responsables de l’autocontrôle de leurs plats. Annonce OFCO (VD) — badge uniquement après validation admin. Ce n’est pas une certification.',
  hygieneNotCert:
    'Checklist déclarative : vous attestez sur l’honneur. Ce n’est ni un contrôle officiel, ni une certification, ni un diplôme. Formation hygiène Bissabi (interne) — bonne pratique, à venir.',
  complianceTitle: 'Annonce OFCO (VD)',
  complianceBody:
    'Aucun badge « certifié », « conforme » ou « Annonce OFCO (VD) » n’est affiché tant qu’un admin n’a pas vérifié le document. Rien n’est pré-coché.',
  zoneOutsideTitle: 'Commandes ouvertes dans le canton de Vaud uniquement',
  zoneOutsideBody:
    'Les livraisons et les commandes sont limitées au canton de Vaud (communes ouvertes, Prilly et Lausanne en premier). Hors Vaud : pas de commande. La liste d’attente par NPA viendra ensuite.',
  zoneUnsetHint: 'Indiquez votre commune pour vérifier que vous êtes dans le canton de Vaud.',
  deliveryHint: 'Livraison par le cuisinier, uniquement dans le canton de Vaud (communes ouvertes).',
  deliveryAddressHint: 'NPA d’une commune vaudoise ouverte (ex. 1008 Prilly). Hors Vaud : pas de livraison.',
  deliveryOutside: 'Livraison uniquement dans le canton de Vaud (commune ouverte).',
  cookOutside: 'Les cuisiniers et les livraisons sont limités au canton de Vaud pour le lancement.',
  cookOutsideSelf: 'Votre fiche est hors du canton de Vaud. Choisissez une commune vaudoise pour continuer. Tant que ce n’est pas fait, les clients ne peuvent pas commander chez vous.',
  cookOutsideOrder: 'Ce cuisinier est enregistré hors du canton de Vaud. La commande est bloquée.',
  bootTitle: 'Chargement plus long que prévu',
  bootBody: 'Les données de cet appareil n’ont pas répondu à temps. Vous pouvez réessayer, ou continuer avec l’affichage de secours. Tant que le chargement n’a pas réussi, aucune modification n’est enregistrée.',
  bootRetry: 'Réessayer',
  bootContinue: 'Continuer quand même',
  bootFallback: 'Affichage de secours : les données enregistrées peuvent encore arriver. Rien n’est écrit tant que le chargement n’a pas réussi.',
  crashTitle: 'Une erreur a interrompu cet écran',
  crashBody: 'Rien n’a été publié. Réessayez. Si cela revient, écrivez à l’éditeur indiqué dans les mentions légales.',
  crashRetry: 'Réessayer',
  configRequired: 'Configuration requise',
  ownerTodosTitle: 'Conformité — vérifications propriétaire',
  ownerTodosIntro: 'Ces points ne sont pas montrés aux clients ni aux cuisiniers. Tous sont à valider par Mohamed. Aucune affirmation n’est affichée dans l’app.',
  publishAllergens: 'Chaque allergène doit être Présent, Traces ou Absent.',
  publishIngredients: 'Au moins un ingrédient principal avec une quantité.',
  publishPhoto: 'Au moins une photo du plat réellement vendu.',
  publishConservation: 'Conservation (ex. réfrigérateur ≤ 5 °C).',
  publishReheating: 'Instructions de réchauffage.',
  publishAnimal: 'Indiquez si le plat contient de la viande ou du poisson.',
  publishProvenance: 'Provenance de la viande ou du poisson.',
  publishBakery: 'Indiquez s’il s’agit de pain ou de pâtisserie.',
  publishCountry: 'Pays de production pour le pain ou la pâtisserie.',
  publishBlocked: 'Publication bloquée tant que ces points manquent. Vous pouvez enregistrer le plat masqué.',
  allergenPresent: 'Présent',
  allergenTraces: 'Traces',
  allergenAbsent: 'Absent',
  allergenTracesLabel: 'Traces possibles',
  allergenAbsentSummary: 'Les autres allergènes majeurs sont déclarés absents.',
  legacyAllergens: 'Déclaration antérieure (liste des présents). Le détail traces / absent sera demandé à la prochaine publication.',
  composition: 'Composition',
  conservation: 'Conservation',
  reheating: 'Réchauffage',
  provenance: 'Provenance',
  productionCountry: 'Pays de production',
  notProvided: 'Non renseigné par le cuisinier.',
  launchZone: 'Zone de lancement : canton de Vaud. Livraisons uniquement dans ce canton.',
  legalValidate: 'Textes juridiques complets : à valider avant lancement public.',
  preserveHeldTitle: 'Données de cet appareil conservées, non affichées',
  preserveHeldBody:
    'Une copie locale n’a pas pu être lue (JSON illisible, forme inconnue ou version future). Elle n’est pas remplacée par des données de démonstration et n’est pas écrasée. Export et restauration : Mes données.',
  preserveUnknownTitle: 'Champs enregistrés conservés',
  preserveUnknownBody: 'Certains champs déjà enregistrés ne sont pas encore affichés. Ils restent dans la copie locale.',
  preserveRecoveryTitle: 'Copie de récupération sur cet appareil',
  preserveRecoveryBody: 'Elle reste ici, elle n’est pas envoyée et elle n’est pas écrite dans les journaux. L’effacer est une action séparée.',
  preserveExportRecovery: 'Exporter la copie de récupération (JSON)',
  preserveRestore: 'Restaurer si la copie de travail est vide',
  preserveReplace: 'Remplacer la copie de travail',
  preserveRelease: 'Repartir à vide en gardant la copie',
  preservePurge: 'Effacer la copie de récupération',
  preserveWipeBody:
    'La copie de travail est effacée seulement après archivage local. La copie de récupération reste sur cet appareil jusqu’à un effacement séparé.',
  preserveBlocked: 'La copie de travail est différente. Elle n’a pas été remplacée.',
  preserveRestored: 'Copie de récupération relue. Rechargement de l’écran.',
  preserveReleased: 'Copie de travail remise à vide. La copie de récupération est intacte.',
  preserveUnreadable: 'La copie de récupération n’a pas pu être lue. Elle n’a pas été réécrite.',
  preserveNoCopy: 'Aucune copie de récupération sur cet appareil.',
  preservePurged: 'Copie de récupération effacée de cet appareil.',
  pickupOnlyTitle: 'Retrait uniquement pour ce vendeur',
  pickupOnlyBody:
    'Ce vendeur ne propose pas la livraison. Choisissez un créneau de retrait. Le panier, les adresses et les commandes déjà enregistrées ne sont pas modifiés.',
  deliveryKept:
    'Un réglage « livraison » est enregistré sur cette fiche. Il n’est offert aux clients que si l’annonce OFCO de livreur (ou la licence de traiteur) est déclarée. Il n’est pas effacé.',
  locationStored: LOCATION_STORED_FR,
  paymentLaunch: 'Paiement simulé pour ce lancement : aucun débit et aucun serveur de paiement.',
  paymentLaunchPrivacy:
    'Le paiement de ce lancement est une simulation sur cet appareil. Aucune carte n’est envoyée. Stripe n’est pas actif.',
  launchClosedTitle: 'Paiement indisponible',
  launchClosedBody:
    'Le paiement réel n’est pas ouvert. Aucune commande n’a été créée et aucun débit n’a été fait. Réessayez plus tard.',
} as const;

export type MsgKey = keyof typeof fr;
