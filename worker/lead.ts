// Cloudflare Worker route POST /api/lead: every form on the site lands here.
//   type: design_saved | industry_request | big_site
// 1) Nexus CRM: account → contact → activity, deduped (NEXUS_SUPABASE_URL, NEXUS_PUBLISHABLE_KEY, NEXUS_INTAKE_SECRET).
// 2) Google Apps Script: Sheet log + email to Mark + email to the visitor with their link and the booking link
//    (APPS_SCRIPT_LEAD_URL, LEAD_FORWARD_SECRET).
// 3) Optional Zapier catch hook (ZAPIER_LEAD_WEBHOOK_URL) if the plan ever includes Webhooks.
// Any destination can be missing; the request succeeds if at least one accepted the lead.

import type { Env } from './env';

const MAX_BYTES = 40_000;
const TYPES = new Set(['design_saved', 'industry_request', 'big_site']);
const isEmail = (s: unknown) => typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) && s.length < 200;
const clip = (s: unknown, n = 200) => (typeof s === 'string' ? s.slice(0, n) : '');
const domainOf = (url: string) => { try { return new URL(url.startsWith('http') ? url : `https://${url}`).hostname.replace(/^www\./, ''); } catch { return ''; } };

async function withTimeout<T>(p: (signal: AbortSignal) => Promise<T>, ms = 8000): Promise<T> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try { return await p(ctl.signal); } finally { clearTimeout(t); }
}

export async function toNexus(env: Env, lead: Record<string, any>): Promise<boolean> {
  // Nexus CRM intake: one locked-down database function (dedd_ingest_lead) called with the publishable key
  // plus a private shared secret. It dedupes by email → domain → name and writes account, contact, activity.
  const base = env.NEXUS_SUPABASE_URL, key = env.NEXUS_PUBLISHABLE_KEY, secret = env.NEXUS_INTAKE_SECRET;
  if (!base || !key || !secret) return false;
  const r = await withTimeout((signal) => fetch(`${base}/rest/v1/rpc/dedd_ingest_lead`, {
    method: 'POST', signal,
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_secret: secret, p_lead: lead }),
  }));
  if (!r.ok) throw new Error(`nexus ${r.status} ${await r.text()}`);
  return true;
}

async function toAppsScript(env: Env, lead: Record<string, any>): Promise<boolean> {
  // Google Apps Script web app (Mark's Google account): logs the lead to a Sheet, emails Mark, emails the visitor.
  const url = env.APPS_SCRIPT_LEAD_URL, secret = env.LEAD_FORWARD_SECRET;
  if (!url || !secret) return false;
  const r = await withTimeout((signal) => fetch(url, {
    method: 'POST', signal, redirect: 'follow',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret, lead: { ...lead, design: undefined } }),
  }), 15000);
  const text = await r.text();
  if (!r.ok || !text.includes('"ok":true')) throw new Error(`apps-script ${r.status} ${text.slice(0, 200)}`);
  return true;
}

async function toZapier(env: Env, lead: Record<string, any>): Promise<boolean> {
  const hook = env.ZAPIER_LEAD_WEBHOOK_URL;
  if (!hook) return false;
  const r = await withTimeout((signal) => fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(lead), signal }));
  if (!r.ok) throw new Error(`zapier ${r.status}`);
  return true;
}

const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

export async function handleLead(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'POST') return json(405, { ok: false, error: 'method_not_allowed' });
  const raw = await req.text();
  if (raw.length > MAX_BYTES) return json(413, { ok: false, error: 'too_large' });
  let body: any;
  try { body = JSON.parse(raw || '{}'); } catch { return json(400, { ok: false, error: 'bad_json' }); }
  const c = body?.contact ?? {};
  if (!clip(c.name) || !clip(c.business) || !isEmail(c.email)) return json(422, { ok: false, error: 'invalid_contact' });

  const website = clip(c.website, 300);
  const lead = {
    id: `dedd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    type: TYPES.has(body.type) ? body.type : 'design_saved',
    receivedAt: new Date().toISOString(),
    name: clip(c.name, 80), business: clip(c.business, 80), email: clip(c.email, 200).toLowerCase(), phone: clip(c.phone, 40),
    website, domain: website ? domainOf(website) : '', hasWebsite: c.hasWebsite !== false && !!website,
    industry: clip(body.design?.industry, 40), note: clip(body.note, 1000),
    shareUrl: clip(body.shareUrl, 12000),
    tier: clip(body.estimate?.tier, 20), size: clip(body.estimate?.size, 20),
    features: Array.isArray(body.estimate?.features) ? body.estimate.features.slice(0, 12).map((f: unknown) => clip(f, 30)) : [],
    carePlan: Boolean(body.estimate?.carePlan),
    design: body.design ?? {},
    page: clip(body.source?.page, 500), referrer: clip(body.source?.referrer, 500),
  };

  const results = await Promise.allSettled([toNexus(env, lead), toAppsScript(env, lead), toZapier(env, lead)]);
  const names = ['nexus', 'apps-script', 'zapier'];
  results.forEach((r, i) => { if (r.status === 'rejected') console.error(`[lead] ${names[i]} failed`, { id: lead.id, err: String(r.reason) }); });
  const delivered = results.some((r) => r.status === 'fulfilled' && r.value);
  if (!delivered) return json(502, { ok: false, error: 'not_delivered', id: lead.id });
  return json(200, { ok: true, id: lead.id });
}
