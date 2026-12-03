import gsap from 'gsap';
import {
  copyFor, fontLib, fonts, motions, paletteOf,
  type DesignState, type FontKey,
} from '../data/themes';
import { displayName, PAGE_NAMES, renderSeg, type PageId, type Seg } from '../data/segments';
import { getUploadedFont, getUploadedLogo, logoSVG } from './logo';
import { isCalm } from './motionPref';

// Renders a visitor's site ("the design inside the design") from a DesignState.
// Nav + segments + footer are separate tiles, each with its own CSS variables, so a restyle can sweep
// across the page tile by tile (the Rubik's turn) and a single segment can be redesigned on its own.

export type Device = 'desktop' | 'phone';
const SIZE: Record<Device, [number, number]> = { desktop: [1200, 760], phone: [390, 780] };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export { displayName };

function resolveFont(k: FontKey | undefined, fallback: keyof typeof fontLib) {
  if (k === 'upload') {
    const u = getUploadedFont();
    if (u) return { family: u.family, weight: 700, tracking: '-0.01em', caps: false };
  }
  const f = fontLib[(k && k !== 'upload' ? k : fallback) as keyof typeof fontLib];
  return f;
}

export function tileVars(s: DesignState): Record<string, string> {
  const p = paletteOf(s);
  const pair = fonts[s.font];
  const d = resolveFont(s.displayFont, pair.display);
  const b = resolveFont(s.bodyFont, pair.body);
  return {
    '--bg': p.bg, '--surface': p.surface, '--text': p.text, '--muted': p.muted,
    '--accent': p.accent, '--accent2': p.accent2,
    '--display': d.family, '--body': b.family, '--dw': String(d.weight), '--track': d.tracking,
    '--caps': d.caps ? 'uppercase' : 'none',
    '--r': `${s.radius}px`,
    '--speed': String(motions[s.motion].speed),
  };
}

function navHTML(s: DesignState, page: PageId): string {
  const c = copyFor(s);
  const logo = s.logo.kind === 'upload' && getUploadedLogo()
    ? `<img src="${getUploadedLogo()}" alt="" class="pv-logo-img">`
    : s.logo.kind === 'gen' ? logoSVG(s, s.logo.style, 30) : '<i></i>';
  return `<div class="pv-nav"><span class="pv-logo">${logo}${esc(displayName(s))}</span>
    <span class="pv-links">${(Object.keys(PAGE_NAMES) as PageId[]).map((p) => `<b class="${p === page ? 'on' : ''}">${PAGE_NAMES[p]}</b>`).join('')}</span>
    <span class="pv-btn pv-btn--sm">${esc(c.cta)}</span></div>`;
}
function footHTML(s: DesignState): string {
  const c = copyFor(s);
  return `<div class="pv-foot"><div><b class="pv-logo">${esc(displayName(s))}</b><small>${esc(c.tag)}</small></div>
    <div class="cols"><span>Services</span><span>About</span><span>Contact</span></div><small>© ${new Date().getFullYear()} ${esc(displayName(s))} · Delaware</small></div>`;
}

const STYLE_KEYS: (keyof DesignState)[] = ['palette', 'custom', 'font', 'displayFont', 'bodyFont', 'radius', 'motion', 'dimension', 'layout', 'industry', 'sub', 'logo', 'feel'];
const styleSig = (s: DesignState) => JSON.stringify(STYLE_KEYS.map((k) => s[k]));
const segKey = (g: Seg) => `${g.t}`;

export interface PreviewOpts { device?: Device; page?: PageId; scroll?: boolean }
export interface PreviewHandle {
  el: HTMLElement;
  readonly state: DesignState;
  readonly page: PageId;
  set(next: DesignState, opts?: { animate?: boolean }): void;
  setPage(p: PageId): void;
  segEls(): HTMLElement[];
  busy(ms: number): Promise<void>;
  destroy(): void;
}

