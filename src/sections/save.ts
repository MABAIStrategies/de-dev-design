import gsap from 'gsap';
import { carePlan, payments, pricing, site, tiers, type TierId } from '../data/config';
import { dimensions, feels, fontLib, fonts, industries, layouts, paletteOf } from '../data/themes';
import { flushPendingLeads, hasPendingLeads, postLead } from '../core/leads';
import { createPreview } from '../core/preview';
import { getState, setState, shareUrl, subscribe } from '../core/store';
import { track } from '../core/track';

// Page 5: the visitor's design, framed, plus a scope estimator and the contact grabber that saves it.

const features = [
  { id: 'booking', label: 'Online booking', w: 1 },
  { id: 'quotes', label: 'Quote requests', w: 1 },
  { id: 'gallery', label: 'Project gallery', w: 0.5 },
  { id: 'reviews', label: 'Reviews wall', w: 0.5 },
  { id: 'seo', label: 'Google + local SEO', w: 1 },
  { id: 'store', label: 'Online store', w: 3 },
  { id: 'portal', label: 'Client portal', w: 3 },
  { id: 'immersive', label: '3D / interactive story', w: 3 },
] as const;
const pageSizes = [{ id: 'small', label: '1–3 pages', w: 0 }, { id: 'mid', label: '4–8 pages', w: 2 }, { id: 'large', label: '9+ pages', w: 4 }] as const;

const money = (n: number) => `$${n.toLocaleString('en-US')}`;

