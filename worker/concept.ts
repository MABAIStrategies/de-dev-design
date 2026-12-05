// Prospect homepage concepts. The DDD Engine posts a lead to /api/concept; the worker reads the prospect's
// current site (name, logo, photos, services, description, phone), stores a record in KV, and serves a finished
// homepage at /c/<slug>. Their own images are proxied through /c/<slug>/i/<n> so http-only sites still render.
// The page sends one beacon after a real visit; the first view is forwarded to the Apps Script engine as a hot-lead alert.
import type { Env } from './env';
import { THEMES, FONTS, ICONS, type Theme } from './concept-themes';

export interface ConceptRecord {
  slug: string;
  leadId: string;
  name: string;
  theme: string;
  city: string;
  state: string;
  phone: string;
  email: string;
  site: string;
  booking: string;
  description: string;
  services: string[];
  logo: string;
  images: string[];
  badges: string[];
  accent: string;
  favicon?: string;
  created: string;
}

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0 Safari/537.36';
const TTL = 60 * 60 * 24 * 200;
const BOOKING = 'https://calendar.app.google/YQM26WttMeYMQbDv8';
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

/* ------------------------------ routes ------------------------------ */

export async function handleConceptApi(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
  if (!env.CONCEPTS || !env.LEAD_FORWARD_SECRET) return json({ ok: false, error: 'not_configured' }, 503);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ ok: false, error: 'bad_json' }, 400); }
  if (b.secret !== env.LEAD_FORWARD_SECRET) return json({ ok: false, error: 'unauthorized' }, 401);
  const s = (k: string, max = 200) => String(b[k] ?? '').trim().slice(0, max);
  const name = s('name', 80);
  if (!name) return json({ ok: false, error: 'name_required' }, 400);
  const theme = THEMES[s('theme', 30)] ? s('theme', 30) : 'general';
  let slug = s('slug', 60).toLowerCase();
  if (!/^[a-z0-9-]{4,60}$/.test(slug)) slug = slugify(name) + '-' + Math.random().toString(36).slice(2, 6);
  const rec: ConceptRecord = {
    slug, leadId: s('leadId', 40), name, theme, city: s('city', 60), state: s('state', 4).toUpperCase(),
    phone: fmtPhone(s('phone', 40)), email: '', site: '', booking: /^https:\/\//.test(s('booking')) ? s('booking') : BOOKING,
    description: '', services: [], logo: '', images: [], badges: [], accent: '', created: new Date().toISOString(),
  };
  const site = s('site', 300);
  if (/^https?:\/\/[^\s]+\.[a-z]{2,}/i.test(site)) {
    rec.site = site;
    try { Object.assign(rec, await scan(site, THEMES[theme], s('email', 120).toLowerCase(), rec.phone, name)); }
    catch (err) { console.log('[concept] scan failed', site, String(err)); }
  }
  await env.CONCEPTS.put('c:' + slug, JSON.stringify(rec), { expirationTtl: TTL });
  const host = new URL(req.url).host;
  const origin = /localhost|127\.0\.0\.1/.test(host) ? 'http://' + host : 'https://' + host;
  return json({ ok: true, slug, url: `${origin}/c/${slug}`, found: { photos: rec.images.length, logo: !!rec.logo, services: rec.services.length, description: !!rec.description, badges: rec.badges } });
}

export async function handleConceptPage(req: Request, env: Env, path: string): Promise<Response> {
  const m = path.match(/^\/c\/([a-z0-9-]{4,60})(?:\/(i)\/(logo|fav|\d)|\/(v))?\/?$/);
  if (!m || !env.CONCEPTS) return notFound();
  const rec = await env.CONCEPTS.get<ConceptRecord>('c:' + m[1], { type: 'json', cacheTtl: 300 });
  if (!rec) return notFound();
  if (m[2]) return proxyImage(m[3] === 'logo' ? rec.logo : m[3] === 'fav' ? rec.favicon || '' : rec.images[Number(m[3])] || '');
  if (m[4]) return req.method === 'POST' ? recordView(req, env, rec) : json({ ok: false }, 405);
  return new Response(render(rec), {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'x-robots-tag': 'noindex, nofollow',
      'cache-control': 'public, max-age=300',
      'referrer-policy': 'no-referrer',
    },
  });
}

