import gsap from 'gsap';
import { site } from '../data/config';
import { isEmail, postLead, type LeadType } from './leads';
import { pauseScroll } from './nav';
import { getState } from './store';

// One dialog for every "talk to us" moment: unlisted industry, bigger-than-four sites.
export interface LeadModalOpts {
  type: LeadType; eyebrow: string; title: string; lede: string; ask?: string; askLabel?: string;
  submit: string; done: string; cancel?: string;
}

export function openLeadModal(o: LeadModalOpts): Promise<boolean> {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'lead-modal';
    dlg.setAttribute('data-lenis-prevent', '');
    dlg.innerHTML = `
      <form method="dialog" class="lm" novalidate>
        <button type="button" class="lm-x" aria-label="Close">×</button>
        <span class="eyebrow">${o.eyebrow}</span>
        <h3>${o.title}</h3>
        <p class="lm-lede">${o.lede}</p>
        <div class="row2">
          <label class="field"><span>Your name</span><input name="name" required autocomplete="name"></label>
          <label class="field"><span>Business</span><input name="business" required autocomplete="organization"></label>
        </div>
        <div class="row2">
          <label class="field"><span>Email</span><input name="email" type="email" required autocomplete="email"></label>
          <label class="field"><span>Phone <i>(optional)</i></span><input name="phone" type="tel" autocomplete="tel"></label>
        </div>
        ${o.ask ? `<label class="field"><span>${o.askLabel ?? 'Tell us more'}</span><textarea name="ask" rows="3" placeholder="${o.ask}"></textarea></label>` : ''}
        <label class="hp" aria-hidden="true">Leave empty<input name="company_url" tabindex="-1" autocomplete="off"></label>
        <p class="form-err" role="alert"></p>
        <div class="lm-actions">
          <button class="cta-gold" type="submit">${o.submit} <span>→</span></button>
          ${o.cancel ? `<button type="button" class="link-btn lm-cancel">${o.cancel}</button>` : ''}
        </div>
      </form>
      <div class="lm-done" hidden>
        <span class="eyebrow">Received</span><h3>${o.done}</h3>
        <p class="lm-lede">We'll reach out within one business day.</p>
        <div class="lm-actions">${site.bookingUrl ? `<a class="cta-gold" href="${site.bookingUrl}" target="_blank" rel="noopener">Pick a meeting time <span>→</span></a>` : ''}<button type="button" class="link-btn lm-close">Back to my design</button></div>
      </div>`;
    document.body.appendChild(dlg);
    const resume = pauseScroll();
    const form = dlg.querySelector<HTMLFormElement>('form')!;
    const err = dlg.querySelector<HTMLElement>('.form-err')!;
    (form.elements.namedItem('business') as HTMLInputElement).value = getState().business;
    let submitted = false;
    const close = () => { dlg.close(); };
    dlg.addEventListener('close', () => { resume(); dlg.remove(); resolve(submitted); });
    dlg.querySelector('.lm-x')!.addEventListener('click', close);
    dlg.querySelector('.lm-cancel')?.addEventListener('click', close);
    dlg.querySelector('.lm-close')!.addEventListener('click', close);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const g = (k: string) => String(fd.get(k) ?? '').trim();
      if (g('company_url')) return;
      if (!g('name') || !g('business')) { err.textContent = 'Add your name and business.'; return; }
      if (!isEmail(g('email'))) { err.textContent = 'That email doesn’t look right.'; return; }
      const btn = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
      btn.classList.add('is-busy');
      const ok = await postLead(o.type, { name: g('name'), email: g('email'), business: g('business'), phone: g('phone') }, { note: g('ask') });
      btn.classList.remove('is-busy');
      if (!ok) {
        // Keep the form and what they typed; never claim we received it when delivery failed.
        err.innerHTML = site.bookingUrl
          ? `That didn’t go through. Try again, or <a href="${site.bookingUrl}" target="_blank" rel="noopener">book a time directly</a>.`
          : 'That didn’t go through. Please try again in a moment.';
        return;
      }
      submitted = true;
      form.hidden = true;
      const done = dlg.querySelector<HTMLElement>('.lm-done')!;
      done.hidden = false;
      gsap.from(done.children, { y: 16, opacity: 0, stagger: 0.07, duration: 0.5, ease: 'power3.out' });
    });
    dlg.showModal();
    gsap.from(dlg, { y: 30, opacity: 0, scale: 0.96, duration: 0.5, ease: 'expo.out' });
    (form.elements.namedItem('name') as HTMLInputElement).focus();
  });
}
