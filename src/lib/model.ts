/** Modèle de données — Bissabi Home Made Food (marketplace cuisine maison, commandes à l’avance). */
export type Lang = 'fr' | 'en';

/** 14 allergènes à déclaration obligatoire (OIDAl, annexe 6 — alignés UE 1169/2011). */
export const ALLERGENS = [
  { key: 'gluten', fr: 'Gluten', en: 'Gluten' },
  { key: 'crustaceans', fr: 'Crustacés', en: 'Crustaceans' },
  { key: 'eggs', fr: 'Œufs', en: 'Eggs' },
  { key: 'fish', fr: 'Poisson', en: 'Fish' },
  { key: 'peanuts', fr: 'Arachides', en: 'Peanuts' },
  { key: 'soy', fr: 'Soja', en: 'Soy' },
  { key: 'milk', fr: 'Lait (lactose)', en: 'Milk (lactose)' },
  { key: 'nuts', fr: 'Fruits à coque', en: 'Tree nuts' },
  { key: 'celery', fr: 'Céleri', en: 'Celery' },
  { key: 'mustard', fr: 'Moutarde', en: 'Mustard' },
  { key: 'sesame', fr: 'Sésame', en: 'Sesame' },
  { key: 'sulphites', fr: 'Sulfites', en: 'Sulphites' },
  { key: 'lupin', fr: 'Lupin', en: 'Lupin' },
  { key: 'molluscs', fr: 'Mollusques', en: 'Molluscs' },
] as const;
export type Allergen = (typeof ALLERGENS)[number]['key'];
/** Présent, traces possibles, ou absent — les trois doivent être renseignés pour publier. */
export type AllergenLevel = 'present' | 'traces' | 'absent';
export type AnimalOrigin = 'none' | 'meat' | 'fish' | 'both';
/** Badge OFCO uniquement si un admin a posé `ofco_verified`. Jamais pré-coché. */
export type OfcoStatus = 'none' | 'pending' | 'identity_verified' | 'ofco_verified';

export const CUISINES = [
  { key: 'sahel', fr: 'Sahel & Afrique de l’Ouest', en: 'Sahel & West Africa' },
  { key: 'maghreb', fr: 'Maghreb', en: 'North Africa' },
  { key: 'levant', fr: 'Levant', en: 'Levant' },
  { key: 'swiss', fr: 'Suisse & terroir', en: 'Swiss & local' },
  { key: 'asian', fr: 'Asie', en: 'Asia' },
  { key: 'veggie', fr: 'Végétarien', en: 'Vegetarian' },
  { key: 'sweet', fr: 'Desserts', en: 'Desserts' },
] as const;
export type Cuisine = (typeof CUISINES)[number]['key'];

export type Ingredient = { name: string; qty: number; unit: string }; // par portion
export type FulfilMode = 'pickup' | 'delivery';

/** Cuisine maison ou traiteur. Absent = fiche ancienne, affichée comme cuisine maison. */
export type SellerKind = 'home' | 'caterer';

export type Cook = {
  id: string; name: string; commune: string; npa: string; lat: number; lng: number;
  bio: string; halalKitchen: boolean; languages: string[];
  checklist: Record<string, boolean>; checklistAt?: string;
  delivers: boolean; // livraison propre (sinon retrait, ou coursier plus tard)
  avatarColor: string; isMe?: boolean; demo?: boolean; createdAt: string;
  /** Choix à l’inscription. Non écrit tant que la personne n’enregistre pas. */
  sellerKind?: SellerKind;
  /** Minimum de portions, seulement pour un traiteur qui l’a saisi. */
  minPortions?: number;
  /** Canton du cuisinier. Les inscriptions nouvelles sont limitées à VD. */
  canton?: string;
  /** Absent sur les fiches existantes : aucun badge n'est affiché. */
  ofcoStatus?: OfcoStatus;
  /**
   * Livraison (réponse PCC du 3.12.2026). Tous additifs : une fiche sans ces champs se lit « none ».
   * `delivers` = le vendeur livre lui-même. Il n’est offert aux acheteurs que si le cadre légal est rempli.
   */
  /** Annonce OFCO « livreur indépendant de denrées alimentaires » (art. 20 ODAlOUs). */
  ofcoDeliveryStatus?: 'none' | 'declared' | 'verified';
  ofcoDeliveryDeclaredAt?: string;
  ofcoDeliveryRef?: string;
  /** Attestation : livraison simple, aucun service ni consommation sur le lieu de livraison. */
  noOnsiteServiceAttested?: boolean;
  /** Traiteur titulaire d’une licence LADB : il peut livrer sous sa licence. */
  ladbLicenceStatus?: 'none' | 'declared' | 'verified';
  ladbLicenceRef?: string;
  /** Cuisine privée tolérée 3 mois par l’OFCO, puis locaux adaptés. Date ISO du début d’activité. */
  premisesKind?: 'private' | 'professional';
  activityStartedAt?: string;
  premisesAnnouncedAt?: string;
};

