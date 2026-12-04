// Cloudflare Worker entry: /api/* runs here; every other request is served from the built site (dist/).
import type { Env } from './env';
import { handleLead } from './lead';
import { handleVoice } from './voice';
import { handleShot } from './shot';
import { handleConceptApi, handleConceptPage } from './concept';

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const { pathname } = url;
    // One canonical address: www.dedevanddesign.com -> dedevanddesign.com (path and query kept).
    if (url.hostname.startsWith('www.')) {
      url.hostname = url.hostname.slice(4);
      return Response.redirect(url.toString(), 308);
    }
    try {
      if (pathname === '/api/lead') return await handleLead(req, env);
      if (pathname === '/api/voice') return await handleVoice(req, env);
      if (pathname === '/api/shot') return await handleShot(req, env);
      if (pathname === '/api/concept') return await handleConceptApi(req, env);
      if (pathname.startsWith('/c/')) return await handleConceptPage(req, env, pathname);
      if (pathname.startsWith('/api/')) return new Response('{"error":"not_found"}', { status: 404, headers: { 'content-type': 'application/json' } });
    } catch (err) {
      console.error('[worker] unhandled', String(err));
      return new Response('{"ok":false,"error":"server_error"}', { status: 500, headers: { 'content-type': 'application/json' } });
    }
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
