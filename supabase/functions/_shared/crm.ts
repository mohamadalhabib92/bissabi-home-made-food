import type { EdgeEnv } from './env.ts';
import { restGet } from './db.ts';
import {
  ENTITY_CODE,
  SOURCE_CHANNEL,
  collectRoles,
  contactRoles,
  foodKind,
  normalizeEmail,
  normalizePhone,
  orderFinancialValues,
  planPartnerSync,
  sellerTableKind,
  type ExistingPartner,
  type IncomingPartner,
} from './hub.ts';

export const CRM_SCHEMA = 'bissabi_food';
export const ERP_SCHEMA = 'bissabi_erp';

export type CrmValue = string | number | null | string[];
export type CrmTable = 'contacts' | 'sellers' | 'orders' | 'partners' | 'partner_merge_proposals';
export type CrmRow = { table: CrmTable; schema?: typeof CRM_SCHEMA | typeof ERP_SCHEMA; values: Record<string, CrmValue> };

export const personId = (id: string) => `bissabi-food:user:${id}`;
const orderExternal = (id: string) => `bissabi-food:order:${id}`;

/** Seuls `orderId` ou `userId`. Tout autre champ, même avec la clé service, est refusé. */
export function crmSyncTarget(body: unknown): { kind: 'order'; orderId: string } | { kind: 'user'; userId: string } | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const entries = Object.entries(body as Record<string, unknown>);
  if (entries.length !== 1) return null;
  const [key, value] = entries[0];
  if (typeof value !== 'string' || value.trim() === '') return null;
  if (key === 'orderId') return { kind: 'order', orderId: value.trim() };
  if (key === 'userId') return { kind: 'user', userId: value.trim() };
  return null;
}

type PaymentRow = {
  order_id: string;
  buyer_id: string;
  seller_id: string;
  seller_kind: string | null;
  status: 'paid' | 'refunded';
  subtotal_cents: number;
  commission_cents: number;
  total_cents: number;
  delivery_cents?: number | null;
  stripe_payment_intent_id?: string | null;
  stripe_transfer_id?: string | null;
  refund_id?: string | null;
  buyer_email?: string | null;
  buyer_phone?: string | null;
  seller_email?: string | null;
  seller_phone?: string | null;
  courier_id?: string | null;
};

/** N’envoie pas les champs vides : un upsert ne doit pas effacer un nom déjà en CRM. */
export function withoutNulls(values: Record<string, CrmValue>): Record<string, Exclude<CrmValue, null>> {
  const out: Record<string, Exclude<CrmValue, null>> = {};
  for (const [key, value] of Object.entries(values)) {
    if (value !== null && value !== '') out[key] = value;
  }
  return out;
}

function partnerRow(person: IncomingPartner): CrmRow {
  return { table: 'partners', schema: ERP_SCHEMA, values: planPartnerSync(person, []).upsert };
}

function contactRow(externalId: string, roles: string[], extra: Record<string, CrmValue> = {}): CrmRow {
  const listed = contactRoles(roles);
  return {
    table: 'contacts',
    schema: CRM_SCHEMA,
    values: withoutNulls({
      external_id: externalId,
      kind: foodKind(listed),
      roles: listed,
      entity_code: ENTITY_CODE,
      source_channel: SOURCE_CHANNEL,
      ...extra,
    }),
  };
}

