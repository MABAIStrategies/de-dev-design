# Delaware Dev & Design: Studio Site Design

Status: built (v1 draft), Dec 3 2026. Owner: Mark Bockrath.

## Intent
A web design studio site that *is* the portfolio. Visitors don't read about design: they step inside a
screen and design their own site, live, then save it. The saved design is the lead.

**Who it's for:** active businesses in Delaware and Greater Philadelphia with dated sites or no site.
**Why:** put the studio on the map, qualify buyers, generate leads, and stay low-maintenance.

## Standing rules (non-negotiable)
1. **Design-intensive, always.** 3D, shaders, gradients, motion and scroll choreography are the product.
   Mobile-first never means toning it down. Phones get the full experience; struggling devices drop
   render resolution, never effects.
2. **Full motion by default.** "Calm motion" is an opt-in switch on the site only. The OS reduce-motion
   setting is not auto-applied.
3. **Rolodex = visuals.** No "concept/client" labels. Any text is a subtle teaching note.
4. **No invented proof.** No fake reviews, stats or client claims. Pricing stays null until Mark sets it.
5. **No code-download button** on the public site.

## The story (scroll order)
| # | Section | What happens |
|---|---------|--------------|
| 1 | Hero `#top` | A gold-rimmed 3D monitor floats over a living ink-and-gold shader. On its glass, a real web page designs itself: wireframes draw, a designer cursor places each component, the welcome snaps in. Scroll pushes the camera through the glass; the screen re-assembles tile-by-tile into "Now, design yours." |
| 2–4 | Configurator `#design` | Six side-scrolling steps; each gets vertical reading room before the track slides on. 01 Who (name, industry, sub-industry, "don't see your industry?" lead form) · 02 Structure (drag-and-drop blocks from must-have / nice-to-have libraries onto 4 pages, resize S/M/L, reorder, lock it in; 4 blocks per page, a 5th opens a contact form that unlocks more) · 03 Feel (8) · 04 Voice (personality box + identity.md + font upload → 3 fonts with reasons + 3 ideal customers; or 10 pairings) · 05 Colors (15 + your own, logo upload or generated logo) · 06 Shape (5, or 3 once structured), Motion (3), Depth (2D/3D static/dynamic; motion sets the default). Redesign at segment / section / page / website level appears after the first drop; repeat presses past 3 quietly take longer. |
| — | Rolodex `#work` | A 3D drum of 12 finished designs that turns on scroll or drag. "Start from this style" loads one into the configurator. |
| 5 | Save `#save` | Their design framed in a mini monitor, a scope estimator (tier + includes; prices when set), and the contact grabber. Saving returns a private share link that restores the exact design. |

## Approaches considered
- **A. Fully custom code (chosen).** Three.js + GSAP + Lenis, static build on Vercel, one serverless
  function. Only option that delivers the live design-within-a-design and stays maintenance-light.
- B. Webflow/Framer + embedded 3D: fights the live restyle + monitor push; subscription; harder for agents.
- C. Pre-rendered scroll video: can't react to visitor choices; heavy on phones.

## Architecture
- `src/core/stage.ts`: one WebGL canvas (shader backdrop + monitor). The monitor's screen is a real DOM
  page (CSS3DRenderer) glued to the glass. Adaptive pixel ratio keeps frame rate.
- `src/core/preview.ts`: renders any `DesignState` as a mini site; per-tile CSS variables enable the sweep.
- `src/core/store.ts`: single design state; share links (`#d=`) and prospect links (`?for=&industry=`).
- `src/data/*`: everything editable without touching code: themes, rolodex, pricing, booking URL.
- `api/lead.ts`: validates and forwards leads to `ZAPIER_LEAD_WEBHOOK_URL`. No database.
- `src/core/track.ts`: event hook (`page_view`, `design_choice`, `rolodex_use`, `lead_saved`, …).

## Revision 2 (Dec 3): Mark's notes
- Hero outro holds longer ("Now design yours"), wheel sensitivity lowered.
- Backdrop: new default "studio" (perspective grid floor, dust, slow key light). Liquid kept as `site.backdrop = 'liquid'`.
- Palette changes no longer scramble the backdrop (phase accumulates; colors ease over ~1.5s).
- Industry pills fixed: off-screen panels can no longer intercept clicks.
- Content sourcing: see "Where the words come from" below.

## Where the words come from
1. Today: starter copy per industry and sub-industry in `src/data/themes.ts` (headlines, services, CTAs).
   Reviews, prices, team names and photos are clearly-marked placeholders, never invented proof.
2. Prospect links: the Prospector agent scrapes the prospect's current site / Google Business Profile and
   passes name, industry and sub-industry in the link (later: tagline, services, phone).
3. Visitor input: the Voice step's AI reads their personality profile / identity.md.
4. Client builds: intake form + their Google reviews + AI drafts, approved by Mark before launch.

## Calls I made (Mark can override)
- Vanilla TypeScript + Vite instead of React: frame-critical animation with fewer moving parts for agents.
- Five configurator steps; Feel sets font/palette/layout/motion together, later steps override.
- Estimator shows tiers (Launch / Growth / Signature) and holds dollar figures until `pricing` is set.
- Export = private share link + email via Zapier (no file download, per the no-export rule).
- Rolodex business names are invented for the concepts. The Portfolio Curator checks them against real
  Delaware/PA businesses before launch.

## Open items for Mark
- `src/data/config.ts`: pricing ranges, care-plan monthly, booking URL, contact email.
- Domain + Vercel project; `ZAPIER_LEAD_WEBHOOK_URL` env var; the Zap (sheet + emails).
