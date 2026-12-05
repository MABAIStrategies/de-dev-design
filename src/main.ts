import './styles/main.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import logoUrl from './assets/logo.webp';
import { createStage } from './core/stage';
import { site } from './data/config';
import { hydrateFromUrl } from './core/store';
import { isCalm, onCalmChange, setCalm } from './core/motionPref';
import { jumpTo, setScroller } from './core/nav';
import { track } from './core/track';
import { flushPendingLeads } from './core/leads';
import { createScreen } from './sections/screen';
import { mountConfigurator } from './sections/configurator';
import { mountRolodex } from './sections/rolodex';
import { mountSave } from './sections/save';

gsap.registerPlugin(ScrollTrigger);

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
document.querySelectorAll<HTMLImageElement>('.ld-logo, .brand-logo').forEach((i) => { i.src = logoUrl; });
$('.yr').textContent = String(new Date().getFullYear());

const arrival = hydrateFromUrl();
track('page_view', { arrival: arrival.kind });
void flushPendingLeads();

// --- WebGL stage + the live screen ---
const screen = createScreen(logoUrl, arrival);
let stage: ReturnType<typeof createStage> | null = null;
try {
  stage = createStage($<HTMLCanvasElement>('canvas.gl'), $('.css3d'), screen.el, site.backdrop);
} catch (err) {
  // No WebGL: keep the story, show the screen flat in the hero.
  document.documentElement.classList.add('no-gl');
  $('.hero-ui').prepend(screen.el);
  console.warn('WebGL unavailable', err);
}
const stageApi = stage ?? { setHeroProgress() {}, setPalette() {}, setScroll() {}, setMonitorVisible() {}, screenEl: screen.el };

// --- sections ---
mountConfigurator($('#design'), stageApi);
mountRolodex($('#work'));
mountSave($('#save'));

// --- smooth scroll ---
const lenis = new Lenis({ lerp: 0.08, wheelMultiplier: 0.78, touchMultiplier: 1.25 });
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add((t) => lenis.raf(t * 1000));
gsap.ticker.lagSmoothing(0);
setScroller((t, o) => lenis.scrollTo(t, { offset: o?.offset ?? 0, duration: o?.duration ?? 1.4, immediate: o?.immediate }), () => lenis.stop(), () => lenis.start());
document.addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest<HTMLElement>('[data-jump]');
  if (!a) return;
  e.preventDefault();
  jumpTo(a.dataset.jump!);
  track('nav_jump', { to: a.dataset.jump });
});

// --- hero choreography: push through the glass ---
// The configurator overlaps the last screen of the hero (negative margin) and surfaces out of the
// re-assembled glass as the camera finishes its push.
const cssLayer = $('.css3d');
const cfgPin = $('.cfg-pin');
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
ScrollTrigger.create({
  trigger: '#top', start: 'top top', end: 'bottom bottom', scrub: true,
  onUpdate: (st) => {
    const p = st.progress;
    stageApi.setHeroProgress(p);
    screen.setProgress(p);
    const out = clamp01((p - 0.94) / 0.06);
    cssLayer.style.opacity = String(1 - out);
    cfgPin.style.opacity = String(out);
    cfgPin.style.transform = `scale(${0.94 + out * 0.06})`;
    cfgPin.classList.toggle('is-hidden', out === 0);
    $('.hero-ui').style.opacity = String(1 - clamp01(p / 0.18));
  },
  onLeave: () => { stageApi.setMonitorVisible(false); cfgPin.style.opacity = '1'; cfgPin.style.transform = ''; cfgPin.classList.remove('is-hidden'); },
  onEnterBack: () => stageApi.setMonitorVisible(true),
});
ScrollTrigger.create({ start: 0, end: 'max', onUpdate: (st) => stageApi.setScroll(st.progress * 6) });

// --- topbar state ---
// Solid bar once past the hero edge, including at the very bottom (an end:'max' trigger goes inactive there).
ScrollTrigger.create({ start: 0, end: 'max', onUpdate: (st) => $('.topbar').classList.toggle('is-solid', st.scroll() > 80) });
$('.topbar').classList.toggle('is-solid', window.scrollY > 80);

// --- calm motion switch (opt-in accessibility) ---
const calmBtn = $<HTMLButtonElement>('.calm-btn');
const syncCalm = (c: boolean) => {
  calmBtn.setAttribute('aria-pressed', String(c));
  lenis.options.lerp = c ? 1 : 0.085;
};
syncCalm(isCalm());
calmBtn.addEventListener('click', () => { setCalm(!isCalm()); track('calm_toggle', { on: isCalm() }); });
onCalmChange(syncCalm);

// --- custom cursor (fine pointers) ---
if (window.matchMedia('(pointer: fine)').matches) {
  const cur = $('.cursor');
  document.documentElement.classList.add('has-cursor');
  const pos = { x: innerWidth / 2, y: innerHeight / 2 };
  const qx = gsap.quickTo(cur, 'x', { duration: 0.35, ease: 'power3' });
  const qy = gsap.quickTo(cur, 'y', { duration: 0.35, ease: 'power3' });
  window.addEventListener('pointermove', (e) => { pos.x = e.clientX; pos.y = e.clientY; qx(pos.x); qy(pos.y); cur.classList.add('is-live'); }, { passive: true });
  document.addEventListener('pointerover', (e) => {
    cur.classList.toggle('is-hot', !!(e.target as HTMLElement).closest('a, button, input, label, .rdx-scene'));
  });
}

// --- loader ---
const num = $('.ld-num');
const counter = { v: 0 };
const ready = Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 2500))]);
const tl = gsap.timeline();
tl.to('.ld-mark circle', { strokeDashoffset: 0, duration: 1.4, ease: 'power2.inOut' }, 0)
  .from('.ld-logo', { scale: 0.6, opacity: 0, rotate: -12, duration: 1, ease: 'expo.out' }, 0.2)
  .to(counter, { v: 100, duration: 1.4, ease: 'power2.inOut', onUpdate: () => { num.textContent = String(Math.round(counter.v)).padStart(2, '0'); } }, 0);
Promise.all([ready, tl.then()]).then(() => {
  gsap.timeline()
    .to('.ld-mark', { scale: 1.4, opacity: 0, duration: 0.6, ease: 'power2.in' })
    .to('.loader', { clipPath: 'inset(0 0 100% 0)', duration: 0.9, ease: 'expo.inOut' }, '<0.2')
    .add(() => { $('.loader').remove(); screen.playIntro(); })
    .from('.topbar', { y: -40, opacity: 0, duration: 0.8, ease: 'power3.out' })
    .from('.hero-side, .scroll-cue', { opacity: 0, y: 20, stagger: 0.1, duration: 0.8 }, '<');
  arrivalToast();
});

function arrivalToast() {
  const t = $('.toast');
  if (arrival.kind === 'saved') {
    t.innerHTML = `Welcome back${arrival.business ? `, ${arrival.business.replace(/</g, '&lt;')}` : ''}. Your design is loaded. <button type="button">Open it →</button>`;
  } else if (arrival.kind === 'prospect' && arrival.business) {
    t.innerHTML = `We started a design for ${arrival.business.replace(/</g, '&lt;')}. <button type="button">See it →</button>`;
  } else return;
  t.hidden = false;
  t.querySelector('button')!.addEventListener('click', () => { t.hidden = true; jumpTo(arrival.kind === 'saved' ? 'save' : 'design'); });
  gsap.from(t, { y: 40, opacity: 0, duration: 0.8, delay: 1.2, ease: 'power3.out' });
  setTimeout(() => { t.hidden = true; }, 14000);
}
