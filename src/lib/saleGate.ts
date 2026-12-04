import { checklistDone } from './cookutil';
import { ALLERGENS, HYGIENE_CHECKLIST, type AllergenLevel, type Dish, type OfcoStatus } from './model';

const LEVELS = new Set<AllergenLevel>(['present', 'traces', 'absent']);

/** Les 14 allergènes UE/CH ont chacun Présent, Traces ou Absent. Rien n'est inventé. */
export function allergenDeclarationComplete(dish: Pick<Dish, 'allergenStatus'>): boolean {
  const status = dish.allergenStatus;
  if (!status) return false;
  return ALLERGENS.every((a) => LEVELS.has(status[a.key] as AllergenLevel));
}

export function hygieneReady(cook: { checklist?: Record<string, boolean> } | null | undefined): boolean {
  if (!cook?.checklist) return false;
  return checklistDone({ checklist: cook.checklist });
}

export type SaleBlock = 'inactive' | 'allergens' | 'hygiene';

/** Un plat incomplet reste en mémoire. Il n'est ni listé ni vendu. */
export function saleBlock(
  dish: Pick<Dish, 'active' | 'allergenStatus'>,
  cook: { checklist?: Record<string, boolean> } | null | undefined,
): SaleBlock | null {
  if (!dish.active) return 'inactive';
  if (!allergenDeclarationComplete(dish)) return 'allergens';
  if (!hygieneReady(cook)) return 'hygiene';
  return null;
}

/** Badge « Annonce OFCO (VD) » seulement après validation admin. Jamais pour pending ou absent. */
export function ofcoBadgeVisible(status: OfcoStatus | null | undefined): boolean {
  return status === 'ofco_verified';
}

export type OfcoBadge = 'verified' | 'review';

/** verified = admin. review = dossier déposé, pas encore validé. none = pas de badge. */
export function ofcoBadge(status: OfcoStatus | null | undefined): OfcoBadge | null {
  if (status === 'ofco_verified') return 'verified';
  if (status === 'pending' || status === 'identity_verified') return 'review';
  return null;
}

/** Publication : les 14 allergènes et les 8 points d’hygiène. Rien n’est réécrit tout seul. */
export function publishGuard(
  dish: Pick<Dish, 'allergenStatus'>,
  cook: { checklist?: Record<string, boolean> } | null | undefined,
): 'allergens' | 'hygiene' | null {
  if (ALLERGENS.length !== 14 || !allergenDeclarationComplete(dish)) return 'allergens';
  if (HYGIENE_CHECKLIST.length !== 8 || !hygieneReady(cook)) return 'hygiene';
  return null;
}
