/**
 * Règles pures du hub CRM et du journal.
 * Bissabi Drinks - BA n’est pas assujettie à la TVA (Mohamed, 2026-11-28) :
 * les champs TVA restent nuls et ne sont pas envoyés quand ils écraseraient une valeur future.
 */

export const ENTITY_CODE = 'bissabi_drinks_ba';
export const SOURCE_CHANNEL = 'hmf';

export type PartnerRole = 'buyer' | 'cook' | 'caterer' | 'courier';
export type LedgerKind = 'order_capture' | 'platform_commission' | 'stripe_fee' | 'cook_payout' | 'refund' | 'delivery_fee';

const ROLE_ORDER = ['buyer', 'cook', 'caterer', 'courier'] as const;

export type IncomingPartner = {
  externalId: string;
  displayName?: string | null;
  email?: string | null;
  phone?: string | null;
  roles: string[];
};

export type ExistingPartner = {
  id: string;
  externalId: string;
  displayName?: string | null;
  emailNormalized?: string | null;
  phoneNormalized?: string | null;
  roles?: string[] | null;
};

export type MergeProposal = {
  entity_code: string;
  source_channel: string;
  incoming_external_id: string;
  existing_partner_id: string;
  match_on: 'email' | 'phone';
  normalized_value: string;
  status: 'open';
};

export function normalizeEmail(value: string | null | undefined): string | null {
  if (value == null) return null;
  const email = value.trim().toLowerCase();
  if (!email) return null;
  const parts = email.split('@');
  if (parts.length !== 2) return null;
  const [local, domain] = parts;
  if (!local || !domain || domain.startsWith('.') || domain.endsWith('.') || !domain.includes('.')) return null;
  return email;
}

/** E.164. Un numéro suisse national (0…) devient +41. Un texte trop court reste nul. */
export function normalizePhone(value: string | null | undefined): string | null {
  if (value == null) return null;
  const compact = value.trim().replace(/[\s()./-]/g, '');
  if (!compact) return null;
  let body = compact;
  if (body.startsWith('00')) body = `+${body.slice(2)}`;
  if (body.startsWith('+')) {
    const rest = body.slice(1).replace(/\D/g, '');
    if (rest.length < 8 || rest.length > 15) return null;
    return `+${rest}`;
  }
  const national = body.replace(/\D/g, '');
  if (!national) return null;
  if (national.startsWith('0')) {
    const rest = national.slice(1);
    if (rest.length < 8 || rest.length > 12) return null;
    return `+41${rest}`;
  }
  if (national.length < 8 || national.length > 15) return null;
  return `+${national}`;
}

export function mergeRoles(current: readonly string[] | null | undefined, incoming: readonly string[]): string[] {
  const set = new Set([...(current ?? []), ...incoming]);
  return ROLE_ORDER.filter((role) => set.has(role));
}

export function collectRoles(input: {
  accountRole?: string | null;
  userRoles?: readonly string[] | null;
  kitchenKind?: string | null;
  hasCook?: boolean;
  hasCourier?: boolean;
}): string[] {
  const set = new Set<string>();
  for (const role of [input.accountRole, ...(input.userRoles ?? [])]) {
    if (role === 'client' || role === 'buyer') set.add('buyer');
    if (role === 'cook') set.add('cook');
    if (role === 'traiteur' || role === 'caterer') set.add('caterer');
    if (role === 'courier') set.add('courier');
  }
  if (input.kitchenKind === 'caterer') set.add('caterer');
  else if (input.hasCook) set.add('cook');
  if (input.hasCourier) set.add('courier');
  return ROLE_ORDER.filter((role) => set.has(role));
}

export function contactRoles(roles: readonly string[]): string[] {
  const set = new Set(roles);
  if (set.has('cook') || set.has('caterer')) set.add('seller');
  return ['buyer', 'seller', 'cook', 'caterer', 'courier'].filter((role) => set.has(role));
}

