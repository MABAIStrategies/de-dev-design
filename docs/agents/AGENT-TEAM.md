# Delaware Dev & Design: Agent Team

The site was built with hand-off points for these agents. Each agent has one job, a trigger, the inputs
it reads, what it may change, and a hard guardrail. Human approval (Mark) is required for anything that
reaches a customer or prospect, spends money, or merges to `main`.

Standing rules every agent enforces: see `docs/specs/2026-12-03-site-design.md` ("Standing rules").
The Brand Guardian blocks any change that breaks them.

## Roster

| # | Agent | Job | Trigger | Reads | Writes / does | Guardrail |
|---|-------|-----|---------|-------|---------------|-----------|
| 1 | **Studio Director** (orchestrator) | Keeps the business on target; assigns work to the others; weekly report to Mark | Weekly (Mon AM) + on any agent escalation | Lead sheet, analytics events, Sentinel reports, pipeline | Weekly brief: leads, conversion by step, wins, blockers, next 3 moves | Never acts on customers directly; routes through the owning agent |
| 2 | **Site Sentinel** | Site never breaks, never slows | Daily + every PR | Live URL, `/api/lead` (Worker), Lighthouse, screenshots at fixed scroll stops (desktop + iPhone) | Uptime + perf + visual-regression report; opens fix PRs on a `fix/` branch | Never pushes to `main`; never "fixes" perf by removing effects (adaptive resolution only) |
| 3 | **Lead Concierge** | Turns every saved design into a booked walkthrough | `/api/lead` (Worker) → Nexus activity + Apps Script (Sheet + Gmail) | Lead payload (contact, design state, share link, tier, features) | Logs lead to the DE pipeline; drafts a personal follow-up referencing *their* design + tier; reminder cadence (day 1, 3, 7) | Drafts only; Mark approves every send. Separate pipeline from MAB |
| 4 | **Prospector** | Fills the funnel with businesses that need a site | Weekly batch | Maps/business listings for DE + Greater Philly; site checks (no site, no SSL, not mobile-friendly, old CMS/jQuery, stale copyright year) | Scored list; per-prospect link `/?for=<Business>&industry=<id>` (site greets them by name and pre-loads their industry); outreach drafts | Approval before any outreach; dedupe against the DE pipeline; CAN-SPAM compliant |
| 5 | **Portfolio Curator** | Keeps the rolodex fresh and educational | Monthly | `src/data/designs.ts`, `src/data/themes.ts`, rolodex engagement (`rolodex_use`) | Adds/rotates cards (data-only PRs), writes subtle teaching notes, checks invented names aren't real local businesses | Visuals first: notes stay one line; no fake client claims |
| 6 | **Build Agent** | Turns a won design into a client site fast | Deal marked won | The client's `DesignState` (share link) = the spec: fonts, palette, layout, motion | Scaffolds the client repo with identical tokens; first draft for Mark's review | Client repos are separate; no secrets in code |
| 7 | **Care Plan Agent** | Proves monthly value to clients; keeps retainers | Monthly per client | Client site uptime, speed, Google Business stats, edit requests | Client-facing monthly report draft + small edits as PRs | Mark approves client sends; edits via PR only |
| 8 | **Brand Guardian** (reviewer) | Holds the line on quality and the standing rules | Every PR from any agent | Diff + Sentinel screenshots | Approve / request changes with reasons | Blocks: dumbed-down motion, labels on rolodex cards, invented stats, export buttons |

## Hooks already in the code
- **Events** (`src/core/track.ts`): `page_view {arrival}`, `design_choice {group,value}`, `rolodex_use`,
  `nav_jump`, `calm_toggle`, `lead_saved {tier,delivered}`. Set `window.__deddTrack` or a `dataLayer`.
- **Lead payload** (`worker/lead.ts` → Nexus CRM + Apps Script, optional Zapier): `type` (design_saved | industry_request |
  big_site), contact, `hasWebsite`, current site URL, full design state incl. 4-page structure, share
  link, tier, features, care plan, note, page + referrer. Nexus gets account → contact → activity
  (type `note`, source `dedd-site`), deduped by email, then domain, then name.
- **Redesign/AI events**: `redesign {scope,n}`, `voice_submit {source}`, `segment_add/drop`,
  `segment_limit_hit`, `structure_lock`, `industry_request_open`, `logo_upload`.
- **Unlisted industries**: every `industry_request` lead is a backlog item for the Portfolio Curator
  (add the industry + sub-industries + block lists to `themes.ts`).
- **Prospect links**: `?for=Name&sub=<sub-industry id>&industry=hvac|landscaping|restaurant|construction|law|salon|auto|retail|realestate|fitness`.
- **Share links**: `#d=<base64 design>` restore the exact design.
- **Data-only edits**: `src/data/config.ts` (pricing, booking, email), `src/data/designs.ts` (rolodex),
  `src/data/themes.ts` (options). No layout code needed.

## Suggested first build order
1. Lead Concierge (revenue now) → 2. Site Sentinel (protects the asset) → 3. Prospector (fills funnel)
→ 4. Studio Director (ties it together) → 5–8 as clients land.

## What reuses MAB AI Strategies
Zapier lead flows, the prospecting/worklist pattern, agent orchestration patterns and enrichment tools.
DE leads live in their own pipeline, not MAB's.
