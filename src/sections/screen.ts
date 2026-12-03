import gsap from 'gsap';
import { SCREEN_PX_H, SCREEN_PX_W } from '../core/stage';
import { isCalm } from '../core/motionPref';
import type { Arrival } from '../core/store';

// The page that lives on the monitor's glass: a site designing itself in front of you.
// Wireframes draw, a designer's cursor places each component, then the real thing snaps in.

const COLS = 8, ROWS = 5;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export interface ScreenHandle { el: HTMLElement; setProgress(p: number): void; playIntro(): void }

export function createScreen(logoSrc: string, arrival: Arrival): ScreenHandle {
  const el = document.createElement('div');
  el.className = 'scr';
  el.style.width = `${SCREEN_PX_W}px`;
  el.style.height = `${SCREEN_PX_H}px`;
  const kicker = arrival.kind === 'prospect' && arrival.business
    ? `A first look, designed for ${esc(arrival.business)}`
    : 'Web design &amp; development · Wilmington, Delaware';

  el.innerHTML = `
    <div class="scr-grid"></div>
    <div class="scr-chrome"><span class="dots"><i></i><i></i><i></i></span><span class="url">studio · delaware dev &amp; design</span><span class="code">&lt;/&gt;</span></div>
    <nav class="scr-nav c" data-c="nav"><span class="brand"><img src="${logoSrc}" alt="" width="44" height="44">Delaware Dev &amp; Design</span>
      <span class="links"><b>Work</b><b>Process</b><b class="pill">Start a design</b></span></nav>
    <div class="scr-hero">
      <div class="scr-kicker c" data-c="kicker">${kicker}</div>
      <h1 class="scr-h1 c" data-c="h1"><span class="l1">Welcome to</span><span class="l2">Delaware Dev <em>&amp;</em> Design</span></h1>
      <p class="scr-p c" data-c="p">Websites that make a local business look like the biggest name in town. Scroll, and build yours.</p>
      <div class="scr-ctas c" data-c="ctas"><span class="btn">Design yours ↓</span><span class="ghost">See the work</span></div>
    </div>
    <div class="scr-cards">
      <div class="scr-card c" data-c="c1"><span class="ic">◇</span><b>Design</b><small>Visual systems built around how your customers decide.</small></div>
      <div class="scr-card c" data-c="c2"><span class="ic">&lt;/&gt;</span><b>Develop</b><small>Fast, hand-coded sites that hold up on any phone.</small></div>
      <div class="scr-card c" data-c="c3"><span class="ic">↗</span><b>Grow</b><small>Found on Google, remembered by the people who visit.</small></div>
    </div>
    <div class="scr-sel"><i class="h tl"></i><i class="h tr"></i><i class="h bl"></i><i class="h br"></i><span class="tag">Frame</span></div>
    <svg class="scr-cursor" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 2l15 10-6.5 1.5L9 20z"/></svg>
    <div class="scr-tiles">${Array.from({ length: COLS * ROWS }, () => '<i></i>').join('')}</div>
    <div class="scr-out"><span>Now</span><strong>design yours.</strong></div>`;

  const comps = [...el.querySelectorAll<HTMLElement>('.c')];
  const sel = el.querySelector<HTMLElement>('.scr-sel')!;
  const tag = sel.querySelector<HTMLElement>('.tag')!;
  const cursor = el.querySelector<SVGElement>('.scr-cursor')!;
  const tiles = [...el.querySelectorAll<HTMLElement>('.scr-tiles i')];
  const out = el.querySelector<HTMLElement>('.scr-out')!;
  const labels: Record<string, string> = {
    nav: 'Nav · Flex row', kicker: 'Eyebrow · 22px', h1: 'H1 · Display 128', p: 'Body · 30/1.4',
    ctas: 'Button group', c1: 'Card · Design', c2: 'Card · Develop', c3: 'Card · Grow',
  };

  const rectOf = (c: HTMLElement) => {
    // offset relative to the screen root, ignoring transforms
    let x = 0, y = 0, n: HTMLElement | null = c;
    while (n && n !== el) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent as HTMLElement | null; }
    return { x, y, w: c.offsetWidth, h: c.offsetHeight };
  };

  let introTl: gsap.core.Timeline | null = null;
  const playIntro = () => {
    introTl?.kill();
    if (isCalm()) { gsap.set(comps, { opacity: 1, y: 0, clipPath: 'inset(0 0 0% 0)' }); gsap.set([sel, cursor], { opacity: 0 }); return; }
    const tl = gsap.timeline({ delay: 0.35 });
    introTl = tl;
    gsap.set(comps, { opacity: 0, y: 24, clipPath: 'inset(0 0 100% 0)' });
    gsap.set(cursor, { x: 1300, y: 900, opacity: 0 });
    gsap.set(sel, { opacity: 0 });
    tl.from(el.querySelector('.scr-grid'), { opacity: 0, duration: 0.6 })
      .from(el.querySelector('.scr-chrome'), { y: -60, opacity: 0, duration: 0.5, ease: 'power3.out' }, '<0.1')
      .to(cursor, { opacity: 1, duration: 0.2 });
    comps.forEach((c) => {
      const r = rectOf(c);
      tl.to(cursor, { x: r.x + r.w * 0.7, y: r.y + r.h * 0.6, duration: 0.42, ease: 'power2.inOut' })
        .add(() => { tag.textContent = labels[c.dataset.c!] ?? 'Frame'; })
        .to(sel, { opacity: 1, x: r.x - 8, y: r.y - 8, width: r.w + 16, height: r.h + 16, duration: 0.3, ease: 'power3.out' }, '<0.15')
        .to(cursor, { scale: 0.8, duration: 0.08, yoyo: true, repeat: 1 })
        .to(c, { opacity: 1, y: 0, clipPath: 'inset(0 0 0% 0)', duration: 0.5, ease: 'power3.out' }, '<');
    });
    const h1 = rectOf(el.querySelector<HTMLElement>('.scr-h1')!);
    tl.add(() => { tag.textContent = labels.h1; })
      .to(sel, { x: h1.x - 8, y: h1.y - 8, width: h1.w + 16, height: h1.h + 16, duration: 0.6, ease: 'power3.inOut' })
      .to(cursor, { x: h1.x + h1.w + 40, y: h1.y + h1.h + 20, duration: 0.8, ease: 'power2.inOut' }, '<')
      .to(cursor, { x: '+=30', y: '+=-18', duration: 2.4, ease: 'sine.inOut', yoyo: true, repeat: -1 });
  };

  // Scroll-scrubbed outro: the screen's surface re-assembles itself, tile by tile, into the studio floor.
  const order = tiles.map((_, i) => {
    const cx = (i % COLS) - (COLS - 1) / 2, cy = Math.floor(i / COLS) - (ROWS - 1) / 2;
    return Math.hypot(cx, cy * 1.4);
  });
  const maxD = Math.max(...order);
  const setProgress = (p: number) => {
    const k = Math.min(1, Math.max(0, (p - 0.5) / 0.22));
    tiles.forEach((t, i) => {
      const local = Math.min(1, Math.max(0, k * 1.6 - (order[i] / maxD) * 0.6));
      const e = 1 - Math.pow(1 - local, 3);
      t.style.opacity = String(e);
      t.style.transform = `rotateX(${(-90 + 90 * e).toFixed(2)}deg)`;
    });
    const o = Math.min(1, Math.max(0, (p - 0.62) / 0.08)) * (1 - Math.min(1, Math.max(0, (p - 0.9) / 0.05)));
    out.style.opacity = String(o);
    out.style.transform = `translateY(${(1 - o) * 40}px) scale(${0.96 + o * 0.04})`;
  };

  const orient = () => el.classList.toggle('scr--portrait', window.innerWidth / window.innerHeight < 0.9);
  window.addEventListener('resize', orient);
  orient();
  setProgress(0);
  return { el, setProgress, playIntro };
}