export function rowsFromPayment(row: PaymentRow): CrmRow[] {
  const buyer = personId(row.buyer_id);
  const seller = personId(row.seller_id);
  const sellerRole = row.seller_kind === 'caterer' ? 'caterer' : 'cook';
  const delivery = Number.isInteger(row.delivery_cents) ? Number(row.delivery_cents) : 0;
  const rows: CrmRow[] = [
    contactRow(buyer, ['buyer'], { email: normalizeEmail(row.buyer_email), phone: normalizePhone(row.buyer_phone) }),
    contactRow(seller, [sellerRole], { email: normalizeEmail(row.seller_email), phone: normalizePhone(row.seller_phone) }),
    {
      table: 'sellers',
      schema: CRM_SCHEMA,
      values: { external_id: seller, kind: row.seller_kind === 'caterer' ? 'caterer' : 'home' },
    },
    {
      table: 'orders',
      schema: CRM_SCHEMA,
      values: orderFinancialValues({
        externalId: orderExternal(row.order_id),
        status: row.status,
        subtotalCents: row.subtotal_cents,
        deliveryCents: delivery,
        platformFeeCents: row.commission_cents,
        totalCents: row.total_cents,
        buyerExternalId: buyer,
        sellerExternalId: seller,
        stripePaymentIntentId: row.stripe_payment_intent_id,
        stripeTransferId: row.stripe_transfer_id,
        refundId: row.refund_id,
      }),
    },
    partnerRow({ externalId: buyer, email: row.buyer_email, phone: row.buyer_phone, roles: ['buyer'] }),
    partnerRow({ externalId: seller, email: row.seller_email, phone: row.seller_phone, roles: [sellerRole] }),
  ];
  if (row.courier_id) {
    const courier = personId(row.courier_id);
    rows.push(contactRow(courier, ['courier']));
    rows.push(partnerRow({ externalId: courier, roles: ['courier'] }));
  }
  return rows;
}

