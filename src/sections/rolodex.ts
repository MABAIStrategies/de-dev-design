import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { rolodex } from '../data/designs';
import { industries } from '../data/themes';
import { createPreview } from '../core/preview';
import { getState, setState } from '../core/store';
import { jumpTo } from '../core/nav';
import { track } from '../core/track';
import { isCalm } from '../core/motionPref';

gsap.registerPlugin(ScrollTrigger);

// The rolodex: a 3D drum of finished designs that turns as you scroll (or drag).

export function mountRolodex(root: HTMLElement) {
  const N = rolodex.length;
  root.innerHTML = `
    <div class="rdx-pin">
      <header class="rdx-head">
        <span class="eyebrow">The rolodex</span>
        <h2 class="display">A few hundred decisions,<br><em>made beautifully.</em></h2>
      </header>
      <div class="rdx-scene" aria-roledescription="carousel" aria-label="Design rolodex">
        <div class="rdx-drum">
          ${rolodex.map((c, i) => `
            <figure class="rdx-card" data-i="${i}">
              <div class="rdx-pv"></div>
              <figcaption><b>${c.state.business}</b><span>${industries[c.state.industry].name}</span></figcaption>
            </figure>`).join('')}
        </div>
      </div>
      <div class="rdx-foot">
        <p class="rdx-note" aria-live="polite"></p>
        <button type="button" class="link-btn rdx-use">Start from this style <span>↗</span></button>
      </div>
    </div>`;

  const drum = root.querySelector<HTMLElement>('.rdx-drum')!;
  const cards = [...root.querySelectorAll<HTMLElement>('.rdx-card')];
  const note = root.querySelector<HTMLElement>('.rdx-note')!;
  cards.forEach((c, i) => createPreview(c.querySelector('.rdx-pv')!, rolodex[i].state, { device: 'desktop' }));

  const step = 360 / N;
  let radius = 0;
  const layout = () => {
    const w = cards[0].offsetWidth || 420;
    radius = Math.round((w / 2) / Math.tan(Math.PI / N)) + 40;
    cards.forEach((c, i) => { c.style.transform = `rotateY(${i * step}deg) translateZ(${radius}px)`; });
  };
  layout();
  window.addEventListener('resize', layout);

  let scrollAngle = 0, dragAngle = 0, active = -1;
  const render = () => {
    const a = scrollAngle + dragAngle;
    drum.style.transform = `translateZ(${-radius}px) rotateY(${-a}deg)`;
    const idx = ((Math.round(a / step) % N) + N) % N;
    cards.forEach((c, i) => {
      let d = Math.abs(((i * step - a) % 360 + 540) % 360 - 180);
      c.style.opacity = String(Math.max(0.12, 1 - d / 140));
      c.classList.toggle('is-front', i === idx);
    });
    if (idx !== active) {
      active = idx;
      note.textContent = rolodex[idx].note;
      if (!isCalm()) gsap.fromTo(note, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.5 });
    }
  };

  ScrollTrigger.create({
    trigger: root, start: 'top top', end: 'bottom bottom', scrub: 0.6,
    snap: { snapTo: (v: number) => Math.round(v * (N - 1)) / (N - 1), inertia: false, duration: { min: 0.2, max: 0.6 }, delay: 0.1 },
    onUpdate: (st) => { scrollAngle = st.progress * step * (N - 1); render(); },
  });

  // drag to spin
  let startX = 0, startDrag = 0, dragging = false;
  const scene = root.querySelector<HTMLElement>('.rdx-scene')!;
  scene.addEventListener('pointerdown', (e) => { dragging = true; startX = e.clientX; startDrag = dragAngle; scene.setPointerCapture(e.pointerId); });
  scene.addEventListener('pointermove', (e) => { if (!dragging) return; dragAngle = startDrag - (e.clientX - startX) * 0.25; render(); });
  const end = () => {
    if (!dragging) return; dragging = false;
    const target = Math.round((scrollAngle + dragAngle) / step) * step - scrollAngle;
    gsap.to({ v: dragAngle }, { v: target, duration: 0.7, ease: 'power3.out', onUpdate() { dragAngle = this.targets()[0].v; render(); } });
  };
  scene.addEventListener('pointerup', end);
  scene.addEventListener('pointercancel', end);

  root.querySelector('.rdx-use')!.addEventListener('click', () => {
    const c = rolodex[active];
    setState({ ...c.state, business: getState().business });
    track('rolodex_use', { business: c.state.business });
    jumpTo('design');
  });
  render();
}