async function proxyImage(url: string): Promise<Response> {
  if (!/^https?:\/\//.test(url)) return new Response('not found', { status: 404 });
  try {
    const r = await fetchT(url, 8000, { headers: { 'user-agent': UA, accept: 'image/*' }, cf: { cacheTtl: 86400, cacheEverything: true } } as RequestInit);
    let type = r.headers.get('content-type') || '';
    if (/\.ico(\?|$)/i.test(url) && !/^image\//.test(type)) type = 'image/x-icon';
    if (!r.ok || !/^image\//.test(type)) return new Response('not found', { status: 404 });
    return new Response(r.body, {
      headers: {
        'content-type': type, 'cache-control': 'public, max-age=86400',
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox", 'x-content-type-options': 'nosniff',
      },
    });
  } catch { return new Response('not found', { status: 404 }); }
}

async function recordView(req: Request, env: Env, rec: ConceptRecord): Promise<Response> {
  const ua = req.headers.get('user-agent') || '';
  if (/bot|crawl|spider|preview|scanner|proofpoint|mimecast|barracuda|headless|python|curl|wget/i.test(ua)) return json({ ok: true, ignored: true });
  const key = 'v:' + rec.slug;
  const prev = await env.CONCEPTS!.get<{ first: string; n: number; last: string }>(key, { type: 'json' });
  const now = new Date().toISOString();
  await env.CONCEPTS!.put(key, JSON.stringify({ first: prev?.first || now, n: (prev?.n || 0) + 1, last: now }), { expirationTtl: TTL });
  if (!prev && env.APPS_SCRIPT_LEAD_URL && env.LEAD_FORWARD_SECRET) {
    try {
      await fetchT(env.APPS_SCRIPT_LEAD_URL, 12000, {
        method: 'POST', redirect: 'follow', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ secret: env.LEAD_FORWARD_SECRET, op: 'concept_view', leadId: rec.leadId, slug: rec.slug, name: rec.name, at: now }),
      });
    } catch (err) { console.log('[concept] view forward failed', String(err)); }
  }
  return json({ ok: true });
}

function notFound(): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Concept not found</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.5 system-ui,sans-serif;background:#0b1324;color:#e2e8f0;text-align:center;padding:24px}a{color:#38bdf8}</style></head>
<body><div><h1 style="font-weight:700">This concept isn't available anymore.</h1><p>Want a fresh one? <a href="https://dedevanddesign.com">Delaware Dev &amp; Design</a></p></div></body></html>`;
  return new Response(html, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex' } });
}

/* ------------------------------ scan the prospect's site ------------------------------ */

const GENERIC_LABEL = /^(home|about( us)?|contact( us)?|blog|news|gallery|photos?|faqs?|reviews?|testimonials?|careers?|jobs|login|log in|sign in|menu|cart|shop|store|search|privacy( policy)?|terms|sitemap|services|our services|what we do|welcome|learn more|read more|click here|get started|call now|request (a )?(quote|service)|schedule( now)?|book( now)?|financing|specials|coupons|offers|team|our team|staff|resources|links|portfolio|projects|locations?|directions|hours|why choose us|who we are|follow us|connect|subscribe|newsletter|more|next|previous|back|skip to content|toggle navigation|english|español)$/i;

async function scan(site: string, theme: Theme, email: string, phone: string, name: string): Promise<Partial<ConceptRecord>> {
  const nameTokens = [name, hostOf(site)].join(' ').toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length >= 3 && !/^(the|and|inc|llc|com|net|org|www|services?|company|group)$/.test(t)).map((t) => t.slice(0, 3));
  const r = await fetchT(site, 9000, { redirect: 'follow', headers: { 'user-agent': UA, accept: 'text/html' } });
  if (!r.ok || !/html/i.test(r.headers.get('content-type') || 'text/html')) return {};
  const base = r.url || site;
  let html = await r.text();
  if (html.length > 1_500_000) html = html.slice(0, 1_500_000);

  const meta: Record<string, string> = {};
  const imgs: { src: string; score: number }[] = [];
  const logos: { src: string; score: number }[] = [];
  const icons: { src: string; score: number }[] = [];
  const tels: string[] = [];
  const mails: string[] = [];
  let order = 0;
  const pickSrc = (el: Element) => {
    const set = el.getAttribute('srcset') || el.getAttribute('data-srcset') || '';
    const fromSet = set ? set.split(',').map((x) => x.trim().split(/\s+/)).sort((a, b) => (parseInt(b[1]) || 0) - (parseInt(a[1]) || 0))[0]?.[0] : '';
    return el.getAttribute('data-src') || el.getAttribute('data-lazy-src') || fromSet || el.getAttribute('src') || '';
  };
  await new HTMLRewriter()
    .on('meta', { element(el) {
      const k = (el.getAttribute('property') || el.getAttribute('name') || '').toLowerCase();
      const v = el.getAttribute('content') || '';
      if (k && v && !meta[k]) meta[k] = v;
    } })
    .on('link', { element(el) {
      const rel = (el.getAttribute('rel') || '').toLowerCase();
      const href = el.getAttribute('href') || '';
      if (href && /apple-touch-icon/.test(rel)) logos.push({ src: href, score: 2 });
      if (href && /(^|\s)(icon|apple-touch-icon|apple-touch-icon-precomposed|mask-icon)(\s|$)/.test(rel) && !/^data:/.test(href)) {
        const size = Math.max(0, ...(el.getAttribute('sizes') || '').split(/\s+/).map((x) => parseInt(x) || 0));
        icons.push({ src: href, score: (/apple-touch/.test(rel) ? 300 : 0) + size + (/\.svg(\?|$)/i.test(href) ? 150 : 0) - (/mask-icon/.test(rel) ? 500 : 0) });
      }
    } })
    .on('img', { element(el) {
      const src = pickSrc(el);
      if (!src || /^data:/.test(src)) return;
      const attrs = [el.getAttribute('alt'), el.getAttribute('class'), el.getAttribute('id'), src].join(' ').toLowerCase();
      const w = parseInt(el.getAttribute('width') || '0') || parseInt((el.getAttribute('sizes') || '').match(/^(\d+)px$/)?.[1] || '0'), h = parseInt(el.getAttribute('height') || '0');
      order++;
      if (/icon|sprite|pixel|spacer|badge|avatar|emoji|facebook|twitter|instagram|linkedin|youtube|google|yelp|bbb|angi|houzz|homeadvisor|nextdoor|loader|arrow|payment|visa|mastercard|amex|discover|paypal|seal|award|widget|captcha|gravatar|wp-includes|plugins\//i.test(attrs)) return;
      if (/logo/.test(attrs)) { logos.push({ src, score: 10 - Math.min(order, 9) }); return; }
      if (nameTokens.some((t) => src.toLowerCase().includes(t)) && (!h || h <= 220)) { logos.push({ src, score: 6 - Math.min(order, 5) }); return; }
      if (order === 1 && w >= 90 && w <= 520 && h && h <= 200) { logos.push({ src, score: 1 }); return; }
      if (/\.(svg|gif)(\?|$)/i.test(src) || /\bmap\b/i.test(attrs)) return;
      if ((w && w < 220) || (h && h < 160)) return;
      imgs.push({ src, score: 50 - order + (w >= 800 ? 15 : 0) + (/hero|banner|slide|header|cover|bg|background/.test(attrs) ? 20 : 0) });
    } })
    .on('[style*="url("]', { element(el) {
      const m = (el.getAttribute('style') || '').match(/url\(\s*['"]?([^'")]+)['"]?\s*\)/i);
      if (m && !/\.(svg|gif)(\?|$)/i.test(m[1])) imgs.push({ src: m[1], score: 60 - order });
    } })
    .on('a[href^="tel:"]', { element(el) { tels.push((el.getAttribute('href') || '').slice(4)); } })
    .on('a[href^="mailto:"]', { element(el) { mails.push((el.getAttribute('href') || '').slice(7).split('?')[0].toLowerCase()); } })
    .transform(new Response(html))
    .text();

  const abs = (u: string) => { try { return new URL(u.trim(), base).toString(); } catch { return ''; } };
  const text = bodyText(html);

  // Photos: og:image first, then the strongest page images. Keep only real, decently sized images.
  const cand: string[] = [];
  const push = (u: string) => { const a = bigger(abs(u)); if (a && /^https?:/.test(a) && !/blur_\d/.test(a) && !cand.includes(a)) cand.push(a); };
  if (meta['og:image']) push(meta['og:image']);
  imgs.sort((a, b) => b.score - a.score).forEach((x) => push(x.src));
  const checked = await Promise.all(cand.slice(0, 10).map((u) => probe(u, 25000)));
  const images = cand.slice(0, 10).filter((_, i) => checked[i]).slice(0, 6);

  const logoCand = logos.sort((a, b) => b.score - a.score).map((x) => abs(x.src)).filter(Boolean);
  let logo = '';
  for (const u of logoCand.slice(0, 3)) { if (await probe(u, 700)) { logo = u; break; } }

  // Their favicon: best declared icon, else /favicon.ico at the site root. None found -> the page generates one.
  let favicon = '';
  const iconCand = [...icons.sort((a, b) => b.score - a.score).map((x) => abs(x.src)), abs('/favicon.ico')].filter(Boolean);
  for (const u of iconCand.slice(0, 4)) { if (await probe(u, 100, true)) { favicon = u; break; } }

  const host = hostOf(base);
  const foundMails = [...mails, ...(text.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) || []).map((x) => x.toLowerCase())];
  const showEmail = email && (foundMails.includes(email) || (host && email.endsWith('@' + host))) ? email : (foundMails.find((m) => host && m.endsWith('@' + host)) || '');
  const telText = text.match(/\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/);
  const foundPhone = phone || fmtPhone(tels[0] || (telText ? telText[0] : ''));

  return {
    site: base,
    images,
    logo,
    favicon,
    email: showEmail,
    phone: foundPhone,
    description: pickDescription(meta, html),
    services: pickServices(html, theme, name),
    badges: pickBadges(text),
    accent: brandColor(meta['theme-color'] || meta['msapplication-tilecolor'] || ''),
  };
}