async function authContact(env: EdgeEnv, userId: string, fetchImpl: typeof fetch): Promise<{ email: string | null; phone: string | null }> {
  if (!env.supabaseUrl || !env.serviceKey) return { email: null, phone: null };
  const response = await fetchImpl(`${env.supabaseUrl.replace(/\/$/, '')}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
    headers: { Authorization: `Bearer ${env.serviceKey}`, apikey: env.serviceKey },
  });
  if (!response.ok) return { email: null, phone: null };
  const body = await response.json().catch(() => ({})) as { email?: string | null; phone?: string | null };
  return {
    email: typeof body.email === 'string' ? body.email : null,
    phone: typeof body.phone === 'string' ? body.phone : null,
  };
}

export async function loadOrderRows(env: EdgeEnv, orderId: string, fetchImpl: typeof fetch): Promise<CrmRow[] | null> {
  if (!env.supabaseUrl || !env.serviceKey) return null;
  const id = encodeURIComponent(orderId);
  const rows = await restGet<PaymentRow>(env.supabaseUrl, env.serviceKey, `order_payments?order_id=eq.${id}&select=order_id,buyer_id,seller_id,seller_kind,status,subtotal_cents,commission_cents,total_cents,delivery_cents,stripe_payment_intent_id`, fetchImpl);
  if (!rows || rows.length === 0) return null;
  const payment = rows[0];
  const [refunds, transfers, jobs, buyer, seller] = await Promise.all([
    restGet<{ refund_id: string }>(env.supabaseUrl, env.serviceKey, `refunds?order_id=eq.${id}&select=refund_id&order=created_at.desc&limit=1`, fetchImpl),
    restGet<{ stripe_transfer_id: string | null }>(env.supabaseUrl, env.serviceKey, `accounting_ledger?order_id=eq.${id}&entry_kind=eq.cook_payout&select=stripe_transfer_id&limit=1`, fetchImpl),
    restGet<{ courier_user_id: string | null }>(env.supabaseUrl, env.serviceKey, `courier_jobs?order_id=eq.${id}&select=courier_user_id&limit=1`, fetchImpl),
    authContact(env, payment.buyer_id, fetchImpl),
    authContact(env, payment.seller_id, fetchImpl),
  ]);
  payment.refund_id = refunds?.[0]?.refund_id ?? null;
  payment.stripe_transfer_id = transfers?.find((row) => row.stripe_transfer_id)?.stripe_transfer_id ?? null;
  payment.buyer_email = buyer.email;
  payment.buyer_phone = buyer.phone;
  payment.seller_email = seller.email;
  payment.seller_phone = seller.phone;
  payment.courier_id = jobs?.find((row) => row.courier_user_id)?.courier_user_id ?? null;
  return rowsFromPayment(payment);
}

type Profile = { display_name: string | null };
type Account = { role: string };
type Cook = { id: string; display_name: string };
type Kitchen = { kind: string };
type Courier = { display_name: string };
type RoleRow = { role: string };

export function rowsForUser(input: {
  userId: string;
  displayName?: string | null;
  email?: string | null;
  phone?: string | null;
  roles: string[];
}): CrmRow[] | null {
  if (input.roles.length === 0) return null;
  const external = personId(input.userId);
  const email = normalizeEmail(input.email);
  const phone = normalizePhone(input.phone);
  const name = input.displayName?.trim() || null;
  const rows: CrmRow[] = [
    contactRow(external, input.roles, { display_name: name, email, phone }),
    partnerRow({ externalId: external, displayName: name, email: input.email, phone: input.phone, roles: input.roles }),
  ];
  const kind = sellerTableKind(input.roles);
  if (kind) rows.splice(1, 0, { table: 'sellers', schema: CRM_SCHEMA, values: withoutNulls({ external_id: external, kind, display_name: name }) });
  return rows;
}

export async function loadUserRows(env: EdgeEnv, userId: string, fetchImpl: typeof fetch): Promise<CrmRow[] | 'skip' | null> {
  if (!env.supabaseUrl || !env.serviceKey) return null;
  const id = encodeURIComponent(userId);
  const [accounts, profiles, cooks, couriers, roleRows, auth] = await Promise.all([
    restGet<Account>(env.supabaseUrl, env.serviceKey, `account_profiles?user_id=eq.${id}&select=role`, fetchImpl),
    restGet<Profile>(env.supabaseUrl, env.serviceKey, `profiles?id=eq.${id}&select=display_name`, fetchImpl),
    restGet<Cook>(env.supabaseUrl, env.serviceKey, `cooks?user_id=eq.${id}&select=id,display_name`, fetchImpl),
    restGet<Courier>(env.supabaseUrl, env.serviceKey, `couriers_directory?user_id=eq.${id}&select=display_name`, fetchImpl),
    restGet<RoleRow>(env.supabaseUrl, env.serviceKey, `user_roles?user_id=eq.${id}&select=role`, fetchImpl),
    authContact(env, userId, fetchImpl),
  ]);
  if (!accounts || !profiles || !cooks || !couriers || !roleRows) return null;
  const cook = cooks[0];
  let kitchenKind: string | null = null;
  if (cook) {
    const kitchens = await restGet<Kitchen>(env.supabaseUrl, env.serviceKey, `kitchens?cook_id=eq.${encodeURIComponent(cook.id)}&select=kind`, fetchImpl);
    if (!kitchens) return null;
    kitchenKind = kitchens[0]?.kind ?? null;
  }
  const roles = collectRoles({
    accountRole: accounts[0]?.role,
    userRoles: roleRows.map((row) => row.role),
    kitchenKind,
    hasCook: !!cook,
    hasCourier: couriers.length > 0,
  });
  if (roles.length === 0 && !profiles[0] && !cook) return null;
  const name = cook?.display_name ?? couriers[0]?.display_name ?? profiles[0]?.display_name ?? null;
  return rowsForUser({
    userId,
    displayName: name,
    email: auth.email,
    phone: auth.phone,
    roles: roles.length > 0 ? roles : ['buyer'],
  });
}

function rowSchema(row: CrmRow): string {
  if (row.schema) return row.schema;
  return row.table === 'partners' || row.table === 'partner_merge_proposals' ? ERP_SCHEMA : CRM_SCHEMA;
}

function crmHeaders(key: string, schema: string, extra?: Record<string, string>): Record<string, string> {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Accept-Profile': schema,
    'Content-Profile': schema,
    ...extra,
  };
}

async function readJsonArray(response: Response): Promise<Record<string, unknown>[]> {
  if (!response.ok) return [];
  const body = await response.json().catch(() => []) as unknown;
  return Array.isArray(body) ? body.filter((row) => row && typeof row === 'object') as Record<string, unknown>[] : [];
}

async function lookupPartners(env: EdgeEnv, email: string | null, phone: string | null, fetchImpl: typeof fetch): Promise<ExistingPartner[] | 'error'> {
  if (!email && !phone) return [];
  const parts: string[] = [];
  if (email) parts.push(`email_normalized.eq.${encodeURIComponent(email)}`);
  if (phone) parts.push(`phone_normalized.eq.${encodeURIComponent(phone)}`);
  const response = await fetchImpl(`${env.crmUrl!.replace(/\/$/, '')}/rest/v1/partners?or=(${parts.join(',')})&select=id,external_id,email_normalized,phone_normalized,roles,display_name`, {
    headers: crmHeaders(env.crmKey!, ERP_SCHEMA),
  });
  if (!response.ok) return 'error';
  const rows = await readJsonArray(response);
  return rows.map((row) => ({
    id: typeof row.id === 'string' ? row.id : '',
    externalId: typeof row.external_id === 'string' ? row.external_id : '',
    displayName: typeof row.display_name === 'string' ? row.display_name : null,
    emailNormalized: typeof row.email_normalized === 'string' ? row.email_normalized : null,
    phoneNormalized: typeof row.phone_normalized === 'string' ? row.phone_normalized : null,
    roles: Array.isArray(row.roles) ? row.roles.filter((role): role is string => typeof role === 'string') : [],
  }));
}

export async function pushCrmRows(env: EdgeEnv, rows: CrmRow[], fetchImpl: typeof fetch): Promise<{ ok: true; skipped: boolean } | { ok: false; status: number }> {
  if (!env.crmUrl || !env.crmKey) return { ok: true, skipped: true };
  const base = env.crmUrl.replace(/\/$/, '');
  for (const row of rows) {
    const schema = rowSchema(row);
    if ((row.table === 'contacts' || row.table === 'partners') && Array.isArray(row.values.roles)) {
      const current = await fetchImpl(`${base}/rest/v1/${row.table}?external_id=eq.${encodeURIComponent(String(row.values.external_id))}&select=roles`, {
        headers: crmHeaders(env.crmKey, schema),
      });
      const found = await readJsonArray(current);
      const previous = Array.isArray(found[0]?.roles) ? found[0].roles.filter((role): role is string => typeof role === 'string') : [];
      const roles = [...new Set([...previous, ...row.values.roles])];
      row.values.roles = roles;
      if (row.table === 'contacts') {
        if (roles.includes('seller') || roles.includes('cook') || roles.includes('caterer')) row.values.kind = 'seller';
        else if (roles.includes('courier') && !roles.includes('buyer')) row.values.kind = 'courier';
        else if (roles.includes('buyer')) row.values.kind = 'buyer';
      }
    }
    if (row.table === 'partners') {
      const email = normalizeEmail(typeof row.values.email === 'string' ? row.values.email : null);
      const phone = normalizePhone(typeof row.values.phone === 'string' ? row.values.phone : null);
      const known = await lookupPartners(env, email, phone, fetchImpl);
      if (known === 'error') return { ok: false, status: 502 };
      const planned = planPartnerSync({
        externalId: String(row.values.external_id),
        displayName: typeof row.values.display_name === 'string' ? row.values.display_name : null,
        email,
        phone,
        roles: Array.isArray(row.values.roles) ? row.values.roles.filter((role): role is string => typeof role === 'string') : [],
      }, known);
      for (const proposal of planned.proposals) {
        const saved = await fetchImpl(`${base}/rest/v1/partner_merge_proposals?on_conflict=incoming_external_id,existing_partner_id,match_on`, {
          method: 'POST',
          headers: crmHeaders(env.crmKey, ERP_SCHEMA, { 'content-type': 'application/json', Prefer: 'resolution=ignore-duplicates' }),
          body: JSON.stringify(proposal),
        });
        if (!saved.ok) return { ok: false, status: saved.status };
      }
      row.values = planned.upsert;
    }
    const conflict = row.table === 'partner_merge_proposals'
      ? 'incoming_external_id,existing_partner_id,match_on'
      : 'external_id';
    const response = await fetchImpl(`${base}/rest/v1/${row.table}?on_conflict=${conflict}`, {
      method: 'POST',
      headers: crmHeaders(env.crmKey, schema, {
        'content-type': 'application/json',
        Prefer: row.table === 'partner_merge_proposals' ? 'resolution=ignore-duplicates' : 'resolution=merge-duplicates',
      }),
      body: JSON.stringify(withoutNulls(row.values)),
    });
    if (!response.ok) return { ok: false, status: response.status };
  }
  return { ok: true, skipped: false };
}