export type Dish = {
  id: string; cookId: string; title: string; description: string; cuisine: Cuisine;
  price: number; // CHF par portion
  allergens: Allergen[]; allergensConfirmed: boolean; // « aucun des 14 » doit être confirmé explicitement
  halal: boolean; vegetarian: boolean; spicy: boolean;
  ingredients: Ingredient[]; leadHours: number; // délai minimum de commande
  photo?: string; // uri / dataURL ; sinon visuel de marque
  emoji: string; active: boolean; demo?: boolean;
  /** Champs additifs (Passe 1). Les plats déjà enregistrés restent lisibles sans eux. */
  allergenStatus?: Partial<Record<Allergen, AllergenLevel>>;
  animalOrigin?: AnimalOrigin;
  provenance?: string;
  isBakery?: boolean;
  productionCountry?: string;
  conservation?: string;
  reheating?: string;
  portionLabel?: string;
};

export type Slot = {
  id: string; cookId: string; date: string; from: string; to: string;
  modes: FulfilMode[]; capacity: number; // portions max sur le créneau
  dishIds: string[]; // vide = tous les plats actifs
  demo?: boolean;
};

export type OrderStatus = 'awaiting_payment' | 'payment_failed' | 'requested' | 'accepted' | 'refused' | 'preparing' | 'ready' | 'completed' | 'cancelled';
export type OrderLine = { dishId: string; title: string; qty: number; unitPrice: number };
export type Order = {
  id: string; number: string; side: 'buyer' | 'cook'; // commande passée (acheteur) ou reçue (ma cuisine)
  cookId: string; buyerName: string; lines: OrderLine[];
  slotId: string; slotDate: string; slotFrom: string; slotTo: string;
  mode: FulfilMode; address?: string; note?: string;
  subtotal: number; commission: number; deliveryFee: number; total: number;
  status: OrderStatus; timeline: { status: OrderStatus; at: string; note?: string }[];
  payment: { method: 'stripe' | 'demo'; ref?: string; error?: string };
  refuseReason?: string; createdAt: string; demo?: boolean;
  /** Livraison par coursier. Absent sur les commandes déjà enregistrées. */
  delivery?: DeliveryRun;
};

export type VehicleType = 'foot' | 'bike' | 'scooter' | 'car';
export type CourierZone = 'lausanne' | 'prilly' | 'both';
export type DeliveryState = 'offered' | 'accepted' | 'picked_up' | 'en_route' | 'delivered';

export type DeliveryRun = {
  state: DeliveryState;
  courierId?: string;
  declinedBy: string[];
  pickupCode: string;
  proofCode: string;
  proofAt?: string;
};

/** Livreur. `validated` ne peut passer à vrai que par l’admin. */
export type Courier = {
  id: string;
  displayName: string;
  vehicle: VehicleType;
  zone: CourierZone;
  available: boolean;
  validated: boolean;
  isMe?: boolean;
  createdAt: string;
};

export type Review = { id: string; orderId: string; cookId: string; dishId?: string; rating: number; text: string; author: string; status: 'pending' | 'published' | 'rejected'; at: string; demo?: boolean };
export type Report = { id: string; target: 'dish' | 'cook' | 'order' | 'other'; targetId?: string; reason: string; text: string; at: string };

export const HYGIENE_CHECKLIST = [
  { key: 'hands', fr: 'Lavage des mains systématique, tenue propre, cheveux attachés', en: 'Hand washing, clean clothing, hair tied back' },
  { key: 'cold', fr: 'Chaîne du froid respectée (frigo ≤ 5 °C, vérifié)', en: 'Cold chain respected (fridge ≤ 5 °C, checked)' },
  { key: 'cooking', fr: 'Cuisson et réchauffage à cœur (≥ 70 °C)', en: 'Thorough cooking and reheating (≥ 70 °C core)' },
  { key: 'separation', fr: 'Séparation cru / cuit, planches et ustensiles dédiés', en: 'Raw / cooked separation, dedicated boards and tools' },
  { key: 'allergens', fr: 'Allergènes déclarés pour chaque plat, contaminations croisées signalées', en: 'Allergens declared for every dish, cross-contamination flagged' },
  { key: 'packaging', fr: 'Emballages propres, fermés et étiquetés (plat, date, allergènes)', en: 'Clean, sealed, labelled packaging (dish, date, allergens)' },
  { key: 'traceability', fr: 'Tickets d’achat des ingrédients conservés 30 jours', en: 'Ingredient receipts kept for 30 days' },
  { key: 'health', fr: 'Je ne cuisine pas en cas de maladie contagieuse', en: 'I do not cook when contagiously ill' },
] as const;

export const ORDER_STEPS: OrderStatus[] = ['requested', 'accepted', 'preparing', 'ready', 'completed'];
