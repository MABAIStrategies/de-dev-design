import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  dimensions, feels, industries, layouts, motions, palettes, paletteOf,
  type DesignState, type DimensionId, type FeelId, type IndustryId, type LayoutId, type MotionId, type PaletteId,
} from '../data/themes';
import { defaultPages, PAGE_NAMES, type PageId } from '../data/segments';
import { applyLayout, stateFromFeel } from '../data/state';
import { createPreview, type Device, type PreviewHandle } from '../core/preview';
import { getState, setState, subscribe } from '../core/store';
import { track } from '../core/track';
import type { Stage } from '../core/stage';
import { isCalm } from '../core/motionPref';
import { openLeadModal } from '../core/modal';
import { redesignPage, redesignSection, redesignSite, setBusyHook, type SectionKey } from '../core/redesign';
import { LOGO_STYLES, setUploadedLogo, logoSVG, getUploadedLogo } from '../core/logo';
import { mountStructure } from './structure';
import { mountVoice } from './voice';

gsap.registerPlugin(ScrollTrigger);

const chip = (group: string, value: string, inner: string, extra = '') =>
  `<button type="button" class="opt ${extra}" data-g="${group}" data-v="${value}" aria-pressed="false">${inner}</button>`;
const reChip = (section: SectionKey) => `<button type="button" class="re-chip" data-section="${section}" hidden>↻ Redesign</button>`;

function darkest(a: string, b: string) {
  const lum = (h: string) => { const n = parseInt(h.slice(1), 16); return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11; };
  return lum(a) < lum(b) ? a : b;
}
export function backdropFor(s: DesignState): [string, string, string, number] {
  const p = paletteOf(s);
  return [darkest(p.bg, p.text), p.accent, p.accent2, motions[s.motion].speed];
}

export interface ConfiguratorApi { preview(): PreviewHandle; page(): PageId; setPage(p: PageId): void; relayout(): void }

