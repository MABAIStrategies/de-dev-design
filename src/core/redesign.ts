import { segDefs, type PageId, type SegSize } from '../data/segments';
import { applyLayout, stateFromFeel } from '../data/state';
import {
  dimensions, feels, fonts, layouts, motions, palettes,
  type DesignState, type DimensionId, type FeelId, type FontId, type LayoutId, type MotionId, type PaletteId,
} from '../data/themes';
import { getState, setState } from './store';
import { track } from './track';

// Redesign at four levels: segment, section (one step of Inside the Design), page, whole site.
// Every press gets a short "designing" beat; after three presses on the same target the beat quietly
// gets longer. Nothing on screen says so: it just feels like the studio is working harder.

const uses = new Map<string, number>();
let busyHook: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms));
export const setBusyHook = (fn: (ms: number) => Promise<void>) => { busyHook = fn; };

export async function beat(scope: string) {
  const n = (uses.get(scope) ?? 0) + 1;
  uses.set(scope, n);
  const extra = n <= 3 ? 0 : Math.min(5000, 1100 * (n - 3));
  track('redesign', { scope, n });
  await busyHook(320 + extra);
}

const pick = <T,>(xs: readonly T[], not?: T): T => {
  const pool = xs.length > 1 && not !== undefined ? xs.filter((x) => x !== not) : xs;
  return pool[Math.floor(Math.random() * pool.length)];
};
const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T)[];
const SIZES: SegSize[] = ['S', 'M', 'L'];

function rollPage(s: DesignState, page: PageId): DesignState {
  return {
    ...s,
    pages: s.pages.map((p) => {
      if (p.id !== page) return p;
      const hero = p.segs.filter((g) => g.t === 'hero');
      const rest = p.segs.filter((g) => g.t !== 'hero').sort(() => Math.random() - 0.5);
      return { ...p, segs: [...hero, ...rest].map((g) => ({ ...g, v: pick([...Array(segDefs[g.t].variants).keys()], g.v), s: g.t === 'emergency' ? 'S' : g.t === 'hero' ? pick<SegSize>(['M', 'L']) : pick(SIZES) })) };
    }),
  };
}

export async function redesignSegment(page: PageId, index: number) {
  await beat(`seg:${page}:${index}`);
  setState((s) => ({
    ...s,
    pages: s.pages.map((p) => (p.id !== page ? p : { ...p, segs: p.segs.map((g, i) => (i !== index ? g : { ...g, v: pick([...Array(segDefs[g.t].variants).keys()], g.v) })) })),
  }));
}

export async function redesignPage(page: PageId) {
  await beat(`page:${page}`);
  setState((s) => rollPage(s, page));
}

export type SectionKey = 'feel' | 'voice' | 'colors' | 'shape';
export async function redesignSection(section: SectionKey) {
  await beat(`section:${section}`);
  const s = getState();
  if (section === 'feel') setState(stateFromFeel(s, pick(keys(feels), s.feel) as FeelId));
  if (section === 'voice') setState({ font: pick(keys(fonts), s.font) as FontId, displayFont: undefined, bodyFont: undefined });
  if (section === 'colors') setState({ palette: pick(keys(palettes), s.palette as Exclude<PaletteId, 'custom'>), custom: undefined });
  if (section === 'shape') {
    const allowed = keys(layouts).filter((l) => !(s.structured && layouts[l].free));
    const motion = pick(keys(motions), s.motion) as MotionId;
    setState({ ...applyLayout(s, pick(allowed, s.layout) as LayoutId), motion, dimension: pick(keys(dimensions), s.dimension) as DimensionId });
  }
}

export async function redesignSite() {
  await beat('site');
  let s = getState();
  s = stateFromFeel(s, pick(keys(feels), s.feel) as FeelId);
  s = { ...s, font: pick(keys(fonts), s.font) as FontId, palette: pick(keys(palettes), s.palette as Exclude<PaletteId, 'custom'>) };
  for (const p of s.pages) s = rollPage(s, p.id);
  setState(s);
}
