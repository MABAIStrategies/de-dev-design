// Private screenshot endpoint for the DDD Engine (Apps Script). POST /api/shot with
// { secret, url, mode: 'desktop' | 'mobile' } -> image/jpeg. Uses Cloudflare Browser Run (free tier: 10 min/day).
import puppeteer from '@cloudflare/puppeteer';
import type { Env } from './env';

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });

export async function handleShot(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
  if (!env.BROWSER || !env.LEAD_FORWARD_SECRET) return json({ ok: false, error: 'not_configured' }, 503);
  let body: { secret?: string; url?: string; mode?: string };
  try { body = await req.json(); } catch { return json({ ok: false, error: 'bad_json' }, 400); }
  if (body.secret !== env.LEAD_FORWARD_SECRET) return json({ ok: false, error: 'unauthorized' }, 401);
  let target: URL;
  try { target = new URL(String(body.url)); } catch { return json({ ok: false, error: 'bad_url' }, 400); }
  if (!/^https?:$/.test(target.protocol) || /^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(target.hostname)) return json({ ok: false, error: 'bad_url' }, 400);
  const mobile = body.mode === 'mobile';
  const browser = await puppeteer.launch(env.BROWSER);
  try {
    const page = await browser.newPage();
    await page.setViewport(mobile ? { width: 390, height: 780, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : { width: 1280, height: 800, deviceScaleFactor: 1 });
    if (mobile) await page.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1');
    let status = 0;
    let loaded = false;
    try {
      const res = await page.goto(target.toString(), { waitUntil: 'networkidle2', timeout: 25000 });
      status = res ? res.status() : 0;
      loaded = status > 0 && status < 400 && !/^(chrome-error|about:blank)/.test(page.url());
    } catch (err) {
      console.log('[shot] goto', String(err));
    }
    // Plain-http sites can be blocked by the browser's HTTPS-first behavior. Fetch the page server-side and render it instead.
    if (!loaded) {
      try {
        const r = await fetch(target.toString(), { redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0 Safari/537.36' } });
        status = r.status;
        if (r.ok) {
          let html = await r.text();
          const base = '<base href="' + r.url.replace(/"/g, '') + '">';
          html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + base) : base + html;
          await page.setContent(html, { waitUntil: 'load', timeout: 20000 }).catch((e) => console.log('[shot] setContent', String(e)));
          loaded = true;
        }
      } catch (err) {
        console.log('[shot] fallback fetch', String(err));
      }
    }
    if (!loaded) return json({ ok: false, error: 'unreachable', status }, 502);
    await new Promise((r) => setTimeout(r, 1200));
    const img = await page.screenshot({ type: 'jpeg', quality: 62 });
    return new Response(img, { headers: { 'content-type': 'image/jpeg', 'x-status': String(status), 'x-final-url': page.url(), 'cache-control': 'no-store' } });
  } catch (err) {
    console.error('[shot] failed', String(err));
    return json({ ok: false, error: 'shot_failed' }, 502);
  } finally {
    await browser.close();
  }
}