export function foodKind(roles: readonly string[]): 'buyer' | 'seller' | 'courier' {
  if (roles.includes('seller') || roles.includes('cook') || roles.includes('caterer')) return 'seller';
  if (roles.includes('courier') && !roles.includes('buyer')) return 'courier';
  return 'buyer';
}

export function sellerTableKind(roles: readonly string[]): 'home' | 'caterer' | null {
  if (roles.includes('caterer')) return 'caterer';
  if (roles.includes('cook') || roles.includes('seller')) return 'home';
  return null;
}

export function omitNulls<T>(values: Record<string, T | null | undefined>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [key, value] of Object.entries(values)) {
    if (value !== null && value !== undefined && value !== '') out[key] = value;
  }
  return out;
}

/** Un champ CRM déjà rempli n’est pas remplacé par vide. Les rôles s’ajoutent. */
export function preserveCrmFields(
  current: { displayName?: string | null; email?: string | null; phone?: string | null; roles?: string[] | null },
  incoming: IncomingPartner,
): { displayName: string | null; email: string | null; phone: string | null; roles: string[] } {
  const email = normalizeEmail(incoming.email) ?? normalizeEmail(current.email);
  const phone = normalizePhone(incoming.phone) ?? normalizePhone(current.phone);
  const name = incoming.displayName?.trim() || current.displayName?.trim() || null;
  return { displayName: name, email, phone, roles: mergeRoles(current.roles, incoming.roles) };
}

export function planPartnerSync(incoming: IncomingPartner, existing: readonly ExistingPartner[]): {
  upsert: Record<string, string | string[]>;
  proposals: MergeProposal[];
} {
  const email = normalizeEmail(incoming.email);
  const phone = normalizePhone(incoming.phone);
  const self = existing.find((partner) => partner.externalId === incoming.externalId);
  const roles = mergeRoles(self?.roles, incoming.roles);
  const proposals: MergeProposal[] = [];
  for (const partner of existing) {
    if (!partner.id || partner.externalId === incoming.externalId) continue;
    if (email && partner.emailNormalized === email) {
      proposals.push({
        entity_code: ENTITY_CODE,
        source_channel: SOURCE_CHANNEL,
        incoming_external_id: incoming.externalId,
        existing_partner_id: partner.id,
        match_on: 'email',
        normalized_value: email,
        status: 'open',
      });
    }
    if (phone && partner.phoneNormalized === phone) {
      proposals.push({
        entity_code: ENTITY_CODE,
        source_channel: SOURCE_CHANNEL,
        incoming_external_id: incoming.externalId,
        existing_partner_id: partner.id,
        match_on: 'phone',
        normalized_value: phone,
        status: 'open',
      });
    }
  }
  const upsert = omitNulls({
    external_id: incoming.externalId,
    entity_code: ENTITY_CODE,
    source_channel: SOURCE_CHANNEL,
    display_name: incoming.displayName?.trim() || null,
    email,
    email_normalized: email,
    phone,
    phone_normalized: phone,
    roles: roles.length > 0 ? roles : null,
  });
  return { upsert, proposals };
}

export function cookPayoutCents(subtotalCents: number, platformFeeCents: number): number {
  if (!Number.isInteger(subtotalCents) || !Number.isInteger(platformFeeCents)) return 0;
  return Math.max(0, subtotalCents - platformFeeCents);
}

