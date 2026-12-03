# Delaware Dev & Design: Studio Site

A design-within-a-design studio site: a 3D monitor shows a live page; scroll through the glass and design
your own site in real time; save it as a lead.

## Run it (PowerShell)
```powershell
# repo root: C:\Users\Mark\OneDrive\Desktop\DE Dev and Design\site
cd "C:\Users\Mark\OneDrive\Desktop\DE Dev and Design\site"
npm install
npm run dev        # http://localhost:5173
npm run build      # production build -> dist/
```

## Deploy (Vercel)
1. Push this folder to a new GitHub repo (branch first, never straight to `main`).
2. Import it in Vercel. The build settings come from `vercel.json`.
3. Add the env vars listed in `.env.example` (Nexus intake, Apps Script URL + shared secret, Anthropic key; Zapier optional).
4. In the Zap: filter on `type` (design_saved / industry_request / big_site), email Mark, email the visitor
   their design link, and include the meeting scheduler link. Leads go to Nexus CRM (`dedd_ingest_lead`) and the Apps Script
   web app in `integrations/apps-script/` (Sheet log + Gmail notices). Zapier is an optional third hop.

## Edit without touching code
- `src/data/config.ts`: prices, care plan, booking link (the meeting scheduler), contact email, backdrop style
- `src/data/designs.ts`: rolodex cards
- `src/data/themes.ts`: palettes, fonts, feels, industries and sub-industries (all the starter copy)
- `src/data/segments.ts`: the drag-and-drop blocks and which industries they're must-haves for

Docs: `docs/specs/` (design), `docs/agents/AGENT-TEAM.md` (agent roster + hooks).
