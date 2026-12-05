import './styles/main.css';
import './styles/pay.css';
import logoUrl from './assets/logo.webp';
import { payments, site, tiers, type TierId } from './data/config';
import { track } from './core/track';

// /pay: three ways to pay the studio. Amounts are display-only here; the Worker charges from the same config.

const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)!;
const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const money = (n: number) => `$${n.toLocaleString('en-US')}`;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
document.querySelectorAll<HTMLImageElement>('.brand-logo').forEach((i) => { i.src = logoUrl; });
$('.yr').textContent = String(new Date().getFullYear());

const q = new URLSearchParams(location.search);
const pre = { name: q.get('name') ?? '', business: q.get('business') ?? '', email: q.get('email') ?? '', tier: (q.get('tier') ?? '') as TierId };
const grid = $('.pay-grid');
const banner = $('.pay-banner');
const say = (msg: string, tone: 'ok' | 'warn' = 'ok') => { banner.textContent = msg; banner.dataset.tone = tone; banner.hidden = false; };

const status = q.get('status');
if (status === 'success') { say('Payment received. Thank you. Stripe is emailing your receipt, and we\'ll be in touch within one business day.'); track('pay_success', {}); }
if (status === 'cancelled') say('Checkout was cancelled. Nothing was charged.', 'warn');
$('.pay-terms').textContent = payments.refundNote;

const contactFields = `
  <div class="row2">
    <label class="field"><span>Your name</span><input name="name" required autocomplete="name" value="${esc(pre.name)}"></label>
    <label class="field"><span>Business</span><input name="business" required autocomplete="organization" value="${esc(pre.business)}"></label>
  </div>
  <label class="field"><span>Email for the receipt</span><input name="email" type="email" required autocomplete="email" value="${esc(pre.email)}"></label>`;

const depositTiers = (Object.keys(tiers) as TierId[]).filter((t) => payments.deposits[t]);
const startTier = depositTiers.includes(pre.tier) ? pre.tier : depositTiers[0];

function render(ready: boolean, mode: string) {
  if (!ready) {
    grid.innerHTML = `<section class="pay-card"><h2>Online payments are almost ready.</h2>
      <p>For now, we'll send you a secure Stripe link directly.</p>
      ${site.bookingUrl ? `<a class="cta-gold" href="${site.bookingUrl}" target="_blank" rel="noopener">Book a call <span>→</span></a>` : ''}
      ${site.contactEmail ? `<a class="link-btn" href="mailto:${site.contactEmail}?subject=Payment">Email the studio ↗</a>` : ''}</section>`;
    return;
  }
  if (mode === 'test') say('Test mode: use card 4242 4242 4242 4242, any future date, any CVC. No real money moves.', 'warn');
  const cards: string[] = [];
  if (depositTiers.length) cards.push(`
    <form class="pay-card" data-kind="deposit" novalidate>
      <span class="pay-k">Start a build</span>
      <h2>Pay your deposit</h2>
      <p>Locks your spot on the calendar. It comes off your final invoice.</p>
      <div class="opts" role="radiogroup" aria-label="Tier">
        ${depositTiers.map((t) => `<button type="button" class="opt" role="radio" data-tier="${t}" aria-checked="${t === startTier}">${tiers[t].name} · ${money(payments.deposits[t]!)}</button>`).join('')}
      </div>
      ${contactFields}
      <p class="form-err" role="alert"></p>
      <button class="cta-gold" type="submit">Pay deposit <span>→</span></button>
    </form>`);
  cards.push(`
    <form class="pay-card" data-kind="invoice" novalidate>
      <span class="pay-k">Have an invoice?</span>
      <h2>Pay an invoice</h2>
      <p>Enter the invoice number from your email and the address it was sent to.</p>
      <label class="field"><span>Invoice number</span><input name="number" required autocomplete="off" placeholder="e.g. A1B2C3D4-0001" value="${esc(q.get('invoice') ?? '')}"></label>
      <label class="field"><span>Email on the invoice</span><input name="email" type="email" required autocomplete="email" value="${esc(pre.email)}"></label>
      <p class="form-err" role="alert"></p>
      <button class="cta-gold" type="submit">Find my invoice <span>→</span></button>
    </form>`);
  if (payments.careMonthly) cards.push(`
    <form class="pay-card" data-kind="care" novalidate>
      <span class="pay-k">After launch</span>
      <h2>Care plan · ${money(payments.careMonthly)}/mo</h2>
      <p>Hosting, updates and small edits, handled. Month to month, cancel any time.</p>
      ${contactFields}
      <p class="form-err" role="alert"></p>
      <button class="cta-gold" type="submit">Start care plan <span>→</span></button>
    </form>`);
  grid.innerHTML = cards.join('');

  let tier = startTier;
  grid.querySelectorAll<HTMLButtonElement>('[data-tier]').forEach((b) => b.addEventListener('click', () => {
    tier = b.dataset.tier as TierId;
    grid.querySelectorAll('[data-tier]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
  }));

  grid.querySelectorAll<HTMLFormElement>('form').forEach((f) => f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const kind = f.dataset.kind!;
    const err = $('.form-err', f);
    const btn = $<HTMLButtonElement>('button[type=submit]', f);
    const fd = new FormData(f);
    const get = (k: string) => String(fd.get(k) ?? '').trim();
    err.textContent = '';
    if (kind !== 'invoice' && (!get('name') || !get('business'))) { err.textContent = 'Add your name and business.'; return; }
    if (kind === 'invoice' && !get('number')) { err.textContent = 'Add the invoice number.'; return; }
    if (!isEmail(get('email'))) { err.textContent = 'That email doesn’t look right.'; return; }

    btn.disabled = true; btn.classList.add('is-busy');
    try {
      const path = kind === 'invoice' ? '/api/pay/invoice' : '/api/pay/checkout';
      const body = kind === 'invoice'
        ? { number: get('number'), email: get('email') }
        : { kind, tier, name: get('name'), business: get('business'), email: get('email') };
      const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      track('pay_start', { kind, tier: kind === 'deposit' ? tier : '', ok: res.ok });
      if (data.paid) { err.textContent = 'That invoice is already paid. Thank you!'; return; }
      if (res.ok && data.url) { location.href = data.url; return; }
      err.textContent = res.status === 404
        ? 'We couldn’t find an open invoice with that number and email.'
        : 'Checkout is unavailable right now. Please try again in a minute.';
    } catch {
      err.textContent = 'Network hiccup. Please try again.';
    } finally {
      btn.disabled = false; btn.classList.remove('is-busy');
    }
  }));
}

if (!payments.enabled) render(false, 'test');
else fetch('/api/pay/status').then((r) => r.json()).then((s) => render(!!s.ready, s.mode)).catch(() => render(false, 'test'));