export function orderFinancialValues(input: {
  externalId: string;
  status: 'paid' | 'refunded';
  subtotalCents: number;
  deliveryCents: number;
  platformFeeCents: number;
  totalCents: number;
  buyerExternalId: string;
  sellerExternalId: string;
  stripePaymentIntentId?: string | null;
  stripeTransferId?: string | null;
  refundId?: string | null;
}): Record<string, string | number> {
  return omitNulls({
    external_id: input.externalId,
    status: input.status,
    currency: 'CHF',
    buyer_external_id: input.buyerExternalId,
    seller_external_id: input.sellerExternalId,
    subtotal_cents: input.subtotalCents,
    delivery_cents: input.deliveryCents,
    platform_fee_cents: input.platformFeeCents,
    commission_cents: input.platformFeeCents,
    cook_payout_cents: cookPayoutCents(input.subtotalCents, input.platformFeeCents),
    total_cents: input.totalCents,
    entity_code: ENTITY_CODE,
    source_channel: SOURCE_CHANNEL,
    stripe_payment_intent_id: input.stripePaymentIntentId ?? null,
    stripe_transfer_id: input.stripeTransferId ?? null,
    refund_id: input.refundId ?? null,
    vat_cents: null,
    vat_rate_bps: null,
  });
}

export type LedgerEntry = {
  entryKey: string;
  entityCode: typeof ENTITY_CODE;
  sourceChannel: typeof SOURCE_CHANNEL;
  orderId: string;
  entryKind: LedgerKind;
  amountCents: number;
  currency: 'CHF';
  vatCents: null;
  vatRateBps: null;
  buyerId: string | null;
  sellerId: string | null;
  courierId: string | null;
  stripePaymentIntentId: string | null;
  stripeTransferId: string | null;
  stripeBalanceTransactionId: string | null;
  refundId: string | null;
};

function ledgerKey(orderId: string, kind: LedgerKind, suffix?: string): string {
  const base = `${SOURCE_CHANNEL}:${ENTITY_CODE}:${orderId}:${kind}`;
  return suffix ? `${base}:${suffix}` : base;
}

function whole(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;
}

export function ledgerEntries(input: {
  orderId: string;
  subtotalCents: number;
  deliveryCents: number;
  platformFeeCents: number;
  totalCents: number;
  buyerId?: string | null;
  sellerId?: string | null;
  courierId?: string | null;
  stripePaymentIntentId?: string | null;
  stripeTransferId?: string | null;
  stripeFeeCents?: number | null;
  stripeBalanceTransactionId?: string | null;
  refundId?: string | null;
  refundCents?: number | null;
}): LedgerEntry[] {
  const shared: Omit<LedgerEntry, 'entryKey' | 'entryKind' | 'amountCents'> = {
    entityCode: ENTITY_CODE,
    sourceChannel: SOURCE_CHANNEL,
    orderId: input.orderId,
    currency: 'CHF',
    vatCents: null,
    vatRateBps: null,
    buyerId: input.buyerId ?? null,
    sellerId: input.sellerId ?? null,
    courierId: input.courierId ?? null,
    stripePaymentIntentId: input.stripePaymentIntentId ?? null,
    stripeTransferId: input.stripeTransferId ?? null,
    stripeBalanceTransactionId: input.stripeBalanceTransactionId ?? null,
    refundId: null,
  };
  const rows: LedgerEntry[] = [];
  const push = (entryKind: LedgerKind, amountCents: number | null, suffix?: string, refundId?: string | null) => {
    if (amountCents === null) return;
    rows.push({ ...shared, entryKind, amountCents, entryKey: ledgerKey(input.orderId, entryKind, suffix), refundId: refundId ?? null });
  };
  push('order_capture', whole(input.totalCents));
  push('platform_commission', whole(input.platformFeeCents));
  push('cook_payout', whole(cookPayoutCents(input.subtotalCents, input.platformFeeCents)));
  const delivery = whole(input.deliveryCents);
  if (delivery !== null && delivery > 0) push('delivery_fee', delivery);
  const fee = whole(input.stripeFeeCents ?? null);
  if (fee !== null) push('stripe_fee', fee);
  const refund = whole(input.refundCents ?? null);
  if (input.refundId && refund !== null) push('refund', refund, input.refundId, input.refundId);
  return rows;
}

