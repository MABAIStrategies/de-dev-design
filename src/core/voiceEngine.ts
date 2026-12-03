import { copyFor, dimensions, fontLib, fonts, industries, layouts, paletteOf, type DesignState, type FontKey, type IndustryId } from '../data/themes';

// "Pick a voice" intelligence. The site asks /api/voice (Claude) first; if that's unavailable it falls
// back to this local engine so the experience never dead-ends.

export interface FontRec { key: FontKey; reason: string }
export interface Icp { name: string; why: string; reflected: string }
export interface VoiceResult { fonts: FontRec[]; icps: Icp[]; source: 'ai' | 'local' }

const LEX: Record<string, string[]> = {
  trust: ['trust', 'reliable', 'honest', 'dependable', 'safe', 'licensed', 'insured', 'integrity', 'transparent'],
  luxury: ['luxury', 'premium', 'high-end', 'upscale', 'elegant', 'exclusive', 'refined', 'sophisticated', 'boutique'],
  bold: ['bold', 'strong', 'tough', 'loud', 'big', 'power', 'fearless', 'aggressive', 'confident', 'rugged'],
  warm: ['warm', 'welcoming', 'cozy', 'community', 'neighbor', 'home', 'caring', 'kind', 'personal'],
  friendly: ['friendly', 'approachable', 'family', 'easy', 'fun', 'helpful', 'down-to-earth'],
  modern: ['modern', 'innovative', 'smart', 'clean', 'minimal', 'new', 'tech', 'digital', 'sleek', 'efficient'],
  playful: ['playful', 'quirky', 'creative', 'colorful', 'young', 'whimsical', 'retro', 'artsy'],
  heritage: ['heritage', 'tradition', 'since', 'generations', 'legacy', 'classic', 'old-school', 'founded', 'family-owned'],
  expert: ['expert', 'precise', 'professional', 'specialist', 'certified', 'engineer', 'technical', 'experienced', 'award'],
  calm: ['calm', 'relax', 'peace', 'gentle', 'wellness', 'quiet', 'serene', 'balance'],
  energetic: ['energy', 'energetic', 'active', 'sport', 'fit', 'intense', 'hustle', 'fast', 'dynamic'],
};
const FEEL_TAGS: Record<string, string[]> = {
  trust: ['trust', 'classic'], bold: ['bold', 'industrial'], warm: ['warm', 'friendly'], premium: ['luxury', 'elegant'],
  fresh: ['modern', 'fresh'], friendly: ['friendly', 'approachable'], expert: ['expert', 'precise'], heritage: ['heritage', 'established'],
};
const IND_TAGS: Record<IndustryId, string[]> = {
  hvac: ['trust', 'trades'], landscaping: ['friendly', 'warm'], restaurant: ['food', 'warm'], construction: ['industrial', 'construction'],
  law: ['legal', 'expert'], salon: ['beauty', 'luxury'], auto: ['bold', 'sporty'], retail: ['boutique', 'creative'],
  realestate: ['trust', 'elegant'], fitness: ['energetic', 'sporty'],
};

export function localVoice(profile: string, identity: string, s: DesignState, uploaded?: string): VoiceResult {
  const text = `${profile} ${identity}`.toLowerCase();
  const hits: Record<string, string[]> = {};
  for (const [tag, words] of Object.entries(LEX)) {
    const found = words.filter((w) => text.includes(w));
    if (found.length) hits[tag] = found;
  }
  const want = new Map<string, number>();
  Object.entries(hits).forEach(([t, w]) => want.set(t, (want.get(t) ?? 0) + 2 * w.length));
  (FEEL_TAGS[s.feel] ?? []).forEach((t) => want.set(t, (want.get(t) ?? 0) + 1.5));
  IND_TAGS[s.industry].forEach((t) => want.set(t, (want.get(t) ?? 0) + 1));

  const scored = (Object.keys(fontLib) as (keyof typeof fontLib)[]).map((k) => {
    const f = fontLib[k];
    const score = f.tags.reduce((a, t) => a + (want.get(t) ?? 0), 0) + Math.random() * 0.3;
    const matched = f.tags.find((t) => hits[t]);
    return { k, f, score, matched };
  }).sort((a, b) => b.score - a.score);

  const displays = scored.filter((x) => x.f.role !== 'body');
  const bodies = scored.filter((x) => x.f.role !== 'display');
  const chosen = [displays[0], displays.find((x) => x.k !== displays[0].k), bodies.find((x) => x.k !== displays[0].k)].filter(Boolean) as typeof scored;
  const recs: FontRec[] = chosen.slice(0, 3).map(({ k, f, matched }) => ({
    key: k,
    reason: matched
      ? `You said “${hits[matched][0]}.” ${f.note}`
      : `${f.note} It fits a ${s.feel === 'trust' ? 'trustworthy' : s.feel} ${industries[s.industry].name.toLowerCase()} brand.`,
  }));
  if (uploaded) recs.unshift({ key: 'upload', reason: `Your own typeface, ${uploaded}. Using it everywhere is the fastest way to look like you on day one.` });
  return { fonts: recs.slice(0, 3), icps: localIcps(s), source: 'local' };
}

