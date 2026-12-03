// Building blocks for the visitor's site. Each segment type has a few visual variants and three sizes.
import { copyFor, industries, layouts, type DesignState, type IndustryId, type LayoutId } from './themes';

export type SegType =
  | 'hero' | 'services' | 'about' | 'reviews' | 'gallery' | 'process' | 'cta' | 'contact' | 'booking'
  | 'pricing' | 'faq' | 'team' | 'menu' | 'listings' | 'beforeafter' | 'schedule' | 'shop' | 'badges'
  | 'areas' | 'emergency';
export type SegSize = 'S' | 'M' | 'L';
export interface Seg { t: SegType; v: number; s: SegSize }
export type PageId = 'home' | 'services' | 'about' | 'contact';

export const PAGE_NAMES: Record<PageId, string> = { home: 'Home', services: 'Services', about: 'About', contact: 'Contact' };
export const MAX_SEGS = 4;

export const segDefs: Record<SegType, { name: string; blurb: string; variants: number; icon: string }> = {
  hero:        { name: 'Hero',            blurb: 'The first screen people see', variants: 5, icon: 'M3 5h18v10H3zM6 19h12' },
  services:    { name: 'Services',        blurb: 'What you do, at a glance',     variants: 3, icon: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z' },
  about:       { name: 'Our story',       blurb: 'Who is behind the business',  variants: 2, icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0' },
  reviews:     { name: 'Reviews',         blurb: 'Your Google reviews, live',   variants: 2, icon: 'M12 3l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.4 6.8 19.2l1-5.9L3.5 9.2l5.9-.8z' },
  gallery:     { name: 'Gallery',         blurb: 'Show the work',               variants: 3, icon: 'M3 5h18v14H3zM3 15l5-5 4 4 3-3 6 6' },
  process:     { name: 'How it works',    blurb: 'Three steps to yes',          variants: 2, icon: 'M4 12h4m4 0h4m4 0h0M6 12a2 2 0 1 0 0 .1M14 12a2 2 0 1 0 0 .1' },
  cta:         { name: 'Call to action',  blurb: 'The big ask',                 variants: 3, icon: 'M4 8h16v8H4zM14 12h3m-2-2l2 2-2 2' },
  contact:     { name: 'Contact & map',   blurb: 'Form, phone, directions',     variants: 2, icon: 'M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12zM12 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4z' },
  booking:     { name: 'Online booking',  blurb: 'Pick a time, done',           variants: 2, icon: 'M4 6h16v14H4zM4 10h16M9 3v4m6-4v4' },
  pricing:     { name: 'Pricing',         blurb: 'Packages people can compare', variants: 2, icon: 'M12 3v18M16 7H10a2 2 0 0 0 0 4h4a2 2 0 0 1 0 4H8' },
  faq:         { name: 'FAQ',             blurb: 'Answer it before they ask',   variants: 2, icon: 'M9 9a3 3 0 1 1 4 2.8c-.6.3-1 .9-1 1.6V15M12 19h.01' },
  team:        { name: 'Meet the team',   blurb: 'Faces people can trust',      variants: 2, icon: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20a6 6 0 0 1 12 0m-2 0a6 6 0 0 1 10 0' },
  menu:        { name: 'Menu',            blurb: 'Dishes and drinks',           variants: 2, icon: 'M6 4h12v16H6zM9 8h6M9 12h6M9 16h4' },
  listings:    { name: 'Listings',        blurb: 'Featured properties',         variants: 2, icon: 'M3 11l9-7 9 7M6 10v10h12V10' },
  beforeafter: { name: 'Before & after',  blurb: 'Drag to compare',             variants: 2, icon: 'M3 5h18v14H3zM12 5v14M9 12h-3m12 0h-3' },
  schedule:    { name: 'Class schedule',  blurb: 'The week at a glance',        variants: 2, icon: 'M4 5h16v15H4zM4 9h16M9 9v11M14 9v11' },
  shop:        { name: 'Shop',            blurb: 'Products people can buy',     variants: 2, icon: 'M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2' },
  badges:      { name: 'Credentials',     blurb: 'Licensed, insured, proven',   variants: 2, icon: 'M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6zM9 12l2 2 4-4' },
  areas:       { name: 'Service areas',   blurb: 'Towns you cover',             variants: 2, icon: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14m6-12v14' },
  emergency:   { name: 'Emergency bar',   blurb: 'Call-now strip for urgent jobs', variants: 1, icon: 'M12 3l9 16H3zM12 10v4M12 17h.01' },
};
// After a visitor unlocks more blocks: one of each block type per page (no duplicates).
export const MAX_SEGS_UNLOCKED = Object.keys(segDefs).length;

export function defaultPages(industry: IndustryId, layout: LayoutId): { id: PageId; segs: Seg[] }[] {
  const ind = industries[industry];
  const L = layouts[layout];
  const m = ind.must.filter((t) => t !== 'hero');
  const seg = (t: SegType, s: SegSize = 'M', v = 0): Seg => ({ t, v: t === 'hero' ? L.hero : t === 'services' ? L.services : v, s });
  const uniq = (xs: Seg[]) => xs.filter((x, i) => xs.findIndex((y) => y.t === x.t) === i).slice(0, MAX_SEGS);
  return [
    { id: 'home', segs: uniq([seg('hero', 'L'), seg(m[0]), seg(m[1]), seg('cta', 'S')]) },
    { id: 'services', segs: uniq([seg(ind.must.includes('services') ? 'services' : m[0], 'M', 1), seg('process'), seg('faq'), seg('cta', 'S', 1)]) },
    { id: 'about', segs: uniq([seg('about', 'L'), seg('team'), seg('reviews'), seg('cta', 'S', 2)]) },
    { id: 'contact', segs: uniq([seg('contact', 'L'), seg(ind.must.includes('areas') || ind.nice.includes('areas') ? 'areas' : 'faq'), seg('booking', 'M')]) },
  ];
}

// ---------- rendering ----------
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ico = (d: string, cls = 'pv-ico') => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true"><path d="${d}"/></svg>`;
const stars = '<span class="pv-stars">★★★★★</span>';

export function art(s: DesignState, extra = ''): string {
  const c = copyFor(s);
  const glyph = `<svg viewBox="0 0 24 24" class="pv-glyph" aria-hidden="true"><path d="${c.glyph}"/></svg>`;
  if (s.dimension === '3ds' || s.dimension === '3dd') {
    return `<div class="pv-art pv-art--3d ${s.dimension === '3dd' ? 'is-live' : ''} ${extra}"><span class="pv-gridlines"></span>
      <div class="obj"><i class="pl p1"></i><i class="pl p2"></i><i class="pl p3">${glyph}</i><i class="ring"></i></div>
      <span class="pv-chip">${esc(c.proof)}</span></div>`;
  }
  return `<div class="pv-art ${s.dimension === '2dd' ? 'is-live' : ''} ${extra}"><span class="pv-orb"></span><span class="pv-orb pv-orb--2"></span>
    <span class="pv-gridlines"></span>${glyph}<span class="pv-chip">${esc(c.proof)}</span></div>`;
}

const btns = (cta: string, ghost = 'Call now') =>
  `<span class="pv-row"><span class="pv-btn">${esc(cta)}</span><span class="pv-ghost">${esc(ghost)}</span></span>`;

export function renderSeg(seg: Seg, s: DesignState): string {
  const c = copyFor(s);
  const v = seg.v % segDefs[seg.t].variants;
  switch (seg.t) {
    case 'hero': {
      const copy = `<span class="pv-tag">${esc(c.tag)}</span><h3 class="pv-h">${esc(c.headline)}</h3><p class="pv-sub">${esc(c.sub)}</p>${btns(c.cta)}`;
      if (v === 0) return `<div class="h h0">${art(s, 'bgart')}<div class="pv-copy center">${copy}</div></div>`;
      if (v === 1) return `<div class="h h1"><div class="pv-copy">${copy}</div>${art(s)}</div>`;
      if (v === 2) return `<div class="h h2"><h3 class="pv-h xl">${esc(c.headline)}</h3><div class="h2-row">${art(s)}<div class="pv-copy"><span class="pv-tag">${esc(c.tag)}</span><p class="pv-sub">${esc(c.sub)}</p>${btns(c.cta)}</div></div></div>`;
      if (v === 3) return `<div class="h h3"><div class="pv-copy cell">${copy}</div>${art(s, 'cell')}<div class="cell mini"><b>${stars}</b><small>${esc(c.proof)}</small></div><div class="cell mini acc"><b>${esc(c.services[0])}</b><small>${esc(c.cta)} →</small></div></div>`;
      return `<div class="h h4">${art(s, 'bgart full')}<div class="pv-copy glass">${copy}</div></div>`;
    }
    case 'services': {
      const items = c.services.map((x, i) => ({ x, i }));
      if (v === 1) return `<div class="svc-list">${items.map(({ x, i }) => `<div class="row"><span class="pv-num">0${i + 1}</span><h4>${esc(x)}</h4><p>Done right, explained clearly, priced up front.</p><span class="pv-arrow">→</span></div>`).join('')}</div>`;
      if (v === 2) return `<div class="svc-icons"><h4 class="pv-h2">What we do</h4><div class="grid">${items.map(({ x, i }) => `<div class="ic">${ico(segDefs[(['services', 'process', 'badges'] as SegType[])[i]].icon)}<b>${esc(x)}</b></div>`).join('')}</div></div>`;
      return `<div class="svc-cards">${items.map(({ x, i }) => `<div class="pv-card"><span class="pv-num">0${i + 1}</span><h4>${esc(x)}</h4><p>Done right, explained clearly, priced up front.</p><span class="pv-arrow">→</span></div>`).join('')}</div>`;
    }
    case 'about':
      if (v === 1) return `<div class="about-q"><span class="pv-tag">Our story</span><blockquote class="pv-h2">“We started ${esc(displayName(s))} to do the job the way we’d want it done at our own place.”</blockquote><small>The founder, ${esc(c.name)}</small></div>`;
      return `<div class="about-split"><div class="photo">${art(s)}</div><div class="pv-copy"><span class="pv-tag">Our story</span><h4 class="pv-h2">Local, owned, and proud of it.</h4><p class="pv-sub">Your story goes here: how you started, who you serve, and why people keep calling you back.</p></div></div>`;
    case 'reviews':
      if (v === 1) return `<div class="rev-big">${stars}<blockquote class="pv-h2">Your best Google review, front and center.</blockquote><small>Pulled in automatically from your Google profile</small></div>`;
      return `<div class="rev-cards"><h4 class="pv-h2">What customers say</h4><div class="grid">${[1, 2, 3].map(() => `<div class="pv-card">${stars}<p>A real review from your Google profile appears here.</p><small>Verified customer</small></div>`).join('')}</div></div>`;
    case 'gallery': {
      const n = v === 2 ? 5 : 6;
      return `<div class="gal gal${v}">${Array.from({ length: n }, (_, i) => `<i class="g g${i}"></i>`).join('')}</div>`;
    }
    case 'process':
      return `<div class="proc ${v ? 'proc-v' : ''}"><h4 class="pv-h2">How it works</h4><div class="steps">${['Tell us what you need', 'Get a clear quote', 'We get it done'].map((x, i) => `<div class="st"><span class="dot">${i + 1}</span><b>${x}</b></div>`).join('')}</div></div>`;
    case 'cta':
      if (v === 1) return `<div class="cta-split"><h4 class="pv-h2">Ready when you are.</h4><span class="fake-in">Your email</span><span class="pv-btn">${esc(c.cta)}</span></div>`;
      if (v === 2) return `<div class="cta-big"><h4 class="pv-h xl2">Let’s get started.</h4><span class="pv-btn">${esc(c.cta)}</span></div>`;
      return `<div class="pv-cta"><h4>Ready when you are.</h4><span class="pv-btn inv">${esc(c.cta)}</span></div>`;
    case 'contact': {
      const map = `<div class="map"><span class="pv-gridlines"></span><i class="road r1"></i><i class="road r2"></i><span class="pin">${ico('M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z')}</span></div>`;
      if (v === 1) return `<div class="contact c1">${map}<div class="cards">${['Call', 'Email', 'Hours'].map((x) => `<div class="pv-card"><b>${x}</b><small>${x === 'Hours' ? 'Mon–Sat · 7a–6p' : x === 'Call' ? '(302) 555-0100' : 'hello@yourbusiness.com'}</small></div>`).join('')}</div></div>`;
      return `<div class="contact c0"><div class="form"><h4 class="pv-h2">Get in touch</h4><span class="fake-in">Name</span><span class="fake-in">Phone</span><span class="fake-in tall">How can we help?</span><span class="pv-btn">Send</span></div>${map}</div>`;
    }
    case 'booking':
      if (v === 1) return `<div class="book b1"><h4 class="pv-h2">Book online</h4><div class="chips">${c.services.map((x, i) => `<span class="chip ${i === 0 ? 'on' : ''}">${esc(x)}</span>`).join('')}</div><div class="chips">${['9:00', '10:30', '1:00', '3:30', '5:00'].map((x, i) => `<span class="chip t ${i === 2 ? 'on' : ''}">${x}</span>`).join('')}</div><span class="pv-btn">Confirm</span></div>`;
      return `<div class="book b0"><h4 class="pv-h2">Pick a time</h4><div class="cal">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => `<div class="day"><b>${d}</b>${[0, 1, 2].map((j) => `<i class="${(i + j) % 4 === 0 ? 'on' : ''}"></i>`).join('')}</div>`).join('')}</div></div>`;
    case 'pricing':
      return `<div class="price p${v}"><h4 class="pv-h2">Simple pricing</h4><div class="grid">${['Basic', 'Plus', 'Pro'].map((x, i) => `<div class="pv-card ${i === 1 ? 'hot' : ''}"><b>${x}</b><span class="amt">$—</span><small>${esc(c.services[i])}</small><span class="pv-btn sm">Choose</span></div>`).join('')}</div></div>`;
    case 'faq':
      return `<div class="faq f${v}"><h4 class="pv-h2">Questions, answered</h4>${['How soon can you start?', 'Are you licensed and insured?', 'Do you offer free estimates?', 'What areas do you serve?'].map((q, i) => `<div class="q ${i === 0 ? 'open' : ''}"><b>${q}</b><span>${i === 0 ? '–' : '+'}</span>${i === 0 ? '<p>Usually within the week. Call and we will find a time that works.</p>' : ''}</div>`).join('')}</div>`;
    case 'team':
      return `<div class="team t${v}"><h4 class="pv-h2">Meet the team</h4><div class="grid">${['Owner', 'Lead', 'Specialist', 'Office'].map((r, i) => `<div class="mem"><span class="av">${'ABCD'[i]}</span><b>Your teammate</b><small>${r}</small></div>`).join('')}</div></div>`;
    case 'menu':
      return `<div class="menu m${v}"><h4 class="pv-h2">On the menu</h4><div class="cols">${['Starters', 'Mains'].map((col) => `<div><b class="ttl">${col}</b>${['House favorite', 'Seasonal special', 'Chef’s pick'].map((x) => `<div class="item"><span>${x}</span><i></i><span>$—</span></div>`).join('')}</div>`).join('')}</div></div>`;
    case 'listings':
      return `<div class="list l${v}"><h4 class="pv-h2">Featured</h4><div class="grid">${[0, 1, 2].map((i) => `<div class="pv-card"><i class="img g g${i + 1}"></i><b>$—</b><small>3 bd · 2 ba · ${['Wilmington', 'Newark', 'Hockessin'][i]}</small></div>`).join('')}</div></div>`;
    case 'beforeafter':
      return `<div class="ba"><i class="g g2 before"></i><i class="g g4 after"></i><span class="handle"><i></i></span><small class="lb l">Before</small><small class="lb r">After</small></div>`;
    case 'schedule':
      return `<div class="sched"><h4 class="pv-h2">This week</h4><div class="cal">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => `<div class="day"><b>${d}</b>${[0, 1].map((j) => `<span class="cls ${(i + j) % 3 === 0 ? 'acc' : ''}">${esc(c.services[(i + j) % 3])}<small>${6 + j * 11}:00</small></span>`).join('')}</div>`).join('')}</div></div>`;
    case 'shop':
      return `<div class="shop s${v}"><h4 class="pv-h2">New arrivals</h4><div class="grid">${[0, 1, 2, 3].map((i) => `<div class="prod"><i class="img g g${i}"></i><b>Product name</b><small>$—</small></div>`).join('')}</div></div>`;
    case 'badges':
      return `<div class="badges b${v}">${['Licensed', 'Insured', 'Locally owned', 'Background-checked'].map((x) => `<span class="bd">${ico(segDefs.badges.icon)}${x}</span>`).join('')}</div>`;
    case 'areas':
      return `<div class="areas a${v}"><div class="pv-copy"><span class="pv-tag">Service areas</span><h4 class="pv-h2">Proudly local.</h4></div><div class="towns">${['Wilmington', 'Newark', 'Dover', 'Middletown', 'Hockessin', 'West Chester', 'Philadelphia', 'Media'].map((x) => `<span class="chip">${x}</span>`).join('')}</div></div>`;
    case 'emergency':
      return `<div class="emer">${ico(segDefs.emergency.icon)}<b>24/7 emergency service</b><span>Real person, right now</span><span class="pv-btn sm inv">Call now</span></div>`;
  }
}

export function displayName(s: DesignState): string {
  return s.business.trim() || 'Your Business';
}
