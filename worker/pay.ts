// Client payments through Stripe. No SDK: plain REST calls with the secret key from `wrangler secret put`.
//   GET  /api/pay/status    -> { ready, mode }            (page decides whether to show pay buttons)
//   POST /api/pay/checkout  -> { url }                    (deposit = one-time, care = monthly subscription)
//   POST /api/pay/invoice   -> { url } | { paid: true }   (look up a Stripe invoice by number + email)
//   POST /api/stripe/webhook                              (signed events -> Nexus CRM activity)
// Amounts come from src/data/config.ts, never from the browser, so a visitor can't change what they pay.

import type { Env } from './env';
import { payments, tiers, type TierId } from '../src/data/config';
import { toNexus } from './lead';

const STRIPE = 'https://api.stripe.com/v1';
const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const isEmail = (s: unknown): s is string => typeof s === 'string' && s.length < 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const clip = (s: unknown, n = 80) => (typeof s === 'string' ? s.trim().slice(0, n) : '');
const ready = (env: Env) => payments.enabled && !!env.STRIPE_SECRET_KEY;

// Stripe wants form encoding with bracketed keys: line_items[0][price_data][currency]=usd
function form(obj: Record<string, unknown>, prefix = '', out = new URLSearchParams()): URLSearchParams {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null || v === '') continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') form(v as Record<string, unknown>, key, out);
    else out.append(key, String(v));
  }
  return out;
}

async function stripe(env: Env, path: string, init: { method?: 'GET' | 'POST'; body?: Record<string, unknown>; idem?: string } = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch(`${STRIPE}${path}`, {
      method: init.method ?? 'GET', signal: ctl.signal,
      headers: {
        Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        ...(init.idem ? { 'Idempotency-Key': init.idem } : {}),
      },
      body: init.body ? form(init.body).toString() : undefined,
    });
    const data = (await r.json()) as Record<string, any>;
    if (!r.ok) throw new Error(`stripe ${r.status} ${data?.error?.message ?? ''}`);
    return data;
  } finally { clearTimeout(t); }
}

async function readBody(req: Request): Promise<Record<string, any> | null> {
  const raw = await req.text();
  if (raw.length > 4000) return null;
  try { return JSON.parse(raw || '{}'); } catch { return null; }
}

export async function handlePay(req: Request, env: Env, pathname: string): Promise<Response> {
  if (pathname === '/api/pay/status') {
    const key = env.STRIPE_SECRET_KEY ?? '';
    return json(200, { ready: ready(env), mode: key.startsWith('sk_live') ? 'live' : 'test' });
  }
  if (req.method !== 'POST') return json(405, { ok: false, error: 'method_not_allowed' });
  if (!ready(env)) return json(503, { ok: false, error: 'payments_not_ready' });
  const b = await readBody(req);
  if (!b) return json(400, { ok: false, error: 'bad_json' });

  if (pathname === '/api/pay/checkout') {
    const name = clip(b.name), business = clip(b.business), email = clip(b.email, 200).toLowerCase();
    if (!name || !business || !isEmail(email)) return json(422, { ok: false, error: 'invalid_contact' });
    const origin = new URL(req.url).origin;
    const meta = { source: 'dedevanddesign.com/pay', kind: '', tier: '', name, business };
    let body: Record<string, unknown>;
    if (b.kind === 'deposit') {
      const tier = (b.tier in tiers ? b.tier : '') as TierId | '';
      const amount = tier ? payments.deposits[tier] : null;
      if (!tier || !amount) return json(422, { ok: false, error: 'no_deposit_for_tier' });
      Object.assign(meta, { kind: 'deposit', tier });
      body = {
        mode: 'payment', customer_email: email, customer_creation: 'always',
        line_items: { 0: { quantity: 1, price_data: { currency: 'usd', unit_amount: amount * 100, product_data: { name: `Website build deposit: ${tiers[tier].name}`, description: `Reserves your ${tiers[tier].name} build slot with Delaware Dev & Design.` } } } },
        payment_intent_data: { description: `${tiers[tier].name} deposit: ${business}`, metadata: meta },
      };
    } else if (b.kind === 'care') {
      if (!payments.careMonthly) return json(422, { ok: false, error: 'no_care_plan' });
      Object.assign(meta, { kind: 'care' });
      body = {
        mode: 'subscription', customer_email: email,
        line_items: { 0: { quantity: 1, price_data: { currency: 'usd', unit_amount: payments.careMonthly * 100, recurring: { interval: 'month' }, product_data: { name: 'Website care plan', description: 'Hosting, updates and small edits. Month to month.' } } } },
        subscription_data: { description: `Care plan: ${business}`, metadata: meta },
      };
    } else return json(422, { ok: false, error: 'bad_kind' });
    Object.assign(body, {
      metadata: meta,
      success_url: `${origin}/pay?status=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/pay?status=cancelled`,
      billing_address_collection: 'auto', allow_promotion_codes: 'true',
    });
    try {
      const s = await stripe(env, '/checkout/sessions', { method: 'POST', body });
      return json(200, { ok: true, url: s.url });
    } catch (err) {
      console.error('[pay] checkout failed', String(err));
      return json(502, { ok: false, error: 'stripe_error' });
    }
  }

  if (pathname === '/api/pay/invoice') {
    const number = clip(b.number, 40).toUpperCase(), email = clip(b.email, 200).toLowerCase();
    // One generic answer for "no such invoice" and "wrong email" so invoice numbers can't be probed.
    const notFound = json(404, { ok: false, error: 'not_found' });
    if (!/^[A-Z0-9-]{4,40}$/.test(number) || !isEmail(email)) return notFound;
    try {
      const q = encodeURIComponent(`number:"${number}"`);
      const res = await stripe(env, `/invoices/search?query=${q}&limit=1`);
      const inv = res.data?.[0];
      if (!inv || String(inv.customer_email ?? '').toLowerCase() !== email) return notFound;
      if (inv.status === 'paid') return json(200, { ok: true, paid: true });
      if (inv.status !== 'open' || !inv.hosted_invoice_url) return notFound;
      return json(200, { ok: true, url: inv.hosted_invoice_url });
    } catch (err) {
      console.error('[pay] invoice lookup failed', String(err));
      return json(502, { ok: false, error: 'stripe_error' });
    }
  }
  return json(404, { ok: false, error: 'not_found' });
}