export function ledgerRow(entry: LedgerEntry): Record<string, string | number | null> {
  return {
    entry_key: entry.entryKey,
    entity_code: entry.entityCode,
    source_channel: entry.sourceChannel,
    order_id: entry.orderId,
    entry_kind: entry.entryKind,
    amount_cents: entry.amountCents,
    currency: entry.currency,
    vat_cents: entry.vatCents,
    vat_rate_bps: entry.vatRateBps,
    buyer_id: entry.buyerId,
    seller_id: entry.sellerId,
    courier_id: entry.courierId,
    stripe_payment_intent_id: entry.stripePaymentIntentId,
    stripe_transfer_id: entry.stripeTransferId,
    stripe_balance_transaction_id: entry.stripeBalanceTransactionId,
    refund_id: entry.refundId,
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function chargeOf(object: Record<string, unknown>): Record<string, unknown> | null {
  const charges = asRecord(object.charges);
  const data = charges?.data;
  if (!Array.isArray(data)) return null;
  return asRecord(data[0]);
}

function balanceOf(source: Record<string, unknown> | null): { id: string | null; fee: number | null } {
  if (!source) return { id: null, fee: null };
  const raw = source.balance_transaction;
  if (typeof raw === 'string' && raw) return { id: raw, fee: null };
  const record = asRecord(raw);
  if (!record) return { id: null, fee: null };
  const id = typeof record.id === 'string' ? record.id : null;
  const fee = typeof record.fee === 'number' && Number.isInteger(record.fee) && record.fee >= 0 ? record.fee : null;
  return { id, fee };
}

/** Frais Stripe seulement si `balance_transaction.fee` est un entier. Un identifiant seul ne suffit pas. */
export function readStripeFee(object: Record<string, unknown>): { feeCents: number; balanceTransactionId: string | null } | null {
  const direct = balanceOf(object);
  const nested = balanceOf(chargeOf(object));
  const fee = direct.fee ?? nested.fee;
  if (fee === null) return null;
  return { feeCents: fee, balanceTransactionId: direct.id ?? nested.id };
}

export function readStripeTransferId(object: Record<string, unknown>): string | null {
  if (typeof object.transfer === 'string' && object.transfer) return object.transfer;
  const charge = chargeOf(object);
  if (charge && typeof charge.transfer === 'string' && charge.transfer) return charge.transfer;
  return null;
}

export type RetentionOrder = {
  id: string;
  buyerId: string | null;
  sellerId: string | null;
  courierId: string | null;
  address: string | null;
  buyerName: string | null;
  email: string | null;
  phone: string | null;
};

export type RetentionLedger = {
  entryKey: string;
  orderId: string;
  entryKind: string;
  amountCents: number;
  currency: string;
  buyerId: string | null;
  sellerId: string | null;
  partyName: string | null;
  partyEmail: string | null;
  partyPhone: string | null;
};

export type RetentionPayment = { orderId: string; amountCents: number; status: string };

export type RetentionBooks = {
  orders: RetentionOrder[];
  ledger: RetentionLedger[];
  payments: RetentionPayment[];
};

function touches(userId: string, order: RetentionOrder): boolean {
  return order.buyerId === userId || order.sellerId === userId || order.courierId === userId;
}

/** Efface le texte personnel. Les lignes, les montants et les clés du journal restent. */
export function anonymizeForRetention(userId: string, books: RetentionBooks): RetentionBooks {
  const orderIds = new Set(books.orders.filter((order) => touches(userId, order)).map((order) => order.id));
  return {
    orders: books.orders.map((order) => orderIds.has(order.id)
      ? { ...order, address: null, buyerName: null, email: null, phone: null }
      : order),
    ledger: books.ledger.map((row) => orderIds.has(row.orderId) || row.buyerId === userId || row.sellerId === userId
      ? { ...row, partyName: null, partyEmail: null, partyPhone: null }
      : row),
    payments: books.payments.map((row) => ({ ...row })),
  };
}