/** Ask image CDNs for a large version instead of the thumbnail the page happened to use. */
function bigger(u: string): string {
  if (!u) return u;
  const wix = u.match(/^https:\/\/static\.wixstatic\.com\/media\/([^/?#]+)/);
  if (wix) { const id = decodeURIComponent(wix[1]); return `https://static.wixstatic.com/media/${id}/v1/fit/w_1600,h_1600,q_82/${id}`; }
  if (/squarespace-cdn\.com/.test(u)) return u.replace(/\?.*$/, '') + '?format=1500w';
  return u.replace(/-\d{2,4}x\d{2,4}(\.(?:jpe?g|png|webp))(\?.*)?$/i, '$1');
}

async function probe(url: string, minBytes: number, icon = false): Promise<boolean> {
  try {
    const r = await fetchT(url, 5000, { headers: { 'user-agent': UA, accept: 'image/*' } });
    const type = r.headers.get('content-type') || '';
    const okType = /^image\/(jpeg|jpg|png|webp|avif|svg\+xml)/i.test(type) || (icon && (/^image\//i.test(type) || (/\.ico(\?|$)/i.test(url) && /octet-stream/i.test(type))));
    if (!r.ok || !okType) { await r.body?.cancel(); return false; }
    const len = Number(r.headers.get('content-length') || 0);
    if (len) { await r.body?.cancel(); return len >= minBytes; }
    const buf = await r.arrayBuffer();
    return buf.byteLength >= minBytes;
  } catch { return false; }
}

function bodyText(html: string): string {
  return decode(html.replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function innerTexts(html: string, tag: string): string[] {
  const out: string[] = [];
  const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'gi');
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) && out.length < 400) out.push(bodyText(m[1]));
  return out.filter(Boolean);
}

function pickDescription(meta: Record<string, string>, html: string): string {
  const ok = (s: string) => s.length >= 60 && s.length <= 420 && !/\||lorem|cookie|javascript|copyright|©|all rights|click here|welcome to (our|my) (web)?site|under construction|coming soon/i.test(s) && /[a-z]{3,}\s[a-z]{3,}/i.test(s);
  const metas = [meta['og:description'], meta['description'], meta['twitter:description']].map((x) => decode(x || '').trim());
  const fromMeta = metas.find((x) => ok(x) && /[.!]/.test(x));
  const para = innerTexts(html, 'p').find((x) => ok(x) && x.split(' ').length >= 12);
  const pick = para && (!fromMeta || para.length > fromMeta.length + 40) ? para : fromMeta || para || '';
  return trimSentence(pick, 300);
}

function pickServices(html: string, theme: Theme, name: string): string[] {
  const own = name.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length >= 4 && !/^(the|and|services?|company|group|center|centre)$/.test(t));
  const labels = [...innerTexts(html, 'h2'), ...innerTexts(html, 'h3'), ...innerTexts(html, 'h4'), ...innerTexts(html, 'a')]
    .map((x) => x.replace(/[»›>→|•·:]+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((x) => x.length >= 4 && x.length <= 38 && x.split(' ').length <= 5 && !GENERIC_LABEL.test(x) && !/[?!@#$%0-9]|https?:|\.com|welcome|about|contact/i.test(x) && !own.some((t) => x.toLowerCase().includes(t)) && theme.hint.test(x));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const l of labels) {
    const t = titleCase(l);
    const k = t.toLowerCase().replace(/s\b/g, '');
    if (seen.has(k)) continue;
    seen.add(k); out.push(t);
    if (out.length >= 6) break;
  }
  return out;
}

function pickBadges(text: string): string[] {
  const t = text.slice(0, 60000);
  const out: string[] = [];
  const add = (x: string) => { if (!out.includes(x) && out.length < 3) out.push(x); };
  const since = t.match(/\b(?:since|established|est\.?)\s+(19[3-9]\d|20[0-2]\d)\b/i);
  if (since) add(`Since ${since[1]}`);
  const yrs = t.match(/\b(\d{1,2})\+?\s+years\s+(?:of\s+)?(?:experience|in business|serving)/i);
  if (yrs && Number(yrs[1]) >= 3) add(`${yrs[1]}+ years experience`);
  if (/family[- ]owned/i.test(t)) add('Family owned');
  else if (/locally[- ]owned/i.test(t)) add('Locally owned');
  if (/veteran[- ]owned/i.test(t)) add('Veteran owned');
  if (/licensed\s*(?:,|and|&)\s*insured/i.test(t)) add('Licensed & insured');
  if (/\bfree (?:estimates?|quotes?|consultations?)\b/i.test(t)) add(/consult/i.test(t.match(/\bfree (?:estimates?|quotes?|consultations?)\b/i)![0]) ? 'Free consultations' : 'Free estimates');
  if (/\b24\/7\b|24 hours a day|emergency service/i.test(t)) add('24/7 service');
  return out;
}

function brandColor(v: string): string {
  const m = v.trim().match(/^#([0-9a-f]{6})$/i);
  if (!m) return '';
  const n = parseInt(m[1], 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  const s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
  return s > 0.4 && l > 0.32 && l < 0.68 ? '#' + m[1].toLowerCase() : '';
}

/* ------------------------------ render ------------------------------ */

function render(rec: ConceptRecord): string {
  const th = THEMES[rec.theme] || THEMES.general;
  const font = FONTS[th.font];
  const pal = { ...th.pal, accent: rec.accent || th.pal.accent };
  const city = rec.city;
  const loc = [city, rec.state].filter(Boolean).join(', ');
  const name = esc(rec.name);
  const tel = rec.phone ? rec.phone.replace(/[^\d+]/g, '') : '';
  const img = (i: number) => `/c/${rec.slug}/i/${i}`;
  const hero = rec.images.length ? img(0) : '';
  const gallery = rec.images.slice(1, 5).map((_, i) => img(i + 1));
  const aboutImg = rec.images.length > 1 ? img(rec.images.length > 4 ? 4 : 1) : '';
  const svc = buildServices(rec, th);
  const initials = rec.name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w) && !/^(the|and|of|&)$/i.test(w)).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || 'D';
  const brand = rec.logo
    ? `<span class="logo"><img src="/c/${rec.slug}/i/logo" alt="${name} logo"></span>`
    : `<span class="mono" aria-hidden="true">${esc(initials)}</span>`;
  const callBtn = tel ? `<a class="btn ghost" href="tel:${tel}">${icon('phone')}<span>${esc(rec.phone)}</span></a>` : '';
  const primary = `<a class="btn primary" href="#contact"><span>${esc(th.cta)}</span>${icon('arrow')}</a>`;
  const badges = rec.badges.length ? `<ul class="badges">${rec.badges.map((b) => `<li>${icon('check')}${esc(b)}</li>`).join('')}</ul>` : '';
  const about = rec.description || th.about(rec.name, city);
  const year = new Date().getFullYear();
  const heroMedia = hero
    ? `<div class="media tilt"><img src="${hero}" alt="${name}" fetchpriority="high"><div class="shine"></div></div>`
    : `<div class="media art tilt"><div class="rings"><i></i><i></i><i></i></div><svg viewBox="0 0 24 24" class="big">${path(th.art)}</svg><div class="artname">${name}</div></div>`;
  const floatA = tel ? `<div class="float a">${icon('phone')}<div><small>Call or text</small><b>${esc(rec.phone)}</b></div></div>` : `<div class="float a">${icon('calendar')}<div><small>Fast response</small><b>${esc(th.cta)}</b></div></div>`;
  const floatB = city ? `<div class="float b">${icon('pin')}<div><small>Serving</small><b>${esc(city)}${rec.state ? ', ' + esc(rec.state) : ''}</b></div></div>` : '';
  const options = svc.map((s) => `<option>${esc(s.title)}</option>`).join('');

  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="${pal.dark}">
<title>${name}${loc ? ' | ' + esc(loc) : ''}</title>
<meta name="description" content="${esc(trimSentence(about, 155))}">
${rec.favicon ? `<link rel="icon" href="/c/${rec.slug}/i/fav"><link rel="apple-touch-icon" href="/c/${rec.slug}/i/fav">` : `<link rel="icon" type="image/svg+xml" href="${favSvg(initials, pal.accent, pal.accent2)}">`}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?${font.css}&display=swap" rel="stylesheet">
${hero ? `<link rel="preload" as="image" href="${hero}">` : ''}
<style>
:root{--dark:${pal.dark};--dark2:${pal.dark2};--ac:${pal.accent};--ac2:${pal.accent2};--light:${pal.light};--ink:${pal.ink};--head:${font.head},system-ui,sans-serif;--r:22px}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;font:400 16px/1.6 Inter,system-ui,sans-serif;color:var(--ink);background:var(--light);-webkit-font-smoothing:antialiased;overflow-x:hidden}
img{max-width:100%;display:block}a{color:inherit;text-decoration:none}svg.i{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
h1,h2,h3{font-family:var(--head);line-height:1.08;letter-spacing:-.02em;margin:0}
.wrap{width:min(1180px,92vw);margin:0 auto}
.btn{display:inline-flex;align-items:center;gap:10px;padding:15px 22px;border-radius:999px;font-weight:600;font-size:15px;transition:transform .25s,box-shadow .25s,background .25s;white-space:nowrap}
.btn:hover{transform:translateY(-2px)}
.btn.primary{background:linear-gradient(135deg,var(--ac),color-mix(in srgb,var(--ac) 70%,var(--ac2)));color:#0b0b0b;box-shadow:0 10px 30px -8px color-mix(in srgb,var(--ac) 70%,transparent)}
.btn.primary:hover{box-shadow:0 16px 40px -8px color-mix(in srgb,var(--ac) 80%,transparent)}
.btn.ghost{color:#fff;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.06);backdrop-filter:blur(8px)}
.btn.ghost:hover{background:rgba(255,255,255,.12)}
/* header */
header{position:fixed;inset:0 0 auto;z-index:50;transition:background .35s,box-shadow .35s,padding .35s;padding:18px 0}
header.solid{background:color-mix(in srgb,var(--dark) 86%,transparent);backdrop-filter:blur(14px);box-shadow:0 1px 0 rgba(255,255,255,.06);padding:10px 0}
.bar{display:flex;align-items:center;gap:22px}
.brand{display:flex;align-items:center;gap:12px;color:#fff;font-family:var(--head);font-weight:700;font-size:19px;letter-spacing:-.01em;min-width:0}
.brand b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.logo{background:#fff;border-radius:12px;padding:6px 10px;display:flex;align-items:center;height:46px}.logo img{max-height:34px;max-width:140px;width:auto}
.mono{width:42px;height:42px;border-radius:12px;display:grid;place-items:center;background:linear-gradient(135deg,var(--ac),var(--ac2));color:#0b0b0b;font-weight:800;font-size:16px}
nav{margin-left:auto;display:flex;gap:28px;color:rgba(255,255,255,.78);font-weight:500;font-size:15px}nav a:hover{color:#fff}
.bar .btn{padding:11px 18px}
/* hero */
.hero{position:relative;min-height:100vh;min-height:100svh;display:flex;align-items:center;background:radial-gradient(1200px 600px at 85% -10%,var(--dark2),transparent),var(--dark);color:#fff;overflow:hidden;padding:120px 0 90px}
.blob{position:absolute;border-radius:50%;filter:blur(80px);opacity:.45;animation:drift 18s ease-in-out infinite alternate}
.blob.one{width:520px;height:520px;background:var(--ac);top:-140px;left:-160px;opacity:.28}.blob.two{width:460px;height:460px;background:var(--ac2);bottom:-180px;right:10%;animation-delay:-6s;opacity:.3}
@keyframes drift{to{transform:translate(60px,40px) scale(1.12)}}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.05) 1px,transparent 1px);background-size:56px 56px;mask-image:radial-gradient(ellipse at 30% 40%,#000 10%,transparent 70%)}
.hero .wrap{position:relative;display:grid;grid-template-columns:1.08fr .92fr;gap:64px;align-items:center}
.eyebrow{display:inline-flex;align-items:center;gap:10px;padding:8px 14px;border-radius:999px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);font-size:13px;font-weight:600;letter-spacing:.02em;color:rgba(255,255,255,.85)}
.dot{width:8px;height:8px;border-radius:50%;background:var(--ac);box-shadow:0 0 0 0 var(--ac);animation:pulse 2.2s infinite}
@keyframes pulse{70%{box-shadow:0 0 0 10px transparent}100%{box-shadow:0 0 0 0 transparent}}
.hero h1{font-size:clamp(2.6rem,5.6vw,4.7rem);margin:22px 0 20px;font-weight:700}
.hero h1 em{font-style:normal;background:linear-gradient(100deg,var(--ac),var(--ac2));-webkit-background-clip:text;background-clip:text;color:transparent}
.lead{font-size:clamp(1.05rem,1.4vw,1.22rem);color:rgba(255,255,255,.74);max-width:560px;margin:0 0 32px}
.ctas{display:flex;flex-wrap:wrap;gap:12px}
.badges{list-style:none;padding:0;margin:30px 0 0;display:flex;flex-wrap:wrap;gap:10px}.badges li{display:flex;gap:8px;align-items:center;font-size:14px;color:rgba(255,255,255,.85);padding:7px 13px;border-radius:999px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1)}.badges svg{color:var(--ac);width:16px;height:16px}
.visual{position:relative;perspective:1200px}
.media{position:relative;border-radius:28px;overflow:hidden;aspect-ratio:4/4.6;box-shadow:0 40px 80px -30px rgba(0,0,0,.7),0 0 0 1px rgba(255,255,255,.08);transform-style:preserve-3d;transition:transform .3s ease-out;background:var(--dark2)}
.media img{width:100%;height:100%;object-fit:cover;transform:scale(1.04)}
.media::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,transparent 55%,rgba(0,0,0,.45))}
.shine{position:absolute;inset:0;background:radial-gradient(600px circle at var(--mx,50%) var(--my,30%),rgba(255,255,255,.18),transparent 40%);z-index:1;pointer-events:none}
.art{display:grid;place-items:center;background:radial-gradient(circle at 30% 20%,color-mix(in srgb,var(--ac) 45%,transparent),transparent 55%),radial-gradient(circle at 80% 90%,color-mix(in srgb,var(--ac2) 45%,transparent),transparent 55%),linear-gradient(160deg,var(--dark2),var(--dark))}
.art .big{width:46%;height:46%;fill:none;stroke:#fff;stroke-width:1.1;stroke-linecap:round;stroke-linejoin:round;opacity:.92;filter:drop-shadow(0 10px 30px color-mix(in srgb,var(--ac) 60%,transparent));animation:float 6s ease-in-out infinite}
.rings{position:absolute;inset:0;display:grid;place-items:center}.rings i{position:absolute;border:1px solid rgba(255,255,255,.12);border-radius:50%;width:60%;aspect-ratio:1;animation:ring 6s linear infinite}.rings i:nth-child(2){animation-delay:-2s}.rings i:nth-child(3){animation-delay:-4s}
@keyframes ring{from{transform:scale(.6);opacity:.9}to{transform:scale(1.6);opacity:0}}@keyframes float{50%{transform:translateY(-12px)}}
.artname{position:absolute;bottom:26px;left:0;right:0;text-align:center;font-family:var(--head);font-weight:700;font-size:20px;color:rgba(255,255,255,.9);z-index:2;padding:0 20px}
.float{position:absolute;z-index:3;display:flex;gap:12px;align-items:center;padding:14px 18px;border-radius:18px;background:rgba(255,255,255,.92);color:#0b0b0b;box-shadow:0 20px 40px -12px rgba(0,0,0,.45);animation:float 7s ease-in-out infinite}
.float svg{color:var(--ac);width:22px;height:22px;background:color-mix(in srgb,var(--ac) 14%,#fff);padding:9px;box-sizing:content-box;border-radius:12px}
.float small{display:block;font-size:12px;color:#555;line-height:1.2}.float b{font-size:15px}
.float.a{left:-34px;bottom:46px}.float.b{right:-22px;top:42px;animation-delay:-3s}
/* ribbon */
.ribbon{background:linear-gradient(90deg,var(--ac),var(--ac2));color:#0b0b0b;overflow:hidden;white-space:nowrap;padding:16px 0;font-family:var(--head);font-weight:700;font-size:18px}
.ribbon div{display:inline-flex;gap:44px;padding-right:44px;animation:marq 28s linear infinite}.ribbon span{display:inline-flex;align-items:center;gap:44px}.ribbon span::after{content:"✦";opacity:.6}
@keyframes marq{to{transform:translateX(-50%)}}
/* sections */
section{padding:110px 0}.kicker{display:inline-block;font-size:13px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:color-mix(in srgb,var(--ac) 75%,var(--ink));margin-bottom:14px}
.head{max-width:680px;margin-bottom:56px}.head h2{font-size:clamp(2rem,3.6vw,3rem)}.head p{color:color-mix(in srgb,var(--ink) 65%,transparent);font-size:1.08rem;margin:16px 0 0}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:22px}.cards.n4{grid-template-columns:repeat(4,1fr)}.cards.n2{grid-template-columns:repeat(2,1fr)}.cards.n4 .card{padding:28px}
.card{position:relative;background:#fff;border-radius:var(--r);padding:32px;border:1px solid color-mix(in srgb,var(--ink) 8%,transparent);transition:transform .35s,box-shadow .35s,border-color .35s;overflow:hidden}
.card::before{content:"";position:absolute;inset:auto -40% -60% auto;width:220px;height:220px;border-radius:50%;background:radial-gradient(circle,color-mix(in srgb,var(--ac) 22%,transparent),transparent 70%);opacity:0;transition:opacity .35s}
.card:hover{transform:translateY(-6px);box-shadow:0 30px 60px -30px color-mix(in srgb,var(--ink) 45%,transparent);border-color:color-mix(in srgb,var(--ac) 45%,transparent)}.card:hover::before{opacity:1}
.ic{width:54px;height:54px;border-radius:16px;display:grid;place-items:center;background:linear-gradient(135deg,var(--ac),var(--ac2));color:#0b0b0b;margin-bottom:22px;box-shadow:0 12px 24px -10px color-mix(in srgb,var(--ac) 70%,transparent)}.ic svg{width:26px;height:26px}
.card h3{font-size:1.3rem;margin-bottom:8px}.card p{margin:0;color:color-mix(in srgb,var(--ink) 62%,transparent)}
.card .more{display:inline-flex;align-items:center;gap:6px;margin-top:18px;font-weight:600;font-size:14px;color:color-mix(in srgb,var(--ac) 70%,var(--ink))}.card .more svg{width:16px;height:16px;transition:transform .25s}.card:hover .more svg{transform:translateX(4px)}
.gal{display:grid;grid-template-columns:2fr 1fr 1fr;grid-auto-rows:240px;gap:16px}.gal figure{margin:0;border-radius:var(--r);overflow:hidden;position:relative}.gal figure:first-child{grid-row:span 2}.gal img{width:100%;height:100%;object-fit:cover;transition:transform .8s}.gal figure:hover img{transform:scale(1.06)}
.gal.n2{grid-template-columns:1fr 1fr;grid-auto-rows:340px}.gal.n2 figure:first-child{grid-row:auto}.gal.n3 figure:first-child{grid-row:span 2}.gal.n3{grid-template-columns:2fr 1fr}.gal.n4 figure:last-child{grid-column:span 2}
.dark{background:var(--dark);color:#fff;position:relative;overflow:hidden}.dark .head p{color:rgba(255,255,255,.66)}.dark .kicker{color:var(--ac)}
.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:26px;position:relative}
.steps::before{content:"";position:absolute;top:34px;left:8%;right:8%;height:1px;background:linear-gradient(90deg,transparent,rgba(255,255,255,.25),transparent)}
.step{position:relative;padding:30px;border-radius:var(--r);background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);backdrop-filter:blur(6px)}
.num{width:68px;height:68px;border-radius:50%;display:grid;place-items:center;font-family:var(--head);font-weight:800;font-size:24px;color:#0b0b0b;background:linear-gradient(135deg,var(--ac),var(--ac2));margin-bottom:22px;box-shadow:0 0 0 8px rgba(255,255,255,.04)}
.step h3{font-size:1.25rem;margin-bottom:8px}.step p{margin:0;color:rgba(255,255,255,.66)}
.about{display:grid;grid-template-columns:1fr 1fr;gap:70px;align-items:center}
.about .pic{border-radius:28px;overflow:hidden;aspect-ratio:5/4;box-shadow:0 40px 80px -40px color-mix(in srgb,var(--ink) 60%,transparent)}.about .pic img{width:100%;height:100%;object-fit:cover}
.about .pic.art{display:grid;place-items:center;aspect-ratio:5/4}.about .pic.art svg{width:34%;height:34%;fill:none;stroke:#fff;stroke-width:1.2;stroke-linecap:round;stroke-linejoin:round}
.about p.big{font-size:1.2rem;line-height:1.7;color:color-mix(in srgb,var(--ink) 80%,transparent);margin:22px 0 28px}
.checks{list-style:none;padding:0;margin:0;display:grid;gap:12px}.checks li{display:flex;gap:12px;align-items:center;font-weight:500}.checks svg{color:#0b0b0b;background:var(--ac);border-radius:50%;padding:4px;width:22px;height:22px;box-sizing:border-box}
.band{background:linear-gradient(120deg,var(--ac),var(--ac2));color:#0b0b0b;border-radius:32px;padding:64px;display:flex;align-items:center;justify-content:space-between;gap:30px;position:relative;overflow:hidden}
.band::after{content:"";position:absolute;right:-80px;top:-80px;width:320px;height:320px;border-radius:50%;border:60px solid rgba(255,255,255,.18)}
.band h2{font-size:clamp(2rem,3.4vw,2.9rem);max-width:560px}.band p{margin:10px 0 0;font-size:1.08rem;opacity:.8}
.band .btn{background:#0b0b0b;color:#fff;position:relative;z-index:1}.band .tel{display:block;font-family:var(--head);font-weight:800;font-size:clamp(1.6rem,2.6vw,2.2rem);margin-top:14px;position:relative;z-index:1}
.contact{display:grid;grid-template-columns:.9fr 1.1fr;gap:40px;align-items:start}
.info{display:grid;gap:16px}.info a,.info div{display:flex;gap:16px;align-items:center;padding:22px;border-radius:var(--r);background:#fff;border:1px solid color-mix(in srgb,var(--ink) 8%,transparent);transition:border-color .25s,transform .25s}.info a:hover{border-color:var(--ac);transform:translateX(4px)}
.info svg{width:24px;height:24px;color:color-mix(in srgb,var(--ac) 75%,var(--ink))}.info small{display:block;color:color-mix(in srgb,var(--ink) 55%,transparent);font-size:13px}.info b{font-size:1.05rem;word-break:break-word}
form{background:#fff;border-radius:28px;padding:38px;box-shadow:0 30px 70px -40px color-mix(in srgb,var(--ink) 50%,transparent);border:1px solid color-mix(in srgb,var(--ink) 6%,transparent)}
form h3{font-size:1.55rem;margin-bottom:22px}.row{display:grid;grid-template-columns:1fr 1fr;gap:14px}
label{display:block;font-size:13px;font-weight:600;margin-bottom:14px;color:color-mix(in srgb,var(--ink) 70%,transparent)}
input,select,textarea{width:100%;margin-top:6px;padding:14px 16px;border-radius:14px;border:1px solid color-mix(in srgb,var(--ink) 14%,transparent);font:inherit;color:var(--ink);background:var(--light);transition:border-color .2s,box-shadow .2s}
input:focus,select:focus,textarea:focus{outline:none;border-color:var(--ac);box-shadow:0 0 0 4px color-mix(in srgb,var(--ac) 20%,transparent)}
form .btn{width:100%;justify-content:center;border:0;cursor:pointer;margin-top:6px}.sent{display:none;margin-top:14px;padding:14px 16px;border-radius:14px;background:color-mix(in srgb,var(--ac) 14%,#fff);font-weight:500}
footer{background:var(--dark);color:rgba(255,255,255,.7);padding:60px 0 120px}.foot{display:flex;justify-content:space-between;gap:30px;flex-wrap:wrap;align-items:center}.foot nav{margin:0}
/* concept pill */
.ddd{position:fixed;left:18px;bottom:18px;z-index:60;display:flex;align-items:center;gap:10px;padding:9px 10px 9px 14px;border-radius:999px;background:rgba(10,10,12,.82);backdrop-filter:blur(10px);color:#fff;font-size:12.5px;box-shadow:0 10px 30px -10px rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.12)}
.ddd a{font-weight:700;color:#fff;background:linear-gradient(135deg,#38bdf8,#818cf8);padding:6px 11px;border-radius:999px}.ddd button{background:none;border:0;color:rgba(255,255,255,.6);font-size:16px;cursor:pointer;padding:0 4px}
.mbar{display:none}.ddd .s{display:none}
/* motion layer: scroll progress, split headings, parallax, reactive cursor */
.prog{position:fixed;left:0;top:0;height:3px;width:100%;z-index:70;transform-origin:0 50%;transform:scaleX(0);background:linear-gradient(90deg,var(--ac),var(--ac2));pointer-events:none}
header.hide{transform:translateY(-110%)}header{transition:background .35s,box-shadow .35s,padding .35s,transform .45s cubic-bezier(.2,.7,.2,1)}
.layers{position:absolute;inset:0;pointer-events:none;will-change:transform}
.hero::after{content:"";position:absolute;inset:0;pointer-events:none;background:radial-gradient(520px circle at var(--hx,70%) var(--hy,30%),rgba(255,255,255,.07),transparent 60%);transition:background .2s}
.hero .wrap{will-change:transform,opacity}
.w{display:inline-block;overflow:hidden;vertical-align:top;padding-bottom:.1em;margin-bottom:-.1em}.w>span{display:inline-block;transform:translateY(110%);transition:transform 1.05s cubic-bezier(.16,.84,.24,1);transition-delay:calc(var(--i) * 55ms)}
.split.in .w>span{transform:none}
.cards{perspective:1400px}.card[data-r]{transform:translateY(46px) rotateX(12deg);transform-origin:50% 100%}.card[data-r].in{transform:none}.card[data-r].in:hover{transform:translateY(-6px)}
.card::before{inset:0!important;width:auto!important;height:auto!important;border-radius:inherit!important;background:radial-gradient(280px circle at var(--x,50%) var(--y,50%),color-mix(in srgb,var(--ac) 18%,transparent),transparent 65%)!important}
.steps::before{transform-origin:0 50%;transform:scaleX(var(--line,0));background:linear-gradient(90deg,var(--ac),var(--ac2))!important;height:2px!important;opacity:.7}
.pic[data-r]{clip-path:inset(14% 14% 14% 14% round 28px);transform:scale(1.04);transition:clip-path 1.3s cubic-bezier(.16,.84,.24,1),transform 1.3s cubic-bezier(.16,.84,.24,1),opacity .8s}.pic[data-r].in{clip-path:inset(0 round 28px);transform:none}
.band[data-r]{transform:translateY(40px) scale(.94)}.band[data-r].in{transform:none}
.gal img,.about .pic img{scale:1.16;will-change:translate}
.gal[data-r] figure{opacity:0;transform:translateY(40px);transition:opacity .9s,transform 1.1s cubic-bezier(.16,.84,.24,1)}.gal[data-r].in figure{opacity:1;transform:none}.gal[data-r].in figure:nth-child(2){transition-delay:.1s}.gal[data-r].in figure:nth-child(3){transition-delay:.2s}.gal[data-r].in figure:nth-child(4){transition-delay:.3s}
.btn{will-change:translate}
.cur{position:fixed;left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:1.5px solid color-mix(in srgb,var(--ac) 75%,#fff);pointer-events:none;z-index:90;opacity:0;transition:width .3s,height .3s,margin .3s,background .3s,border-color .3s,opacity .3s}
.cur.on{opacity:.85}.cur.hov{width:62px;height:62px;margin:-31px 0 0 -31px;background:color-mix(in srgb,var(--ac) 16%,transparent);border-color:color-mix(in srgb,var(--ac) 40%,transparent)}.cur.down{width:24px;height:24px;margin:-12px 0 0 -12px}
@media (pointer:coarse){.cur{display:none}}
/* reveal */
[data-r]{opacity:0;transform:translateY(28px);transition:opacity .9s cubic-bezier(.2,.7,.2,1),transform .9s cubic-bezier(.2,.7,.2,1)}[data-r].in{opacity:1;transform:none}
@media (max-width:980px){.hero .wrap,.about,.contact{grid-template-columns:1fr}.visual{max-width:520px}.cards,.cards.n4,.steps{grid-template-columns:1fr 1fr}.steps::before{display:none}nav{display:none}.bar .btn.primary{display:none}.band{flex-direction:column;align-items:flex-start;padding:44px}.gal,.gal.n3{grid-template-columns:1fr 1fr;grid-auto-rows:200px}.gal figure:first-child{grid-column:span 2;grid-row:auto}.gal.n2 figure:first-child{grid-column:auto}}
@media (max-width:640px){section{padding:80px 0}.cards,.cards.n4,.cards.n2,.steps,.row{grid-template-columns:1fr}.hero{padding-top:104px}.float.a{left:12px;bottom:14px}.float.b{right:12px;top:14px}.bar .btn.ghost span{display:none}.bar .btn.ghost{padding:11px}form{padding:26px}
.mbar{display:grid;grid-template-columns:${tel ? '1fr 1.4fr' : '1fr'};gap:10px;position:fixed;left:0;right:0;bottom:0;z-index:55;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:rgba(255,255,255,.94);backdrop-filter:blur(10px);box-shadow:0 -10px 30px -12px rgba(0,0,0,.25)}
.mbar .btn{justify-content:center;padding:14px}.mbar .ghost{color:var(--ink);border-color:color-mix(in srgb,var(--ink) 18%,transparent)}.ddd{bottom:84px;left:10px}.ddd .l{display:none}.ddd .s{display:inline}}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}[data-r],.card[data-r],.band[data-r],.gal[data-r] figure{opacity:1;transform:none}.pic[data-r]{clip-path:none;transform:none}.w>span{transform:none}.cur{display:none}}
</style></head>
<body>
<div class="prog" aria-hidden="true"></div><div class="cur" aria-hidden="true"></div>
<header id="top"><div class="wrap bar">
<a class="brand" href="#top">${brand}<b>${name}</b></a>
<nav><a href="#services">Services</a><a href="#about">About</a><a href="#contact">Contact</a></nav>
${callBtn}${primary}
</div></header>

<main>
<section class="hero"><div class="layers"><div class="blob one"></div><div class="blob two"></div></div><div class="grid"></div>
<div class="wrap">
<div data-r>
<span class="eyebrow"><span class="dot"></span>${esc(th.label)}${loc ? ' · ' + esc(loc) : ''}</span>
<h1 class="split">${emph(th.headline(city))}</h1>
<p class="lead">${esc(th.sub(city))}</p>
<div class="ctas">${primary}${callBtn}</div>
${badges}
</div>
<div class="visual" data-r>${heroMedia}${floatA}${floatB}</div>
</div></section>

<div class="ribbon" aria-hidden="true"><div>${[0, 1].map(() => `<span>${svc.map((s) => esc(s.title)).join('</span><span>')}</span>`).join('')}</div></div>

<section id="services"><div class="wrap">
<div class="head" data-r><span class="kicker">What we do</span><h2 class="split">${esc(th.svcHead || 'Everything you need, handled by one team.')}</h2><p>${esc(th.sub(city))}</p></div>
<div class="cards n${svc.length}">${svc.map((s, i) => `<article class="card" data-r style="transition-delay:${(i % 3) * 90}ms"><div class="ic">${icon(s.icon)}</div><h3>${esc(s.title)}</h3><p>${esc(s.line)}</p><a class="more" href="#contact">${esc(th.cta)} ${icon('arrow')}</a></article>`).join('')}</div>
</div></section>

${gallery.length >= 2 ? `<section style="padding-top:0"><div class="wrap"><div class="gal n${Math.min(gallery.length, 4) === 4 ? 4 : gallery.length}" data-r>${gallery.slice(0, gallery.length === 3 ? 3 : 4).map((g) => `<figure><img src="${g}" alt="${name}" loading="lazy"></figure>`).join('')}</div></div></section>` : ''}

<section class="dark"><div class="blob two" style="opacity:.18;left:-10%;right:auto"></div><div class="wrap" style="position:relative">
<div class="head" data-r><span class="kicker">How it works</span><h2 class="split">Simple from the first call.</h2></div>
<div class="steps" id="steps">${th.steps.map((s, i) => `<div class="step" data-r style="transition-delay:${i * 120}ms"><div class="num">0${i + 1}</div><h3>${esc(s[0])}</h3><p>${esc(s[1])}</p></div>`).join('')}</div>
</div></section>

<section id="about"><div class="wrap about">
${aboutImg ? `<div class="pic" data-r><img src="${aboutImg}" alt="${name}" loading="lazy"></div>` : `<div class="pic art" data-r><svg viewBox="0 0 24 24">${path(th.art)}</svg></div>`}
<div data-r><span class="kicker">About us</span><h2 class="split" style="font-size:clamp(2rem,3.4vw,2.8rem)">${name}</h2>
<p class="big">${esc(about)}</p>
<ul class="checks">${aboutChecks(rec, th).map((c) => `<li>${icon('check')}${esc(c)}</li>`).join('')}</ul>
</div></div></section>

<section style="padding-top:0"><div class="wrap"><div class="band" data-r>
<div><h2 class="split">Ready when you are.</h2><p>${esc(th.formTitle)} in under a minute${tel ? ', or give us a call' : ''}.</p></div>
<div>${tel ? `<a class="btn" href="tel:${tel}">${icon('phone')}Call now</a><a class="tel" href="tel:${tel}">${esc(rec.phone)}</a>` : `<a class="btn" href="#contact">${esc(th.cta)} ${icon('arrow')}</a>`}</div>
</div></div></section>

<section id="contact" style="padding-top:20px"><div class="wrap contact">
<div data-r><span class="kicker">Contact</span><h2 class="split" style="font-size:clamp(2rem,3.4vw,2.8rem);margin-bottom:28px">Let's get you taken care of.</h2>
<div class="info">
${tel ? `<a href="tel:${tel}">${icon('phone')}<span><small>Call or text</small><b>${esc(rec.phone)}</b></span></a>` : ''}
${rec.email ? `<a href="mailto:${esc(rec.email)}">${icon('mail')}<span><small>Email</small><b>${esc(rec.email)}</b></span></a>` : ''}
${loc ? `<div>${icon('pin')}<span><small>Serving</small><b>${esc(loc)} &amp; surrounding areas</b></span></div>` : ''}
</div></div>
<form data-r id="f"><h3>${esc(th.formTitle)}</h3>
<div class="row"><label>Name<input name="n" autocomplete="name" required></label><label>Phone<input name="p" type="tel" autocomplete="tel"></label></div>
<label>Email<input name="e" type="email" autocomplete="email"></label>
${options ? `<label>What do you need?<select name="s">${options}<option>Something else</option></select></label>` : ''}
<label>Details<textarea name="m" rows="4" placeholder="A few words about what you need"></textarea></label>
<button class="btn primary" type="submit">Send request ${icon('arrow')}</button>
<div class="sent" id="sent">Concept preview: on your live site, this request goes straight to your inbox and phone.</div>
</form></div></section>
</main>

<footer><div class="wrap foot"><a class="brand" href="#top">${brand}<b>${name}</b></a>
<nav style="display:flex"><a href="#services">Services</a><a href="#about">About</a><a href="#contact">Contact</a></nav>
<small>© ${year} ${name}</small></div></footer>

<div class="mbar">${tel ? `<a class="btn ghost" href="tel:${tel}">${icon('phone')}Call</a>` : ''}<a class="btn primary" href="#contact">${esc(th.cta)}</a></div>
<div class="ddd" id="ddd"><span class="l">Homepage concept by Delaware Dev &amp; Design</span><span class="s">Concept by DE Dev &amp; Design</span><a href="${esc(rec.booking)}" target="_blank" rel="noopener">Talk to Mark</a><button aria-label="Hide" onclick="this.parentNode.remove()">×</button></div>

<script>
(function(){
var d=document,w=window,RM=matchMedia('(prefers-reduced-motion:reduce)').matches,FINE=matchMedia('(pointer:fine)').matches;
var h=d.getElementById('top'),prog=d.querySelector('.prog'),hero=d.querySelector('.hero'),hw=hero&&hero.querySelector('.wrap'),lay=hero&&hero.querySelector('.layers');
var rib=d.querySelector('.ribbon div'),steps=d.getElementById('steps');
// split headings into words (keeps <em> gradients intact)
d.querySelectorAll('.split').forEach(function(el){var i=0;Array.prototype.slice.call(el.childNodes).forEach(function(n){
 if(n.nodeType===3){var f=d.createDocumentFragment();n.textContent.split(/(\\s+)/).forEach(function(t){if(!t)return;if(/^\\s+$/.test(t)){f.appendChild(d.createTextNode(t));return}
  var o=d.createElement('span');o.className='w';var x=d.createElement('span');x.style.setProperty('--i',i++);x.textContent=t;o.appendChild(x);f.appendChild(o)});n.parentNode.replaceChild(f,n)}
 else if(n.nodeType===1){var f2=d.createDocumentFragment(),tag=n.tagName.toLowerCase();n.textContent.split(/(\\s+)/).forEach(function(t){if(!t)return;if(/^\\s+$/.test(t)){f2.appendChild(d.createTextNode(t));return}
  var o=d.createElement('span');o.className='w';var x=d.createElement('span');x.style.setProperty('--i',i++);var e=d.createElement(tag);e.textContent=t;x.appendChild(e);o.appendChild(x);f2.appendChild(o)});n.parentNode.replaceChild(f2,n)}})});
var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{threshold:.14,rootMargin:'0px 0px -6% 0px'});
d.querySelectorAll('[data-r],.split').forEach(function(el){io.observe(el)});
var hh=d.querySelector('.hero h1');if(hh)requestAnimationFrame(function(){hh.classList.add('in')});
if(RM){if(rib)rib.style.animation='none';d.querySelectorAll('[data-r],.split').forEach(function(el){el.classList.add('in')});}
// scroll loop: progress, header, hero parallax, image parallax, velocity marquee, steps line
var lastY=scrollY,vel=0,mx=0,dir=1,ticking=false,vh=innerHeight;addEventListener('resize',function(){vh=innerHeight},{passive:true});
var par=[].slice.call(d.querySelectorAll('.gal img,.about .pic img'));
if(rib&&!RM)rib.style.animation='none';
function frame(){
 var y=scrollY,dy=y-lastY;lastY=y;vel+=(dy-vel)*.12;
 var max=d.documentElement.scrollHeight-vh;if(prog)prog.style.transform='scaleX('+(max>0?y/max:0)+')';
 h.classList.toggle('solid',y>40);if(y>vh*.9&&dy>2)h.classList.add('hide');else if(dy<-2||y<vh*.9)h.classList.remove('hide');
 if(!RM){
  if(hw&&y<vh*1.2){var k=y/vh;hw.style.transform='translate3d(0,'+(y*.22)+'px,0)';hw.style.opacity=String(Math.max(0,1-k*1.1));if(lay)lay.style.transform='translate3d(0,'+(y*.38)+'px,0)'}
  for(var i=0;i<par.length;i++){var r=par[i].parentNode.getBoundingClientRect();if(r.bottom<0||r.top>vh)continue;var o=(r.top+r.height/2-vh/2)/vh;par[i].style.translate='0 '+(o*-9).toFixed(2)+'%'}
  if(rib){if(Math.abs(dy)>0.5)dir=dy>0?1:-1;mx-=(.045+Math.min(Math.abs(vel)*.02,.9))*dir;if(mx<=-50)mx+=50;if(mx>0)mx-=50;rib.style.transform='translate3d('+mx+'%,0,0) skewX('+Math.max(-10,Math.min(10,-vel*.35)).toFixed(2)+'deg)'}
  if(steps){var sr=steps.getBoundingClientRect();steps.style.setProperty('--line',Math.max(0,Math.min(1,(vh*.85-sr.top)/(sr.height+vh*.3))).toFixed(3))}
 }
 requestAnimationFrame(frame)}
requestAnimationFrame(frame);
// reactive cursor: trailing ring, grows on anything clickable, hero spotlight, card glow, magnetic buttons, hero tilt
if(FINE&&!RM){
 var c=d.querySelector('.cur'),tx=-100,ty=-100,cx=-100,cy=-100;
 addEventListener('pointermove',function(e){tx=e.clientX;ty=e.clientY;c.classList.add('on');
  var t=e.target.closest&&e.target.closest('a,button,input,select,textarea,label,.card');c.classList.toggle('hov',!!t)},{passive:true});
 d.addEventListener('pointerleave',function(){c.classList.remove('on')});addEventListener('pointerdown',function(){c.classList.add('down')});addEventListener('pointerup',function(){c.classList.remove('down')});
 (function loop(){cx+=(tx-cx)*.18;cy+=(ty-cy)*.18;c.style.transform='translate3d('+cx.toFixed(1)+'px,'+cy.toFixed(1)+'px,0)';requestAnimationFrame(loop)})();
 if(hero)hero.addEventListener('pointermove',function(e){var r=hero.getBoundingClientRect();hero.style.setProperty('--hx',(e.clientX-r.left)+'px');hero.style.setProperty('--hy',(e.clientY-r.top)+'px')});
 d.querySelectorAll('.card').forEach(function(k){k.addEventListener('pointermove',function(e){var r=k.getBoundingClientRect();k.style.setProperty('--x',(e.clientX-r.left)+'px');k.style.setProperty('--y',(e.clientY-r.top)+'px')})});
 d.querySelectorAll('.btn').forEach(function(b){b.addEventListener('pointermove',function(e){var r=b.getBoundingClientRect();b.style.translate=((e.clientX-r.left-r.width/2)*.18).toFixed(1)+'px '+((e.clientY-r.top-r.height/2)*.28).toFixed(1)+'px'});b.addEventListener('pointerleave',function(){b.style.translate=''})});
 var t=d.querySelector('.tilt');if(t){var v=t.parentNode;v.addEventListener('pointermove',function(e){var r=v.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
  t.style.transform='rotateY('+((x-.5)*10)+'deg) rotateX('+((.5-y)*8)+'deg)';t.style.setProperty('--mx',x*100+'%');t.style.setProperty('--my',y*100+'%')});v.addEventListener('pointerleave',function(){t.style.transform=''})}
}
d.getElementById('f').addEventListener('submit',function(e){e.preventDefault();d.getElementById('sent').style.display='block'});
var sent=false;function beacon(){if(sent||d.visibilityState!=='visible')return;sent=true;try{navigator.sendBeacon('/c/${rec.slug}/v','1')}catch(e){}}
setTimeout(beacon,4000);addEventListener('scroll',function(){if(scrollY>300)setTimeout(beacon,800)},{passive:true,once:true});
})();
</script>
</body></html>`;
}

function buildServices(rec: ConceptRecord, th: Theme): { title: string; line: string; icon: string }[] {
  const neutral = ['Request it online or give us a call.', 'Scheduled at a time that works for you.', 'Ask about it when you reach out.'];
  const label = th.label.toLowerCase();
  const found = rec.services.filter((t) => !(t.split(' ').length === 1 && label.includes(t.toLowerCase()))).map((t, i) => {
    const d = th.services.find((x) => sharesWord(x[0], t));
    return { title: t, line: d ? d[1] : neutral[i % neutral.length], icon: d ? d[2] : iconFor(t, th) };
  });
  const target = found.length >= 3 ? (found.length === 5 ? 6 : Math.min(found.length, 6)) : Math.min(6, Math.max(3, th.services.length));
  const out = found.slice(0, 6);
  for (const d of th.services) {
    if (out.length >= target) break;
    if (!out.some((x) => sharesWord(x.title, d[0]))) out.push({ title: d[0], line: d[1], icon: d[2] });
  }
  return out.length === 5 ? out.slice(0, 4) : out;
}

function aboutChecks(rec: ConceptRecord, th: Theme): string[] {
  const out = [...rec.badges];
  if (rec.city) out.push(`Serving ${rec.city} and nearby`);
  out.push(th.steps[1][1].replace(/\.$/, ''));
  if (rec.phone) out.push('Call or text, whatever is easier');
  return out.slice(0, 4);
}

const ICON_WORDS: [RegExp, string][] = [
  [/heat|furnace|boiler|fire/i, 'flame'], [/cool|a\/?c\b|air cond/i, 'snow'], [/drain|water|leak|plumb|sewer/i, 'droplet'],
  [/install|new |replace/i, 'home'], [/repair|maint|tune|service|fix/i, 'wrench'], [/tree|trim|prun/i, 'tree'],
  [/lawn|mow|landscap|garden|plant|mulch|sod/i, 'leaf'], [/patio|paver|wall|hardscap|commercial/i, 'building'], [/roof|gutter/i, 'roof'],
  [/color|style|highlight|balayage|nail|lash|brow|facial|makeup/i, 'sparkle'], [/cut|hair|fade|beard|shave|barber/i, 'scissors'],
  [/class|group|family|kids/i, 'users'], [/train|strength|gym/i, 'dumbbell'], [/tax|book|payroll|account/i, 'chart'],
  [/menu|food|lunch|dinner|breakfast|brunch|catering|pizza|burger/i, 'utensils'], [/inspect|safety|insur/i, 'shield'],
  [/brake|tire|engine|oil|auto|car/i, 'car'], [/electric|power|battery/i, 'bolt'], [/ring|diamond|bridal|engagement|jewel/i, 'gem'],
  [/schedul|appointment|event|camp/i, 'calendar'], [/deliver|freight|truck|logist/i, 'truck'],
];
function iconFor(title: string, th: Theme): string { for (const [re, ic] of ICON_WORDS) if (re.test(title)) return ic; return th.art; }
function sharesWord(a: string, b: string): boolean {
  const w = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter((x) => x.length > 3).map((x) => x.replace(/s$/, ''));
  const A = w(a); return w(b).some((x) => A.includes(x));
}

/* ------------------------------ helpers ------------------------------ */

/** A favicon for businesses that don't have one: their initials on the theme gradient. */
function favSvg(initials: string, a: string, b: string): string {
  const fs = initials.length > 1 ? 30 : 38;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="64" height="64" rx="16" fill="url(#g)"/><text x="32" y="${fs > 30 ? 45 : 42}" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="800" font-size="${fs}" fill="#0b0b0b">${esc(initials)}</text></svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}

function icon(name: string): string { return `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${path(name)}</svg>`; }
function path(name: string): string { return `<path d="${ICONS[name] || ICONS.sparkle}"/>`; }
function emph(h: string): string {
  // Highlight the last two words of the headline with the accent gradient.
  const words = esc(h).split(' ');
  if (words.length < 4) return words.join(' ');
  return words.slice(0, -2).join(' ') + ' <em>' + words.slice(-2).join(' ') + '</em>';
}
function esc(s: string): string { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!)); }
function decode(s: string): string {
  return s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;|&rsquo;|&lsquo;/g, "'").replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&ndash;/g, '–').replace(/&mdash;/g, '—').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}
function trimSentence(s: string, max: number): string {
  s = s.replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '));
  return end > max * 0.5 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, '') + '…';
}
function titleCase(s: string): string {
  if (/[a-z]/.test(s) && /[A-Z]/.test(s)) return s;
  return s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(And|Of|The|For|To|In|On|With)\b/g, (m) => m.toLowerCase()).replace(/^./, (m) => m.toUpperCase()).replace(/\b(Hvac|Ac)\b/g, (m) => m.toUpperCase());
}
function slugify(s: string): string { return s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'concept'; }
function hostOf(u: string): string { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } }
function fmtPhone(p: string): string {
  const d = p.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : '';
}
async function fetchT(url: string, ms: number, init: RequestInit = {}): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, { ...init, signal: ctl.signal }); } finally { clearTimeout(t); }
}