// ---------- webhook ----------
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('');
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function verify(raw: string, header: string, secret: string, toleranceSec = 300): Promise<boolean> {
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=') as [string, string]));
  const t = Number(parts.t);
  const sigs = header.split(',').filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - t) > toleranceSec) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${raw}`)));
  return sigs.some((s) => safeEqual(s, mac));
}

const usd = (cents: number) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;

export async function handleStripeWebhook(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'POST') return json(405, { ok: false });
  if (!env.STRIPE_WEBHOOK_SECRET) return json(503, { ok: false, error: 'not_configured' });
  const raw = await req.text();
  if (!(await verify(raw, req.headers.get('stripe-signature') ?? '', env.STRIPE_WEBHOOK_SECRET))) return json(400, { ok: false, error: 'bad_signature' });
  const evt = JSON.parse(raw) as { id: string; type: string; data: { object: Record<string, any> } };
  const o = evt.data.object;

  let lead: Record<string, unknown> | null = null;
  if (evt.type === 'checkout.session.completed' && o.payment_status !== 'unpaid') {
    const m = o.metadata ?? {};
    const what = m.kind === 'care' ? 'Care plan started' : `${m.tier ? tiers[m.tier as TierId]?.name ?? m.tier : ''} deposit paid`.trim();
    lead = {
      name: m.name || o.customer_details?.name || 'Client', business: m.business || o.customer_details?.name || 'Client',
      email: o.customer_details?.email || o.customer_email,
      note: `${what}: ${usd(o.amount_total ?? 0)} via Stripe (${o.id}).`, tier: m.tier || '',
    };
  } else if (evt.type === 'invoice.paid') {
    lead = {
      name: o.customer_name || 'Client', business: o.customer_name || 'Client', email: o.customer_email,
      note: `Invoice ${o.number} paid: ${usd(o.amount_paid ?? 0)} via Stripe (${o.id}).`,
    };
  }
  if (lead && isEmail(lead.email)) {
    try {
      // type "payment" lands in Nexus as an activity on the client's account (deduped by email).
      await toNexus(env, { ...lead, id: evt.id, type: 'payment', email: String(lead.email).toLowerCase() });
    } catch (err) {
      // 500 makes Stripe retry the event later, so a Nexus blip doesn't lose the record.
      console.error('[stripe] nexus write failed', { id: evt.id, err: String(err) });
      return json(500, { ok: false });
    }
  }
  return json(200, { ok: true });
}