export function mountSave(root: HTMLElement) {
  root.innerHTML = `
    <div class="save-wrap">
      <header class="save-head">
        <span class="eyebrow">Your design</span>
        <h2 class="display">Keep it. <em>We'll build it.</em></h2>
        <p class="lede">Save the design you just made, see roughly what it takes to build, and we'll pick it up from here.</p>
      </header>
      <div class="save-grid">
        <div class="save-show">
          <div class="mini-monitor">
            <div class="mm-screen"><div class="mm-pv"></div></div>
            <span class="mm-neck"></span><span class="mm-base"></span>
          </div>
          <dl class="spec"></dl>
        </div>
        <div class="save-side">
          <section class="est" aria-labelledby="estH">
            <h3 id="estH">What does it need?</h3>
            <div class="opts" role="radiogroup" aria-label="Size">
              ${pageSizes.map((p, i) => `<button type="button" class="opt" role="radio" data-size="${p.id}" aria-checked="${i === 0}">${p.label}</button>`).join('')}
            </div>
            <div class="opts opts--wrap" role="group" aria-label="Features">
              ${features.map((f) => `<button type="button" class="opt" data-feat="${f.id}" aria-pressed="false">${f.label}</button>`).join('')}
            </div>
            <label class="toggle"><input type="checkbox" id="care" checked><span></span>Monthly care plan: hosting, updates, edits</label>
            <div class="tier" aria-live="polite"></div>
          </section>
          <form class="lead" novalidate>
            <h3>Save your design</h3>
            <div class="row2">
              <label class="field"><span>Your name</span><input name="name" required autocomplete="name"></label>
              <label class="field"><span>Business</span><input name="business" required autocomplete="organization"></label>
            </div>
            <div class="row2">
              <label class="field"><span>Email</span><input name="email" type="email" required autocomplete="email"></label>
              <label class="field"><span>Phone <i>(optional)</i></span><input name="phone" type="tel" autocomplete="tel"></label>
            </div>
            <label class="field"><span>Current website</span><input name="website" type="url" inputmode="url" placeholder="https://"></label>
            <label class="check"><input type="checkbox" name="nosite"> We don't have a website yet</label>
            <label class="hp" aria-hidden="true">Leave empty<input name="company_url" tabindex="-1" autocomplete="off"></label>
            <p class="form-err" role="alert"></p>
            <button class="cta-gold" type="submit">Save my design <span>→</span></button>
            <p class="fine">Your design saves to a private link we email you. No spam, no list-selling.</p>
          </form>
          <div class="saved" hidden>
            <h3>Saved.</h3>
            <p class="saved-msg"></p>
            <div class="share"><input readonly aria-label="Your design link"><button type="button" class="copy">Copy</button></div>
            <div class="saved-actions"></div>
          </div>
        </div>
      </div>
    </div>`;

  const pv = createPreview(root.querySelector<HTMLElement>('.mm-pv')!, getState(), { device: 'desktop' });
  const spec = root.querySelector<HTMLElement>('.spec')!;
  const tierEl = root.querySelector<HTMLElement>('.tier')!;
  const form = root.querySelector<HTMLFormElement>('.lead')!;
  const err = root.querySelector<HTMLElement>('.form-err')!;
  const saved = root.querySelector<HTMLElement>('.saved')!;
  const bizField = form.elements.namedItem('business') as HTMLInputElement;
  const siteField = form.elements.namedItem('website') as HTMLInputElement;
  const noSite = form.elements.namedItem('nosite') as HTMLInputElement;

  const writeSpec = () => {
    const s = getState();
    spec.innerHTML = [
      ['Business', s.business.trim() || '-'], ['Industry', s.sub ? industries[s.industry].subs[s.sub].name : industries[s.industry].name], ['Feel', feels[s.feel].name],
      ['Headings', s.displayFont ? (s.displayFont === 'upload' ? 'Your font' : fontLib[s.displayFont].name) : fontLib[fonts[s.font].display].name],
      ['Palette', paletteOf(s).name], ['Shape', layouts[s.layout].name], ['Depth', dimensions[s.dimension].name],
      ['Blocks', String(s.pages.reduce((a, p) => a + p.segs.length, 0)) + ' across 4 pages'],
    ].map(([k, v]) => `<div><dt>${k}</dt><dd></dd></div>`.replace('<dd></dd>', `<dd>${v.replace(/</g, '&lt;')}</dd>`)).join('');
    if (!bizField.value || bizField.dataset.auto === '1') { bizField.value = s.business; bizField.dataset.auto = '1'; }
  };
  bizField.addEventListener('input', () => { bizField.dataset.auto = '0'; });
  writeSpec();
  subscribe((s, prev) => {
    writeSpec();
    const onlyName = (Object.keys(s) as (keyof typeof s)[]).every((k) => k === 'business' || s[k] === prev[k]);
    pv.set(s, { animate: !onlyName });
  });

  // --- estimator ---
  let size: (typeof pageSizes)[number]['id'] = 'small';
  const feats = new Set<string>();
  const care = root.querySelector<HTMLInputElement>('#care')!;
  const estimate = (): TierId => {
    const score = pageSizes.find((p) => p.id === size)!.w + features.filter((f) => feats.has(f.id)).reduce((a, f) => a + f.w, 0);
    return score <= 2 ? 'launch' : score <= 5 ? 'growth' : 'signature';
  };
  const renderTier = () => {
    const id = estimate(); const t = tiers[id]; const pr = pricing[id];
    const shown = pr.showPrice && pr.from != null && pr.to != null;
    const price = shown ? `${money(pr.from!)} – ${money(pr.to!)}` : (pr.hiddenLabel ?? 'Ballpark on your walkthrough');
    const carePrice = care.checked ? (carePlan.to != null ? ` + care plan up to ${money(carePlan.to)}/mo` : ' + monthly care plan') : '';
    const book = !shown && site.bookingUrl
      ? `<a class="link-btn tier-book" href="${site.bookingUrl}" target="_blank" rel="noopener">Book a call with Mark</a>` : '';
    tierEl.innerHTML = `<span class="tier-k">Estimated tier</span><strong class="tier-n">${t.name}</strong>
      <p>${t.line}</p><ul>${t.includes.map((x) => `<li>${x}</li>`).join('')}</ul>
      <span class="tier-p">${price}${carePrice}</span>${book}`;
    gsap.fromTo(tierEl.querySelector('.tier-n'), { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: 'power3.out' });
  };
  root.querySelectorAll<HTMLButtonElement>('[data-size]').forEach((b) => b.addEventListener('click', () => {
    size = b.dataset.size as typeof size;
    root.querySelectorAll('[data-size]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    renderTier();
  }));
  root.querySelectorAll<HTMLButtonElement>('[data-feat]').forEach((b) => b.addEventListener('click', () => {
    const f = b.dataset.feat!; feats.has(f) ? feats.delete(f) : feats.add(f);
    b.setAttribute('aria-pressed', String(feats.has(f))); renderTier();
  }));
  care.addEventListener('change', renderTier);
  renderTier();

  noSite.addEventListener('change', () => { siteField.disabled = noSite.checked; if (noSite.checked) siteField.value = ''; });

  // --- lead capture ---
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.textContent = '';
    const fd = new FormData(form);
    const get = (k: string) => String(fd.get(k) ?? '').trim();
    if (get('company_url')) return; // bot
    if (!get('name') || !get('business')) { err.textContent = 'Add your name and business so we know who this is for.'; return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(get('email'))) { err.textContent = 'That email doesn’t look right.'; return; }
    if (getState().business.trim() !== get('business')) setState({ business: get('business').slice(0, 40) });

    const link = shareUrl();
    const tier = estimate();
    const btn = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
    btn.disabled = true; btn.classList.add('is-busy');
    const ok = await postLead('design_saved',
      { name: get('name'), business: get('business'), email: get('email'), phone: get('phone'), website: noSite.checked ? '' : get('website'), hasWebsite: !noSite.checked },
      { estimate: { tier, size, features: [...feats], carePlan: care.checked } });
    track('lead_saved', { tier, delivered: ok });
    btn.disabled = false; btn.classList.remove('is-busy');

    form.hidden = true; saved.hidden = false;
    const first = get('name').split(' ')[0];
    const msg = saved.querySelector<HTMLElement>('.saved-msg')!;
    const shareIn = saved.querySelector<HTMLInputElement>('.share input')!;
    shareIn.value = link;
    const actions = saved.querySelector<HTMLElement>('.saved-actions')!;
    const renderActions = (delivered: boolean) => {
      msg.textContent = delivered
        ? `Nice work, ${first}. Your design is saved and on its way to your inbox. We'll reach out to set up a walkthrough.`
        : `${first}, your design is safe at the link below, but we couldn't reach the studio just now. We'll retry automatically next time you visit, or tap "Send it again".`;
      actions.innerHTML = '';
      if (!delivered) actions.insertAdjacentHTML('beforeend', `<button type="button" class="cta-gold retry">Send it again <span>↻</span></button>`);
      if (site.bookingUrl) actions.insertAdjacentHTML('beforeend', `<a class="${delivered ? 'cta-gold' : 'link-btn'}" href="${site.bookingUrl}" target="_blank" rel="noopener">Book a walkthrough ${delivered ? '<span>→</span>' : '↗'}</a>`);
      // Ready to commit: deposit link for tiers that have a published deposit.
      const dep = payments.enabled ? payments.deposits[tier] : null;
      if (delivered && dep) {
        const q = new URLSearchParams({ tier, name: get('name'), business: get('business'), email: get('email') });
        actions.insertAdjacentHTML('beforeend', `<a class="link-btn" href="/pay?${q}">Lock in your build: pay the ${money(dep)} deposit ↗</a>`);
      }
      if (!delivered && site.contactEmail) {
        const body = encodeURIComponent(`Hi, I'm ${get('name')} from ${get('business')}. Here's the design I made: ${link}`);
        actions.insertAdjacentHTML('beforeend', `<a class="link-btn" href="mailto:${site.contactEmail}?subject=${encodeURIComponent('My website design')}&body=${body}">Email it to the studio ↗</a>`);
      }
      actions.querySelector<HTMLButtonElement>('.retry')?.addEventListener('click', async (ev) => {
        const b = ev.currentTarget as HTMLButtonElement;
        b.classList.add('is-busy');
        await flushPendingLeads();
        b.classList.remove('is-busy');
        renderActions(!hasPendingLeads());
      });
    };
    renderActions(ok);
    gsap.from(saved.children, { y: 20, opacity: 0, stagger: 0.08, duration: 0.6, ease: 'power3.out' });
  });
  saved.querySelector('.copy')!.addEventListener('click', async (e) => {
    const input = saved.querySelector<HTMLInputElement>('.share input')!;
    try { await navigator.clipboard.writeText(input.value); } catch { input.select(); document.execCommand('copy'); }
    (e.currentTarget as HTMLButtonElement).textContent = 'Copied';
  });
}