const ICPS: Record<IndustryId, [string, string][]> = {
  hvac: [['Busy homeowners, 35–60', 'They search when something breaks and choose whoever looks most dependable on a phone.'], ['Property managers', 'They need one vendor who answers fast and documents every visit.'], ['New-construction builders', 'They want a licensed sub who shows up on schedule.']],
  landscaping: [['Established homeowners', 'They care about curb appeal and pay for consistency, not the cheapest bid.'], ['HOAs and communities', 'They buy reliability across dozens of properties.'], ['Commercial property owners', 'First impressions of their building start at the lawn.']],
  restaurant: [['Local regulars', 'They decide where to eat in seconds, from photos and the menu.'], ['Event planners and offices', 'They need catering that looks as good as it tastes.'], ['Date-night couples', 'They pick the place that feels like an occasion.']],
  construction: [['Homeowners planning a remodel', 'They are nervous about cost and timelines and want proof you finish.'], ['Commercial developers', 'They hire on track record, safety and bonding.'], ['Architects and designers', 'They refer builders whose work makes them look good.']],
  law: [['Owners of growing businesses', 'They need a firm that explains Delaware law plainly and moves quickly.'], ['Families planning ahead', 'They choose counsel that feels calm, private and patient.'], ['Referral partners (CPAs, advisors)', 'They send clients to firms that look established.']],
  salon: [['Self-care regulars, 25–55', 'They book from their phone in under a minute and judge by the photos.'], ['Brides and event groups', 'They want a team that looks polished and organized.'], ['Gift-card buyers', 'They choose the place that feels like a treat.']],
  auto: [['Commuters who need their car back', 'They pick the shop that looks honest and can book today.'], ['Enthusiasts', 'They want specialists who obviously love cars.'], ['Small fleets', 'They need fast turnaround and clear invoices.']],
  retail: [['Local gift shoppers', 'They browse online first and visit when something catches their eye.'], ['Tourists and day-trippers', 'They want a shop worth the stop.'], ['Loyal locals', 'They come back when new arrivals look fresh.']],
  realestate: [['First-time buyers', 'They need a guide who feels patient and knows the neighborhoods.'], ['Move-up sellers', 'They choose the agent whose marketing looks premium.'], ['Investors', 'They want data, speed and an agent who sounds sharp.']],
  fitness: [['Busy professionals, 28–45', 'They want results that fit a calendar, not a lifestyle overhaul.'], ['Beginners', 'They need to feel welcome before they walk in.'], ['Former athletes', 'They want coaching that pushes them.']],
};

export function localIcps(s: DesignState): Icp[] {
  const p = paletteOf(s);
  const disp = s.displayFont && s.displayFont !== 'upload' ? fontLib[s.displayFont].name : fontLib[fonts[s.font].display].name;
  const c = copyFor(s);
  const via = [
    `${p.name.toLowerCase()} colors and ${disp} headlines that read as ${s.feel === 'bold' ? 'strong' : 'credible'} at a glance, with “${c.cta}” one tap away.`,
    `a ${layouts[s.layout].name.toLowerCase()} layout that puts proof first, and ${dimensions[s.dimension].name.toLowerCase()} visuals that make the business feel established.`,
    `${disp} type, generous spacing and a reviews section that does the selling before anyone calls.`,
  ];
  return ICPS[s.industry].map(([name, why], i) => ({ name, why, reflected: `This is reflected in your website via ${via[i]}` }));
}
