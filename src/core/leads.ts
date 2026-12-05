import { site } from '../data/config';
import { getState, shareUrl } from './store';
import { track } from './track';

// Every form on the site posts here. `type` tells Zapier/Nexus what kind of lead it is.
export type LeadType = 'design_saved' | 'industry_request' | 'big_site';
export interface Contact { name: string; email: string; business: string; phone?: string; website?: string; hasWebsite?: boolean }

export async function postLead(type: LeadType, contact: Contact, extra: Record<string, unknown> = {}): Promise<boolean> {
  const payload = {
    type, contact, design: getState(), shareUrl: shareUrl(), ...extra,
    source: { page: location.href.split('#')[0], referrer: document.referrer, at: new Date().toISOString() },
  };
  const ok = await send(payload);
  if (!ok) queuePending(payload);
  track('lead', { type, delivered: ok });
  return ok;
}

async function send(payload: unknown): Promise<boolean> {
  try {
    const ctl = new AbortController();
    // Must outlast the server's slowest destination (Apps Script, 15s) so a delivered lead is never reported as failed.
    const timer = setTimeout(() => ctl.abort(), 22000);
    const res = await fetch(site.leadEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: ctl.signal });
    clearTimeout(timer);
    return res.ok;
  } catch { return false; }
}

// A lead that could not be delivered is kept in this browser and re-sent on the next visit, so a
// short outage never loses a prospect. Capped so a broken endpoint can't grow storage forever.
const PENDING_KEY = 'dedd_pending_leads';
const readPending = (): unknown[] => { try { const v = JSON.parse(localStorage.getItem(PENDING_KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const writePending = (list: unknown[]) => { try { if (list.length) localStorage.setItem(PENDING_KEY, JSON.stringify(list.slice(-3))); else localStorage.removeItem(PENDING_KEY); } catch { /* storage blocked: nothing to keep */ } };
function queuePending(payload: unknown) { writePending([...readPending(), payload]); }

export const hasPendingLeads = () => readPending().length > 0;

export async function flushPendingLeads(): Promise<void> {
  const list = readPending();
  if (!list.length) return;
  const left: unknown[] = [];
  for (const p of list) if (!(await send(p))) left.push(p);
  writePending(left);
  if (left.length < list.length) track('lead', { type: 'retry', delivered: true });
}

export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
