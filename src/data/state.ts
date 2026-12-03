import { defaultPages, MAX_SEGS_UNLOCKED, segDefs, type PageId, type Seg, type SegSize, type SegType } from './segments';
import {
  dimensions, feels, fontLib, fonts, industries, layouts, motions, palettes,
  type DesignState, type FeelId, type LayoutId,
} from './themes';

export function applyLayout(s: DesignState, layout: LayoutId): DesignState {
  const L = layouts[layout];
  const pages = s.pages.map((p) => ({
    ...p,
    segs: p.segs.map((g) => (g.t === 'hero' ? { ...g, v: L.hero } : g.t === 'services' && !s.structured ? { ...g, v: L.services } : g)),
  }));
  return { ...s, layout, pages };
}

export function stateFromFeel(base: DesignState, feel: FeelId): DesignState {
  const f = feels[feel];
  const next: DesignState = {
    ...base, feel, font: f.font, palette: f.palette, motion: f.motion, dimension: f.dimension, radius: f.radius,
    displayFont: undefined, bodyFont: undefined, custom: undefined,
  };
  return applyLayout(next, base.structured && layouts[f.layout].free ? 'split' : f.layout);
}

function fresh(): DesignState {
  const base: DesignState = {
    business: '', industry: 'hvac', sub: '', feel: 'trust', font: 'classic', palette: 'harbor', motion: 'smooth',
    dimension: '2dd', layout: 'split', radius: 10, pages: [], structured: false, locked: false, logo: { kind: 'none' },
  };
  base.pages = defaultPages(base.industry, base.layout);
  return stateFromFeel(base, 'trust');
}
export const defaultState: DesignState = fresh();

const isHex = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

// Validates anything that arrives from a link before it touches the page.
export function validState(raw: any): DesignState | null {
  if (!raw || typeof raw !== 'object') return null;
  if (!(raw.industry in industries) || !(raw.feel in feels) || !(raw.font in fonts) || !(raw.motion in motions)) return null;
  if (!(raw.palette in palettes) && raw.palette !== 'custom') return null;
  const layout: LayoutId = raw.layout in layouts ? raw.layout : 'split';
  const fk = (k: unknown) => (typeof k === 'string' && k in fontLib ? (k as keyof typeof fontLib) : undefined);
  const ind = industries[raw.industry as keyof typeof industries];
  const pageIds: PageId[] = ['home', 'services', 'about', 'contact'];
  const pages = Array.isArray(raw.pages)
    ? pageIds.map((id) => {
      const src = raw.pages.find((p: any) => p?.id === id);
      const segs: Seg[] = Array.isArray(src?.segs)
        ? src.segs.filter((g: any) => g && g.t in segDefs).slice(0, MAX_SEGS_UNLOCKED).map((g: any) => ({
          t: g.t as SegType, v: Math.max(0, Math.min(9, Number(g.v) || 0)), s: (['S', 'M', 'L'].includes(g.s) ? g.s : 'M') as SegSize,
        }))
        : [];
      return { id, segs };
    })
    : defaultPages(raw.industry, layout);
  const custom = raw.custom && isHex(raw.custom.bg) && isHex(raw.custom.text) && isHex(raw.custom.accent) && isHex(raw.custom.accent2) ? raw.custom : undefined;
  return {
    business: String(raw.business ?? '').slice(0, 60),
    industry: raw.industry, sub: typeof raw.sub === 'string' && raw.sub in ind.subs ? raw.sub : '',
    feel: raw.feel, font: raw.font, displayFont: fk(raw.displayFont), bodyFont: fk(raw.bodyFont),
    palette: custom || raw.palette !== 'custom' ? raw.palette : 'harbor', custom,
    motion: raw.motion, dimension: raw.dimension in dimensions ? raw.dimension : motions[raw.motion as keyof typeof motions].dimension,
    layout, radius: Math.max(0, Math.min(40, Number(raw.radius) || 0)),
    pages, structured: !!raw.structured, locked: !!raw.locked,
    logo: raw.logo?.kind === 'gen' ? { kind: 'gen', style: Number(raw.logo.style) || 0 } : { kind: 'none' },
  };
}
