# Delaware Dev & Design: Studio Site

**Live:** [dedevanddesign.com](https://dedevanddesign.com) (Cloudflare Workers)

A design-within-a-design studio site. A 3D monitor shows a live page; scrolling pushes the camera through the
glass, and the visitor designs their own site in real time across six steps (Who, Structure, Feel, Voice,
Colors, Shape & motion). Saving the design captures them as a lead.

Built for active businesses in Delaware and Greater Philadelphia with dated sites or no site at all.

## Stack
| Layer | Tech |
|---|---|
| Front end | Vite, TypeScript, Three.js (WebGL shader backdrop + CSS3D monitor), GSAP ScrollTrigger, Lenis |
| Server | Cloudflare Worker (`worker/`): `/api/lead`, `/api/voice`; static site served from `dist/` |
| Leads | Nexus CRM (Supabase RPC `dedd_ingest_lead`), Google Apps Script (Sheet log + Gmail notices), optional Zapier |
| AI | Claude API for the Voice step (font picks + ideal customers), with a built-in local fallback engine |

## Run it locally (PowerShell)
```powershell
# repo root: C:\Users\Mark\OneDrive\Desktop\DE Dev and Design\site
cd "C:\Users\Mark\OneDrive\Desktop\DE Dev and Design\site"
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build -> dist/
```
Images live as base64 in `assets/*.b64` and are decoded by `scripts/assets.mjs` before dev and build.

## Deploy (Cloudflare Workers, PowerShell)
```powershell
# repo root: C:\Users\Mark\OneDrive\Desktop\DE Dev and Design\site
cd "C:\Users\Mark\OneDrive\Desktop\DE Dev and Design\site"
npm run deploy     # type-check, build, then wrangler deploy
```
Config lives in `wrangler.jsonc`. Secrets are listed in `.env.example` and set once per secret with
`npx wrangler secret put <NAME>`; they never go in this repo. Test the full site plus API locally with
`npm run dev:worker` (put local test values in `.dev.vars`, which is git-ignored).

## How a lead flows
```
Visitor saves design -> /api/lead (Worker) -+-> Nexus CRM (account + contact + note, deduped)
                                   +-> Apps Script web app -+-> "DE Dev & Design Leads" sheet
                                                            +-> alert email to the studio
                                                            +-> visitor email (design link + booking link)
```
The Apps Script source is in `integrations/apps-script/Code.template.gs` (the shared secret is set only in the
deployed copy).

## Edit without touching code
- `src/data/config.ts`: prices, care plan, booking link, contact email, backdrop style
- `src/data/designs.ts`: rolodex cards
- `src/data/themes.ts`: palettes, fonts, feels, industries and sub-industries
- `src/data/segments.ts`: drag-and-drop blocks and which industries they're must-haves for

## Docs
- `docs/specs/`: design spec and revision notes
- `docs/agents/AGENT-TEAM.md`: agent roster and hooks for running the studio

## License
Proprietary. All rights reserved. See [LICENSE](LICENSE).