export function createPreview(host: HTMLElement, initial: DesignState, opts: PreviewOpts = {}): PreviewHandle {
  const device = opts.device ?? 'desktop';
  const [W, H] = SIZE[device];
  const frame = document.createElement('div');
  frame.className = 'pv-frame';
  frame.style.aspectRatio = `${W} / ${H}`;
  const scroller = document.createElement('div');
  scroller.className = `pv-scroll ${opts.scroll ? 'can-scroll' : ''}`;
  if (opts.scroll) scroller.setAttribute('data-lenis-prevent', '');
  const sizer = document.createElement('div');
  sizer.className = 'pv-sizer';
  const root = document.createElement('div');
  root.style.width = `${W}px`;
  root.setAttribute('aria-hidden', 'true');
  sizer.appendChild(root);
  scroller.appendChild(sizer);
  frame.appendChild(scroller);
  const shimmer = document.createElement('div');
  shimmer.className = 'pv-busy';
  shimmer.innerHTML = '<span>Designing<i>.</i><i>.</i><i>.</i></span>';
  frame.appendChild(shimmer);
  host.appendChild(frame);

  let state = initial;
  let page: PageId = opts.page ?? 'home';
  let tiles: HTMLElement[] = [];
  let running: gsap.core.Timeline | null = null;

  const segsOf = (s: DesignState) => s.pages.find((p) => p.id === page)?.segs ?? [];
  const rootClass = (s: DesignState) => `pv pv--${device} lay-${s.layout} dim-${s.dimension}`;
  const applyVars = (el: HTMLElement, s: DesignState) => { for (const [k, v] of Object.entries(tileVars(s))) el.style.setProperty(k, v); };

  const tileFor = (kind: 'nav' | 'foot' | Seg, s: DesignState) => {
    const t = document.createElement('div');
    const face = document.createElement('div');
    face.className = 'pv-face';
    if (kind === 'nav') { t.className = 'pv-tile pv-t-nav'; face.innerHTML = navHTML(s, page); }
    else if (kind === 'foot') { t.className = 'pv-tile pv-t-foot'; face.innerHTML = footHTML(s); }
    else { t.className = `pv-tile pv-seg seg-${kind.t} sz-${kind.s}`; t.dataset.key = segKey(kind); face.innerHTML = renderSeg(kind, s); }
    t.appendChild(face);
    applyVars(t, s);
    return t;
  };
  const paint = (t: HTMLElement, s: DesignState) => {
    const face = t.firstElementChild as HTMLElement;
    if (t.classList.contains('pv-t-nav')) face.innerHTML = navHTML(s, page);
    else if (t.classList.contains('pv-t-foot')) face.innerHTML = footHTML(s);
    else {
      const seg = segsOf(s).find((g) => segKey(g) === t.dataset.key);
      if (seg) { face.innerHTML = renderSeg(seg, s); t.className = `pv-tile pv-seg seg-${seg.t} sz-${seg.s}`; }
    }
    applyVars(t, s);
  };
  const build = (s: DesignState) => {
    root.className = rootClass(s);
    applyVars(root, s);
    root.innerHTML = '';
    tiles = [tileFor('nav', s), ...segsOf(s).map((g) => tileFor(g, s)), tileFor('foot', s)];
    tiles.forEach((t) => root.appendChild(t));
  };
  build(state);

  const fit = () => {
    const w = frame.clientWidth;
    if (!w) return;
    const k = w / W;
    root.style.transform = `scale(${k})`;
    sizer.style.height = `${Math.max(root.offsetHeight * k, frame.clientHeight)}px`;
  };
  const ro = new ResizeObserver(fit);
  ro.observe(frame);
  ro.observe(root);
  fit();

  const sweep = (targets: HTMLElement[], next: DesignState, onMid?: () => void) => {
    running?.progress(1).kill();
    const axis = Math.random() > 0.5 ? 'rotationY' : 'rotationX';
    const dir = Math.random() > 0.5 ? 1 : -1;
    const order = [...targets].sort(() => (Math.random() > 0.5 ? 1 : -1));
    const tl = gsap.timeline();
    running = tl;
    order.forEach((t, i) => {
      const at = i * 0.06;
      tl.to(t, { [axis]: 90 * dir, z: -80, duration: 0.22, ease: 'power2.in' }, at)
        .add(() => paint(t, next), at + 0.22)
        .fromTo(t, { [axis]: -90 * dir, z: -80 }, { [axis]: 0, z: 0, duration: 0.45, ease: 'back.out(1.5)', immediateRender: false }, at + 0.22);
    });
    if (onMid) tl.add(onMid, order.length * 0.03 + 0.22);
  };

  const handle: PreviewHandle = {
    el: frame,
    get state() { return state; },
    get page() { return page; },
    set(next, o = {}) {
      const prev = state;
      state = next;
      const calm = isCalm();
      const animate = o.animate !== false && !calm;
      const oldKeys = segsOf(prev).map(segKey).join('|');
      const newKeys = segsOf(next).map(segKey).join('|');
      if (oldKeys !== newKeys) {
        // structure changed: rebuild, then bring new/moved segments in with a turn
        running?.progress(1).kill();
        const before = new Set(segsOf(prev).map(segKey));
        build(next);
        fit();
        if (!calm) {
          const fresh = tiles.filter((t) => t.dataset.key && !before.has(t.dataset.key));
          gsap.from(fresh, { rotationX: -80, z: -120, opacity: 0, transformOrigin: '50% 0%', duration: 0.8, ease: 'expo.out', stagger: 0.06 });
          const moved = tiles.filter((t) => t.dataset.key && before.has(t.dataset.key));
          gsap.from(moved, { opacity: 0.4, duration: 0.5 });
        }
        return;
      }
      const styleChanged = styleSig(prev) !== styleSig(next);
      if (styleChanged) {
        if (!animate) { root.className = rootClass(next); applyVars(root, next); tiles.forEach((t) => paint(t, next)); fit(); return; }
        sweep(tiles, next, () => { root.className = rootClass(next); applyVars(root, next); fit(); });
        return;
      }
      // per-segment change (variant or size), or name typing
      const changed = tiles.filter((t) => {
        if (!t.dataset.key) return false;
        const a = segsOf(prev).find((g) => segKey(g) === t.dataset.key);
        const b = segsOf(next).find((g) => segKey(g) === t.dataset.key);
        return a && b && (a.v !== b.v || a.s !== b.s);
      });
      if (changed.length && animate) sweep(changed, next, fit);
      else { tiles.forEach((t) => paint(t, next)); fit(); }
    },
    setPage(p) {
      if (p === page) return;
      page = p;
      build(state);
      fit();
      scroller.scrollTop = 0;
      if (!isCalm()) gsap.from(tiles, { rotationY: -70, opacity: 0, transformOrigin: '0% 50%', duration: 0.7, ease: 'expo.out', stagger: 0.05 });
    },
    segEls() { return tiles.filter((t) => t.dataset.key); },
    busy(ms) {
      if (ms <= 0) return Promise.resolve();
      frame.classList.add('is-busy');
      return new Promise((res) => setTimeout(() => { frame.classList.remove('is-busy'); res(); }, ms));
    },
    destroy() { ro.disconnect(); running?.kill(); frame.remove(); },
  };
  return handle;
}
