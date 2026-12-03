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
  let ok = false;
  try {
    const ctl = new AbortController();
    // Must outlast the server's slowest destination (Apps Script, 15s) so a delivered lead is never reported as failed.
    const timer = setTimeout(() => ctl.abort(), 22000);
    const res = await fetch(site.leadEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: ctl.signal });
    clearTimeout(timer);
    ok = res.ok;
  } catch { ok = false; }
  track('lead', { type, delivered: ok });
  return ok;
}

export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