export function mountConfigurator(root: HTMLElement, stage: Stage): ConfiguratorApi {
  const panels: { n: string; q: string; body: string; note: (s: DesignState) => string; section?: SectionKey }[] = [
    {
      n: '01', q: 'First, who is this for?', body: `
        <label class="field"><span>Business name</span>
          <input id="bizName" type="text" maxlength="40" autocomplete="organization" placeholder="e.g. Brandywine Comfort Co."></label>
        <div class="opts opts--wrap" role="group" aria-label="Industry">
          ${Object.entries(industries).map(([k, v]) => chip('industry', k, v.name)).join('')}</div>
        <div class="subs"><span class="sub-h">Narrow it down</span><div class="opts opts--wrap opts--sm" role="group" aria-label="Specialty" data-subs></div></div>
        <button type="button" class="link-btn quiet" data-act="industry-request">Don’t see your industry? Let us know.</button>`,
      note: () => 'Every choice restyles the site you are looking at. Live.',
    },
    { n: '02', q: 'Build the structure.', body: '<div class="struct"></div>', note: () => 'Drag blocks onto your page. Resize them, reorder them, make it yours.' },
    {
      n: '03', q: 'How should customers feel when they land?', section: 'feel', body: `
        <p class="fact">People judge how a website looks in about 50 milliseconds. This sets that first read.</p>
        <div class="opts opts--feel" role="group" aria-label="Feel">
          ${Object.entries(feels).map(([k, v]) => chip('feel', k, `<b>${v.name}</b>`)).join('')}</div>`,
      note: (s) => `You’d choose ${feels[s.feel].name.toLowerCase()} ${feels[s.feel].note.charAt(0).toLowerCase()}${feels[s.feel].note.slice(1)}`,
    },
    { n: '04', q: 'Pick a voice.', section: 'voice', body: '<div class="voice"></div>', note: () => '' },
    {
      n: '05', q: 'Choose your colors.', section: 'colors', body: `
        <div class="opts opts--sw" role="group" aria-label="Color palette">
          ${Object.entries(palettes).map(([k, v]) => chip('palette', k,
            `<span class="sw"><i style="background:${v.bg}"></i><i style="background:${v.accent}"></i><i style="background:${v.accent2}"></i><i style="background:${v.text}"></i></span><small>${v.name}</small>`)).join('')}
          ${chip('palette', 'custom', '<span class="sw sw--custom"><i></i></span><small>Your own</small>')}
        </div>
        <div class="custom-ed" hidden>
          ${(['bg', 'text', 'accent', 'accent2'] as const).map((k) => `<label class="pick"><input type="color" data-cc="${k}"><span>${{ bg: 'Background', text: 'Text', accent: 'Accent', accent2: 'Highlight' }[k]}</span></label>`).join('')}
        </div>
        <div class="logo-row">
          <span class="logo-prev" aria-hidden="true"></span>
          <label class="opt opt--file">Upload logo<input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" data-act="logo-upload" hidden></label>
          <button type="button" class="opt" data-act="logo-gen">Create a logo</button>
          <button type="button" class="link-btn quiet" data-act="logo-clear" hidden>Remove</button>
        </div>`,
      note: (s) => paletteOf(s).note,
    },
    {
      n: '06', q: 'Shape and motion.', section: 'shape', body: `
        <span class="sub-h">Shape</span><div class="opts" role="group" aria-label="Shape" data-shapes></div>
        <span class="sub-h">Motion</span><div class="opts" role="group" aria-label="Motion">${Object.entries(motions).map(([k, v]) => chip('motion', k, v.name)).join('')}</div>
        <span class="sub-h">Depth</span><div class="opts" role="group" aria-label="Depth">${Object.entries(dimensions).map(([k, v]) => chip('dimension', k, v.name)).join('')}</div>
        <a class="cta-gold" href="#save" data-jump="save">Save this design <span>→</span></a>`,
      note: (s) => `${layouts[s.layout].note} ${dimensions[s.dimension].note}`,
    },
  ];

  root.innerHTML = `
    <div class="cfg-pin">
      <header class="cfg-head">
        <span class="eyebrow">Inside the design</span>
        <span class="cfg-count"><b class="cur">01</b> / 0${panels.length}</span>
        <span class="cfg-bar"><i></i></span>
      </header>
      <div class="cfg-body">
        <div class="cfg-stage">
          <div class="cfg-tools">
            <div class="seg-ctl" role="group" aria-label="Preview size">
              <button type="button" data-dev="desktop" aria-pressed="true">Desktop</button>
              <button type="button" data-dev="phone" aria-pressed="false">Phone</button>
            </div>
            <div class="seg-ctl" role="group" aria-label="Page">
              ${(Object.keys(PAGE_NAMES) as PageId[]).map((p, i) => `<button type="button" data-page="${p}" aria-pressed="${i === 0}">${PAGE_NAMES[p]}</button>`).join('')}
            </div>
            <div class="cfg-re" hidden>
              <button type="button" class="re-chip" data-re="page">↻ Page</button>
              <button type="button" class="re-chip" data-re="site">↻ Website</button>
            </div>
          </div>
          <div class="cfg-card"><div class="cfg-preview"></div><span class="cfg-glint"></span><span class="drop-line" hidden></span></div>
          <p class="cfg-caption"><span class="dot"></span><span class="cap-name"></span></p>
        </div>
        <div class="cfg-rail">
          <div class="cfg-track">
            ${panels.map((p, i) => `
              <article class="panel" data-i="${i}" aria-label="Step ${p.n}">
                <div class="panel-in">
                  <div class="panel-top"><span class="panel-n">${p.n}</span>${p.section ? reChip(p.section) : ''}</div>
                  <h2 class="panel-q">${p.q}</h2>
                  ${p.body}
                  <p class="panel-note" aria-live="polite"></p>
                </div>
              </article>`).join('')}
          </div>
        </div>
      </div>
    </div>`;

  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const previewHost = $('.cfg-preview');
  const card = $('.cfg-card');
  const track$ = $('.cfg-track');
  const cur = $('.cur');
  const bar = $('.cfg-bar i');
  const notes = [...root.querySelectorAll<HTMLElement>('.panel-note')];
  const capName = $('.cap-name');
  const nameInput = $<HTMLInputElement>('#bizName');
  const panelEls = [...root.querySelectorAll<HTMLElement>('.panel')];
  const inners = panelEls.map((p) => p.querySelector<HTMLElement>('.panel-in')!);

  // ---------- preview ----------
  const isPhoneViewport = () => window.matchMedia('(max-width: 820px)').matches;
  let device: Device = isPhoneViewport() ? 'phone' : 'desktop';
  let page: PageId = 'home';
  let preview = createPreview(previewHost, getState(), { device, page, scroll: true });
  setBusyHook((ms) => preview.busy(ms));
  const setDevice = (d: Device) => {
    if (d === device) return;
    device = d;
    preview.destroy();
    preview = createPreview(previewHost, getState(), { device, page, scroll: true });
    card.classList.toggle('is-phone', d === 'phone');
    root.querySelectorAll<HTMLButtonElement>('[data-dev]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.dev === d)));
    if (!isCalm()) gsap.from(card, { rotationY: d === 'phone' ? -25 : 25, opacity: 0.3, duration: 0.8, ease: 'expo.out' });
  };
  const setPage = (p: PageId) => {
    page = p;
    preview.setPage(p);
    root.querySelectorAll<HTMLButtonElement>('[data-page]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.page === p)));
    structure.refresh();
  };
  card.classList.toggle('is-phone', device === 'phone');
  root.querySelectorAll<HTMLButtonElement>('[data-dev]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.dev === device));
    b.addEventListener('click', () => setDevice(b.dataset.dev as Device));
  });
  root.querySelectorAll<HTMLButtonElement>('[data-page]').forEach((b) => b.addEventListener('click', () => setPage(b.dataset.page as PageId)));

  const api: ConfiguratorApi = { preview: () => preview, page: () => page, setPage, relayout: () => relayout() };
  const structure = mountStructure($('.struct'), api);
  const voice = mountVoice($('.voice'), api);

  // ---------- sync UI with state ----------
  const renderSubs = (s: DesignState) => {
    const subs = industries[s.industry].subs;
    $('[data-subs]').innerHTML = Object.entries(subs).map(([k, v]) => chip('sub', k, v.name)).join('');
  };
  const renderShapes = (s: DesignState) => {
    $('[data-shapes]').innerHTML = (Object.keys(layouts) as LayoutId[])
      .filter((l) => !(s.structured && layouts[l].free))
      .map((l) => chip('layout', l, layouts[l].name)).join('');
  };
  const renderLogo = (s: DesignState) => {
    const prev = $('.logo-prev');
    prev.innerHTML = s.logo.kind === 'gen' ? logoSVG(s, s.logo.style, 44) : s.logo.kind === 'upload' && getUploadedLogo() ? `<img src="${getUploadedLogo()}" alt="">` : '';
    prev.classList.toggle('is-empty', s.logo.kind === 'none');
    $('[data-act="logo-gen"]').textContent = s.logo.kind === 'gen' ? 'Try another logo' : 'Create a logo';
    $('[data-act="logo-clear"]').hidden = s.logo.kind === 'none';
  };
  let lastIndustry = '';
  let lastStructured: boolean | null = null;
  const sync = (s: DesignState) => {
    if (s.industry !== lastIndustry) { renderSubs(s); lastIndustry = s.industry; }
    if (s.structured !== lastStructured) {
      renderShapes(s);
      root.querySelectorAll<HTMLElement>('.re-chip[data-section], .cfg-re').forEach((el) => { el.hidden = !s.structured; });
      lastStructured = s.structured;
    }
    root.querySelectorAll<HTMLButtonElement>('.opt[data-g]').forEach((b) => {
      const g = b.dataset.g as keyof DesignState;
      b.setAttribute('aria-pressed', String(String(s[g] ?? '') === b.dataset.v));
    });
    notes.forEach((n, i) => { n.textContent = panels[i].note(s); n.hidden = !n.textContent; });
    const ce = $('.custom-ed');
    ce.hidden = s.palette !== 'custom';
    if (s.palette === 'custom' && s.custom) ce.querySelectorAll<HTMLInputElement>('[data-cc]').forEach((i) => { i.value = s.custom![i.dataset.cc as keyof typeof s.custom]; });
    renderLogo(s);
    capName.textContent = `${s.business.trim() || 'Your Business'} · ${feels[s.feel].name} · ${paletteOf(s).name} · ${layouts[s.layout].name}`;
    if (document.activeElement !== nameInput) nameInput.value = s.business;
  };
  sync(getState());

  // ---------- events ----------
  root.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement;
    const b = t.closest<HTMLButtonElement>('.opt[data-g]');
    if (b) {
      const g = b.dataset.g!, v = b.dataset.v!;
      const s = getState();
      if (g === 'feel') setState(stateFromFeel(s, v as FeelId));
      else if (g === 'industry') {
        const industry = v as IndustryId;
        setState({ industry, sub: '', pages: s.structured ? s.pages : defaultPages(industry, s.layout) });
        relayout();
      } else if (g === 'sub') setState({ sub: s.sub === v ? '' : v });
      else if (g === 'palette') {
        if (v === 'custom') { const p = paletteOf(s); setState({ palette: 'custom', custom: s.custom ?? { bg: p.bg, text: p.text, accent: p.accent, accent2: p.accent2 } }); relayout(); }
        else setState({ palette: v as PaletteId });
      } else if (g === 'motion') setState({ motion: v as MotionId, dimension: motions[v as MotionId].dimension });
      else if (g === 'dimension') setState({ dimension: v as DimensionId });
      else if (g === 'layout') setState(applyLayout(s, v as LayoutId));
      track('design_choice', { group: g, value: v });
      if (!isCalm()) gsap.fromTo(b, { scale: 0.92 }, { scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.45)' });
      return;
    }
    const sec = t.closest<HTMLButtonElement>('.re-chip[data-section]');
    if (sec) { redesignSection(sec.dataset.section as SectionKey); return; }
    const re = t.closest<HTMLButtonElement>('[data-re]');
    if (re) { re.dataset.re === 'page' ? redesignPage(page) : redesignSite(); return; }
    const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'industry-request') {
      track('industry_request_open');
      await openLeadModal({
        type: 'industry_request', eyebrow: 'Custom industry', title: 'Tell us what you do.',
        lede: 'We’ll build your industry into the studio and walk you through a design made for it.',
        ask: 'e.g. Mobile dog grooming for busy families', askLabel: 'Your industry', submit: 'Send it', done: 'Got it. Your industry is on our board.',
      });
    } else if (act === 'logo-gen') {
      const s = getState();
      setState({ logo: { kind: 'gen', style: s.logo.kind === 'gen' ? (s.logo.style + 1) % LOGO_STYLES : Math.floor(Math.random() * LOGO_STYLES) } });
    } else if (act === 'logo-clear') {
      setUploadedLogo(null); setState({ logo: { kind: 'none' } });
    }
  });
  root.querySelector<HTMLInputElement>('[data-act="logo-upload"]')!.addEventListener('change', (e) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f || f.size > 3_000_000) return;
    setUploadedLogo(URL.createObjectURL(f));
    setState({ logo: { kind: 'upload' } });
    track('logo_upload');
  });
  root.querySelectorAll<HTMLInputElement>('[data-cc]').forEach((i) => i.addEventListener('input', () => {
    const s = getState();
    if (!s.custom) return;
    setState({ custom: { ...s.custom, [i.dataset.cc!]: i.value } });
  }));
  let nameTimer = 0;
  nameInput.addEventListener('input', () => {
    clearTimeout(nameTimer);
    nameTimer = window.setTimeout(() => setState({ business: nameInput.value.slice(0, 40) }), 240);
  });

  subscribe((s, prev) => {
    sync(s);
    void prev;
    preview.set(s);
    const [c1, c2, c3, en] = backdropFor(s);
    stage.setPalette(c1, c2, c3, en);
    structure.refresh();
    voice.refresh();
  });

  // ---------- side-scroll with vertical reading room ----------
  // Each step gets as much vertical scroll as its content needs, then the track slides to the next.
  const n = panels.length;
  let overflow: number[] = [];
  let T = 0;
  let total = 0;
  const measure = () => {
    T = Math.round(window.innerHeight * 0.85);
    overflow = panelEls.map((p, i) => Math.max(0, inners[i].scrollHeight - p.clientHeight + 24));
    const hold = Math.round(window.innerHeight * 0.25);
    total = overflow.reduce((a, o) => a + o + hold, 0) + T * (n - 1);
    root.style.height = `${window.innerHeight + total}px`;
  };
  const locate = (y: number) => {
    const hold = Math.round(window.innerHeight * 0.25);
    let rest = y;
    for (let i = 0; i < n; i++) {
      const win = overflow[i] + hold;
      if (rest <= win || i === n - 1) return { x: i, inner: Math.min(overflow[i], Math.max(0, rest - hold / 2)), i, trans: false };
      rest -= win;
      if (rest < T) return { x: i + rest / T, inner: overflow[i], i, trans: true, t0: y - rest, t1: y - rest + T };
      rest -= T;
    }
    return { x: n - 1, inner: 0, i: n - 1, trans: false };
  };
  const apply = (y: number, velocity = 0) => {
    const L = locate(y);
    const x = L.x;
    track$.style.transform = `translate3d(${-x * 100}%,0,0)`;
    const idx = Math.round(x);
    cur.textContent = `0${idx + 1}`;
    bar.style.transform = `scaleX(${(idx + 1) / n})`;
    panelEls.forEach((el, i) => {
      const d = Math.abs(i - x);
      el.style.opacity = String(Math.max(0.06, 1 - d * 1.1));
      el.style.transform = `rotateY(${(i - x) * -24}deg) translateZ(${-d * 110}px)`;
      el.style.pointerEvents = d < 0.3 ? 'auto' : 'none';
      el.style.zIndex = d < 0.5 ? '2' : '1';
      el.inert = d > 0.5;
      inners[i].style.transform = `translate3d(0,${-(i < L.i ? overflow[i] : i === L.i ? L.inner : 0)}px,0)`;
    });
    if (!isCalm()) {
      const v = velocity / 2400;
      gsap.to(card, { rotationY: -7 + Math.max(-12, Math.min(12, v * 10)) + (x - (n - 1) / 2) * 2.5, rotationX: 3, duration: 0.6, overwrite: 'auto' });
    }
  };
  measure();
  const st = ScrollTrigger.create({
    trigger: root,
    start: 'top top',
    end: 'bottom bottom',
    scrub: isCalm() ? true : 0.7,
    snap: {
      snapTo: (v: number) => {
        const y = v * total;
        const L = locate(y);
        if (!L.trans || L.t0 === undefined || L.t1 === undefined) return v;
        return (y - L.t0 < L.t1 - y ? L.t0 : L.t1) / total;
      },
      inertia: false, duration: { min: 0.25, max: 0.7 }, ease: 'power2.inOut', delay: 0.1,
    },
    onEnter: () => { const [c1, c2, c3, en] = backdropFor(getState()); stage.setPalette(c1, c2, c3, en); },
    onLeaveBack: () => stage.setPalette('#06070a', '#b8892a', '#f3ebdd', 1),
    onUpdate: (self) => apply(self.progress * total, self.getVelocity()),
  });
  let relayTimer = 0;
  const relayout = () => {
    clearTimeout(relayTimer);
    relayTimer = window.setTimeout(() => { measure(); ScrollTrigger.refresh(); apply(st.progress * total); }, 60);
  };
  window.addEventListener('resize', relayout);
  document.fonts?.ready.then(relayout);
  apply(0);

  window.addEventListener('pointermove', (e) => {
    if (isCalm()) return;
    const mx = e.clientX / window.innerWidth - 0.5, my = e.clientY / window.innerHeight - 0.5;
    gsap.to(root.querySelector('.cfg-glint'), { x: mx * 240, y: my * 160, duration: 0.8, overwrite: 'auto' });
  }, { passive: true });

  return api;
}
