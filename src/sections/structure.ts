import gsap from 'gsap';
import { industries } from '../data/themes';
import { MAX_SEGS, PAGE_NAMES, segDefs, type Seg, type SegSize, type SegType } from '../data/segments';
import { getState, setState } from '../core/store';
import { openLeadModal } from '../core/modal';
import { redesignSegment } from '../core/redesign';
import { track } from '../core/track';
import { isCalm } from '../core/motionPref';
import type { ConfiguratorApi } from './configurator';

// Step 02: drag-and-drop structure. Library of blocks found on sites in the visitor's industry
// (must-haves / nice-to-haves) → drop onto the live page or the outline. Four blocks per page;
// a fifth opens the "let's talk" form.

const ico = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
let unlimited = false;

export function mountStructure(root: HTMLElement, cfg: ConfiguratorApi) {
  let tab: 'must' | 'nice' = 'must';
  root.innerHTML = `
    <div class="st-page"><span class="sub-h">On <b class="st-pname">Home</b></span><span class="st-count"></span></div>
    <ol class="outline" aria-label="Blocks on this page"></ol>
    <div class="st-lib-head">
      <span class="sub-h">Blocks for your industry</span>
      <div class="seg-ctl sm" role="tablist">
        <button type="button" role="tab" data-tab="must" aria-selected="true">Must haves</button>
        <button type="button" role="tab" data-tab="nice" aria-selected="false">Nice to haves</button>
      </div>
    </div>
    <div class="lib" data-lenis-prevent></div>
    <div class="st-actions">
      <button type="button" class="opt" data-lock aria-pressed="false">Lock it in</button>
      <span class="st-hint">Drag a block onto the page, or tap to add it.</span>
    </div>`;

  const outline = root.querySelector<HTMLElement>('.outline')!;
  const lib = root.querySelector<HTMLElement>('.lib')!;
  const count = root.querySelector<HTMLElement>('.st-count')!;
  const pname = root.querySelector<HTMLElement>('.st-pname')!;
  const lockBtn = root.querySelector<HTMLButtonElement>('[data-lock]')!;

  const segsNow = (): Seg[] => getState().pages.find((p) => p.id === cfg.page())?.segs ?? [];
  const writeSegs = (segs: Seg[]) => setState((s) => ({ ...s, structured: true, pages: s.pages.map((p) => (p.id === cfg.page() ? { ...p, segs } : p)) }));

  const render = () => {
    const s = getState();
    const segs = segsNow();
    pname.textContent = PAGE_NAMES[cfg.page()];
    count.textContent = `${segs.length} / ${unlimited ? '∞' : MAX_SEGS}`;
    count.classList.toggle('full', !unlimited && segs.length >= MAX_SEGS);
    root.classList.toggle('is-locked', s.locked);
    lockBtn.setAttribute('aria-pressed', String(s.locked));
    lockBtn.textContent = s.locked ? 'Locked ✓ (tap to edit)' : 'Lock it in';
    outline.innerHTML = segs.map((g, i) => `
      <li class="ol-row" data-i="${i}">
        <span class="grip" aria-hidden="true">⋮⋮</span>
        <span class="ol-ico">${ico(segDefs[g.t].icon)}</span>
        <b>${segDefs[g.t].name}</b>
        <span class="sizes" role="group" aria-label="Size">${(['S', 'M', 'L'] as SegSize[]).map((z) => `<button type="button" data-size="${z}" aria-pressed="${g.s === z}">${z}</button>`).join('')}</span>
        <button type="button" class="ic-btn" data-move="up" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" class="ic-btn" data-redo aria-label="Redesign this block" ${s.structured ? '' : 'hidden'}>↻</button>
        <button type="button" class="ic-btn" data-del aria-label="Remove block">×</button>
      </li>`).join('');
    const ind = industries[s.industry];
    const onPage = new Set(segs.map((g) => g.t));
    const list = tab === 'must' ? ind.must : ind.nice;
    lib.innerHTML = list.map((t) => `
      <button type="button" class="lib-card ${onPage.has(t) ? 'is-on' : ''}" data-t="${t}" ${onPage.has(t) ? 'disabled' : ''} aria-label="Add ${segDefs[t].name}">
        <span class="grip" aria-hidden="true">⋮⋮</span>
        <span class="lc-ico">${ico(segDefs[t].icon)}</span>
        <b>${segDefs[t].name}</b><small>${onPage.has(t) ? 'On this page' : segDefs[t].blurb}</small>
      </button>`).join('');
  };

  async function add(t: SegType, at?: number) {
    const segs = segsNow();
    if (segs.some((g) => g.t === t)) return;
    if (segs.length >= MAX_SEGS && !unlimited) {
      track('segment_limit_hit', { t });
      const ok = await openLeadModal({
        type: 'big_site', eyebrow: 'Going bigger', title: 'This one deserves a custom build.',
        lede: 'Pages with more than four blocks get a hands-on design session. Leave your details and the page unlocks right now.',
        submit: 'Unlock more blocks', done: 'Unlocked. Keep building.', cancel: 'Keep it to four',
      });
      if (!ok) return;
      unlimited = true;
    }
    const seg: Seg = { t, v: 0, s: t === 'emergency' ? 'S' : t === 'hero' ? 'L' : 'M' };
    const next = [...segsNow()];
    next.splice(at ?? next.length, 0, seg);
    writeSegs(next);
    track('segment_add', { t });
  }

  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-tab]')) {
      tab = t.closest<HTMLElement>('[data-tab]')!.dataset.tab as typeof tab;
      root.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String((b as HTMLElement).dataset.tab === tab)));
      render(); cfg.relayout(); return;
    }
    if (t.closest('[data-lock]')) { setState((s) => ({ ...s, locked: !s.locked, structured: true })); track('structure_lock'); return; }
    if (getState().locked) return;
    const card = t.closest<HTMLElement>('.lib-card');
    if (card && !suppressClick) { add(card.dataset.t as SegType); return; }
    const row = t.closest<HTMLElement>('.ol-row');
    if (!row) return;
    const i = Number(row.dataset.i);
    const segs = [...segsNow()];
    const sz = t.closest<HTMLElement>('[data-size]');
    if (sz) { segs[i] = { ...segs[i], s: sz.dataset.size as SegSize }; writeSegs(segs); return; }
    if (t.closest('[data-del]')) { segs.splice(i, 1); writeSegs(segs); cfg.relayout(); return; }
    if (t.closest('[data-move]')) { [segs[i - 1], segs[i]] = [segs[i], segs[i - 1]]; writeSegs(segs); return; }
    if (t.closest('[data-redo]')) { redesignSegment(cfg.page(), i); }
  });

  // ---------- drag & drop (pointer events: mouse, pen and touch via the grip) ----------
  let suppressClick = false;
  let drag: { kind: 'new' | 'move'; t?: SegType; from?: number; ghost: HTMLElement; sx: number; sy: number; live: boolean } | null = null;
  const line = document.querySelector<HTMLElement>('.cfg-card .drop-line');

  const dropTarget = (x: number, y: number): { where: 'preview' | 'outline'; index: number; lineY?: number; rect?: DOMRect } | null => {
    const frame = cfg.preview().el.getBoundingClientRect();
    if (x >= frame.left && x <= frame.right && y >= frame.top && y <= frame.bottom) {
      const els = cfg.preview().segEls();
      let index = els.length;
      for (let i = 0; i < els.length; i++) {
        const r = els[i].getBoundingClientRect();
        if (y < r.top + r.height / 2) { index = i; break; }
      }
      const ref = els[index]?.getBoundingClientRect() ?? els[els.length - 1]?.getBoundingClientRect();
      const lineY = ref ? (els[index] ? ref.top : ref.bottom) : frame.top + 40;
      return { where: 'preview', index, lineY: Math.max(frame.top + 4, Math.min(frame.bottom - 4, lineY)), rect: frame };
    }
    const o = outline.getBoundingClientRect();
    if (x >= o.left && x <= o.right && y >= o.top - 30 && y <= o.bottom + 30) {
      const rows = [...outline.querySelectorAll<HTMLElement>('.ol-row')];
      let index = rows.length;
      for (let i = 0; i < rows.length; i++) { const r = rows[i].getBoundingClientRect(); if (y < r.top + r.height / 2) { index = i; break; } }
      return { where: 'outline', index };
    }
    return null;
  };

  const onDown = (e: PointerEvent) => {
    if (getState().locked) return;
    const t = e.target as HTMLElement;
    const card = t.closest<HTMLElement>('.lib-card:not([disabled])');
    const row = t.closest<HTMLElement>('.ol-row');
    if (!card && !row) return;
    if (e.pointerType !== 'mouse' && !t.closest('.grip')) return; // touch drags from the grip so lists still scroll
    if (row && !t.closest('.grip') && e.pointerType === 'mouse' && t.closest('button')) return;
    const src = (card ?? row)!;
    const ghost = src.cloneNode(true) as HTMLElement;
    ghost.classList.add('drag-ghost');
    ghost.style.width = `${src.offsetWidth}px`;
    drag = { kind: card ? 'new' : 'move', t: card?.dataset.t as SegType, from: row ? Number(row.dataset.i) : undefined, ghost, sx: e.clientX, sy: e.clientY, live: false };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    if (e.pointerType !== 'mouse') e.preventDefault();
  };
  const onMove = (e: PointerEvent) => {
    if (!drag) return;
    if (!drag.live) {
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return;
      drag.live = true;
      document.body.appendChild(drag.ghost);
      document.documentElement.classList.add('is-dragging');
      if (!isCalm()) gsap.fromTo(drag.ghost, { scale: 1 }, { scale: 1.06, rotation: -2, duration: 0.25 });
    }
    drag.ghost.style.transform = `translate(${e.clientX - 20}px, ${e.clientY - 20}px)`;
    const tgt = dropTarget(e.clientX, e.clientY);
    document.querySelector('.cfg-card')?.classList.toggle('is-drop', tgt?.where === 'preview');
    outline.classList.toggle('is-drop', tgt?.where === 'outline');
    if (line) {
      if (tgt?.where === 'preview' && tgt.rect && tgt.lineY !== undefined) {
        const card = document.querySelector('.cfg-card')!.getBoundingClientRect();
        line.hidden = false;
        line.style.top = `${tgt.lineY - card.top}px`;
        line.style.left = `${tgt.rect.left - card.left}px`;
        line.style.width = `${tgt.rect.width}px`;
      } else line.hidden = true;
    }
  };
  const onUp = (e: PointerEvent) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    document.documentElement.classList.remove('is-dragging');
    document.querySelector('.cfg-card')?.classList.remove('is-drop');
    outline.classList.remove('is-drop');
    if (line) line.hidden = true;
    d.ghost.remove();
    if (!d.live) return;
    suppressClick = true; setTimeout(() => { suppressClick = false; }, 50);
    const tgt = dropTarget(e.clientX, e.clientY);
    if (!tgt) return;
    if (d.kind === 'new' && d.t) { add(d.t, tgt.index); track('segment_drop', { t: d.t, where: tgt.where }); }
    else if (d.kind === 'move' && d.from !== undefined) {
      const segs = [...segsNow()];
      const [m] = segs.splice(d.from, 1);
      segs.splice(tgt.index > d.from ? tgt.index - 1 : tgt.index, 0, m);
      writeSegs(segs);
    }
  };
  root.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);

  render();
  return { refresh: render };
}
