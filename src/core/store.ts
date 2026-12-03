import { industries, type DesignState, type IndustryId } from '../data/themes';
import { defaultPages } from '../data/segments';
import { defaultState, validState } from '../data/state';

// One shared design state for the whole page. No backend: a saved design lives in its share link.

type Listener = (s: DesignState, prev: DesignState) => void;
let state: DesignState = structuredClone(defaultState);
const listeners = new Set<Listener>();

export const getState = () => state;
export function setState(patch: Partial<DesignState> | ((s: DesignState) => DesignState)) {
  const prev = state;
  state = typeof patch === 'function' ? patch(state) : { ...state, ...patch };
  listeners.forEach((fn) => fn(state, prev));
}
export const subscribe = (fn: Listener) => { listeners.add(fn); return () => listeners.delete(fn); };

const b64 = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));

export function shareUrl(s: DesignState = state): string {
  const url = new URL(window.location.href);
  url.search = '';
  const { displayFont, bodyFont, logo, ...rest } = s;
  // uploaded fonts/logos live only in this browser; the link keeps everything else
  const portable = { ...rest, displayFont: displayFont === 'upload' ? undefined : displayFont, bodyFont: bodyFont === 'upload' ? undefined : bodyFont, logo: logo.kind === 'upload' ? { kind: 'none' } : logo };
  url.hash = `d=${b64(JSON.stringify(portable))}`;
  return url.toString();
}

export type Arrival = { kind: 'saved' | 'prospect' | 'fresh'; business?: string };

// Restores a saved design (#d=...) or a prospect link (?for=Name&industry=hvac&sub=residential).
export function hydrateFromUrl(): Arrival {
  try {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const d = hash.get('d');
    if (d) {
      const s = validState(JSON.parse(unb64(d)));
      if (s) { state = s; return { kind: 'saved', business: s.business }; }
    }
    const q = new URLSearchParams(window.location.search);
    const name = q.get('for');
    const ind = q.get('industry') as IndustryId | null;
    if (name || ind) {
      const industry = ind && ind in industries ? ind : state.industry;
      const sub = q.get('sub') ?? '';
      state = {
        ...state, business: (name ?? '').slice(0, 60), industry,
        sub: sub in industries[industry].subs ? sub : '',
        pages: defaultPages(industry, state.layout),
      };
      return { kind: 'prospect', business: state.business };
    }
  } catch { /* malformed link: fall back to a fresh start */ }
  return { kind: 'fresh' };
}
