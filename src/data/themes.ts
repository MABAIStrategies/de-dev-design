// The design vocabulary visitors build with. Adding an option = adding an entry here.
import type { PageId, Seg, SegType } from './segments';

export type PaletteId =
  | 'harbor' | 'forest' | 'terracotta' | 'inkgold' | 'cobalt' | 'hazard' | 'plum' | 'redline'
  | 'sage' | 'lagoon' | 'midnight' | 'sand' | 'citrus' | 'ember' | 'arctic' | 'custom';
export type FontId = 'classic' | 'industrial' | 'warm' | 'modern' | 'editorial' | 'friendly' | 'trades' | 'luxe' | 'heritage' | 'creative';
export type FeelId = 'trust' | 'bold' | 'warm' | 'premium' | 'fresh' | 'friendly' | 'expert' | 'heritage';
export type MotionId = 'calm' | 'smooth' | 'kinetic';
export type LayoutId = 'classic' | 'split' | 'editorial' | 'bento' | 'immersive';
export type DimensionId = '2ds' | '2dd' | '3ds' | '3dd';
export type IndustryId =
  | 'hvac' | 'landscaping' | 'restaurant' | 'construction' | 'law'
  | 'salon' | 'auto' | 'retail' | 'realestate' | 'fitness';
export type FontKey = keyof typeof fontLib | 'upload';

export interface Palette { name: string; bg: string; surface: string; text: string; muted: string; accent: string; accent2: string; note: string }
export interface CustomPalette { bg: string; text: string; accent: string; accent2: string }

// ---------- type ----------
export interface FontFace { name: string; family: string; role: 'display' | 'body' | 'both'; weight: number; tracking: string; caps: boolean; tags: string[]; note: string }
export const fontLib = {
  playfair:     { name: 'Playfair Display', family: "'Playfair Display', Georgia, serif", role: 'display', weight: 700, tracking: '-0.02em', caps: false, tags: ['classic', 'trust', 'editorial', 'luxury', 'established'], note: 'High-contrast serif that signals a business with history and credentials.' },
  cormorant:    { name: 'Cormorant Garamond', family: "'Cormorant Garamond', Georgia, serif", role: 'display', weight: 600, tracking: '-0.01em', caps: false, tags: ['luxury', 'calm', 'elegant', 'premium', 'beauty'], note: 'Airy, elegant serif. It whispers "premium" without saying price.' },
  dmserif:      { name: 'DM Serif Display', family: "'DM Serif Display', Georgia, serif", role: 'display', weight: 400, tracking: '-0.01em', caps: false, tags: ['editorial', 'confident', 'modern', 'boutique'], note: 'Magazine-cover serif for brands with a point of view.' },
  fraunces:     { name: 'Fraunces', family: "'Fraunces', Georgia, serif", role: 'display', weight: 600, tracking: '-0.02em', caps: false, tags: ['warm', 'friendly', 'handmade', 'food', 'community', 'playful'], note: 'Soft, rounded serif with a wink. Feels handmade and neighborly.' },
  librebask:    { name: 'Libre Baskerville', family: "'Libre Baskerville', Georgia, serif", role: 'both', weight: 700, tracking: '-0.01em', caps: false, tags: ['heritage', 'trust', 'expert', 'legal', 'established', 'classic'], note: 'Book-face serif. Reads like a signed letter from someone who knows the law.' },
  lora:         { name: 'Lora', family: "'Lora', Georgia, serif", role: 'both', weight: 600, tracking: '-0.01em', caps: false, tags: ['warm', 'calm', 'heritage', 'caring', 'story'], note: 'Gentle, readable serif for businesses that lead with a story.' },
  archivoBlack: { name: 'Archivo Black', family: "'Archivo Black', 'Arial Black', sans-serif", role: 'display', weight: 400, tracking: '-0.01em', caps: true, tags: ['bold', 'industrial', 'strong', 'construction', 'loud'], note: 'Heavy and square. Built to look strong and capable from across a lot.' },
  bebas:        { name: 'Bebas Neue', family: "'Bebas Neue', Impact, sans-serif", role: 'display', weight: 400, tracking: '0.01em', caps: true, tags: ['bold', 'trades', 'energetic', 'sporty', 'signage'], note: 'Tall and condensed, like lettering on a truck door.' },
  spaceGrotesk: { name: 'Space Grotesk', family: "'Space Grotesk', system-ui, sans-serif", role: 'display', weight: 600, tracking: '-0.03em', caps: false, tags: ['modern', 'tech', 'fresh', 'expert', 'precise'], note: 'Geometric and sharp. Says you run a tight, current operation.' },
  syne:         { name: 'Syne', family: "'Syne', system-ui, sans-serif", role: 'display', weight: 700, tracking: '-0.02em', caps: false, tags: ['creative', 'artsy', 'bold', 'playful', 'boutique', 'unexpected'], note: 'Wide, artful and a little strange. For brands that refuse to blend in.' },
  sora:         { name: 'Sora', family: "'Sora', system-ui, sans-serif", role: 'both', weight: 600, tracking: '-0.02em', caps: false, tags: ['modern', 'friendly', 'tech', 'fresh', 'clean'], note: 'Clean and confident. Modern without feeling cold.' },
  outfit:       { name: 'Outfit', family: "'Outfit', system-ui, sans-serif", role: 'both', weight: 700, tracking: '-0.02em', caps: false, tags: ['friendly', 'approachable', 'fresh', 'family', 'modern'], note: 'Round and open. People feel they can just call you.' },
  righteous:    { name: 'Righteous', family: "'Righteous', system-ui, sans-serif", role: 'display', weight: 400, tracking: '0em', caps: false, tags: ['playful', 'retro', 'fun', 'energetic', 'food'], note: 'Retro and upbeat. Great for places people go to have fun.' },
  inter:        { name: 'Inter', family: "'Inter', system-ui, sans-serif", role: 'body', weight: 500, tracking: '-0.01em', caps: false, tags: ['neutral', 'trust', 'modern', 'readable'], note: 'The most readable screen font there is. Gets out of the way.' },
  manrope:      { name: 'Manrope', family: "'Manrope', system-ui, sans-serif", role: 'body', weight: 600, tracking: '-0.01em', caps: false, tags: ['friendly', 'warm', 'modern'], note: 'Warm geometric sans that keeps long text easy.' },
  dmsans:       { name: 'DM Sans', family: "'DM Sans', system-ui, sans-serif", role: 'body', weight: 500, tracking: '-0.01em', caps: false, tags: ['editorial', 'modern', 'clean'], note: 'Crisp companion to editorial headlines.' },
  archivo:      { name: 'Archivo', family: "'Archivo', system-ui, sans-serif", role: 'body', weight: 600, tracking: '0em', caps: false, tags: ['industrial', 'bold', 'trades'], note: 'Sturdy body text with a workshop feel.' },
  barlow:       { name: 'Barlow', family: "'Barlow', system-ui, sans-serif", role: 'body', weight: 600, tracking: '0em', caps: false, tags: ['trades', 'industrial', 'practical'], note: 'Highway-sign DNA. Practical and quick to read.' },
  jost:         { name: 'Jost', family: "'Jost', system-ui, sans-serif", role: 'body', weight: 500, tracking: '0em', caps: false, tags: ['luxury', 'calm', 'geometric', 'beauty'], note: 'Geometric and light. Pairs with elegant serifs.' },
  worksans:     { name: 'Work Sans', family: "'Work Sans', system-ui, sans-serif", role: 'body', weight: 500, tracking: '0em', caps: false, tags: ['trust', 'friendly', 'heritage', 'readable'], note: 'Honest, sturdy sans. Feels plain-spoken in the best way.' },
} satisfies Record<string, FontFace>;

export interface FontPair { name: string; display: keyof typeof fontLib; body: keyof typeof fontLib; note: string }
export const fonts: Record<FontId, FontPair> = {
  classic:    { name: 'Classic',    display: 'playfair',     body: 'inter',    note: 'High-contrast serif: established, credentialed, here for decades.' },
  industrial: { name: 'Industrial', display: 'archivoBlack', body: 'archivo',  note: 'Heavy and square. Use it to look strong and capable.' },
  warm:       { name: 'Warm',       display: 'fraunces',     body: 'manrope',  note: 'Soft, rounded serif. It feels handmade and friendly.' },
  modern:     { name: 'Modern',     display: 'spaceGrotesk', body: 'inter',    note: 'Geometric and sharp. Says you run a tight, current operation.' },
  editorial:  { name: 'Editorial',  display: 'dmserif',      body: 'dmsans',   note: 'Magazine-cover serif for brands with a point of view.' },
  friendly:   { name: 'Friendly',   display: 'outfit',       body: 'outfit',   note: 'Round and open. People feel they can just call you.' },
  trades:     { name: 'Trades',     display: 'bebas',        body: 'barlow',   note: 'Tall and condensed, like a truck door. Built for trades.' },
  luxe:       { name: 'Luxe',       display: 'cormorant',    body: 'jost',     note: 'Elegant and airy. Conveys premium without a price tag.' },
  heritage:   { name: 'Heritage',   display: 'librebask',    body: 'worksans', note: 'Book-face serif and honest sans: the look of a family name on the door.' },
  creative:   { name: 'Creative',   display: 'syne',         body: 'sora',     note: 'Wide and artful. For businesses that want to look like nobody else.' },
};

// ---------- color ----------
export const palettes: Record<Exclude<PaletteId, 'custom'>, Palette> = {
  harbor:     { name: 'Harbor',     bg: '#0E1B2C', surface: '#16283F', text: '#F4F1EA', muted: '#9DB0C7', accent: '#FF7A2F', accent2: '#3FA9F5', note: 'Navy reads dependable; orange reads "we show up fast."' },
  forest:     { name: 'Forest',     bg: '#F3F1E7', surface: '#FFFFFF', text: '#1D2B1F', muted: '#5D6B5E', accent: '#2F7A3E', accent2: '#B6D94C', note: 'Earthy greens signal growth and care for the outdoors.' },
  terracotta: { name: 'Terracotta', bg: '#F7EFE6', surface: '#FFF9F2', text: '#3A2218', muted: '#8A6A58', accent: '#C2552D', accent2: '#E6A15A', note: 'Baked-clay warmth makes people feel welcomed and fed.' },
  inkgold:    { name: 'Ink & Gold', bg: '#0B0B0E', surface: '#16161B', text: '#F3EBDD', muted: '#A39C8E', accent: '#D4AF37', accent2: '#F3EBDD', note: 'Black and gold is quiet confidence. Nobody shouts in it.' },
  cobalt:     { name: 'Cobalt',     bg: '#F7F8FB', surface: '#FFFFFF', text: '#0F1A33', muted: '#5A6782', accent: '#2448E8', accent2: '#00B3A6', note: 'Crisp white and cobalt feel organized and on-time.' },
  hazard:     { name: 'Hazard',     bg: '#151515', surface: '#222222', text: '#F2F2F2', muted: '#A3A3A3', accent: '#FFC400', accent2: '#FF6B00', note: 'Job-site yellow on charcoal says tough, licensed, no-nonsense.' },
  plum:       { name: 'Plum',       bg: '#FBF3F2', surface: '#FFFFFF', text: '#3B1F33', muted: '#8C6B80', accent: '#8E3B74', accent2: '#E7A5B4', note: 'Blush and plum feel personal, polished and a little indulgent.' },
  redline:    { name: 'Redline',    bg: '#101114', surface: '#1B1D22', text: '#F5F5F5', muted: '#9AA0A8', accent: '#E3242B', accent2: '#C9CED6', note: 'Red on steel borrows the language of speed and machines.' },
  sage:       { name: 'Sage',       bg: '#EEF1EA', surface: '#FAFBF7', text: '#233027', muted: '#68766B', accent: '#5E7F64', accent2: '#D9A441', note: 'Muted sage is calm and natural: a deep breath on a screen.' },
  lagoon:     { name: 'Lagoon',     bg: '#06232A', surface: '#0C343D', text: '#E8F6F4', muted: '#8FB7B2', accent: '#2FD3B5', accent2: '#FFD166', note: 'Deep teal with a bright pop feels modern and energetic.' },
  midnight:   { name: 'Midnight',   bg: '#12112A', surface: '#1C1B3A', text: '#F1EEFF', muted: '#A6A2C9', accent: '#FF6F61', accent2: '#7C6CF2', note: 'Indigo night with a coral spark reads creative and after-hours.' },
  sand:       { name: 'Sand',       bg: '#EDE6DA', surface: '#F7F2EA', text: '#2A2724', muted: '#7A7268', accent: '#6B7B3A', accent2: '#C58B4E', note: 'Sand and olive feel grounded, natural and quietly upscale.' },
  citrus:     { name: 'Citrus',     bg: '#FBFCF5', surface: '#FFFFFF', text: '#17261C', muted: '#5E6E62', accent: '#FF8A00', accent2: '#16A34A', note: 'Bright white with citrus pops feels clean, healthy and upbeat.' },
  ember:      { name: 'Ember',      bg: '#120B09', surface: '#1E1411', text: '#FBEFE6', muted: '#B69C8E', accent: '#FF5A1F', accent2: '#FFB547', note: 'Charcoal and ember orange feel like fire: craft, heat, appetite.' },
  arctic:     { name: 'Arctic',     bg: '#EEF5FB', surface: '#FFFFFF', text: '#0B2540', muted: '#56708A', accent: '#0E7AD8', accent2: '#5BD1E8', note: 'Ice blue on white reads clean and precise. Made for HVAC and pools.' },
};

function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `#${((1 << 24) + (ch(16) << 16) + (ch(8) << 8) + ch(0)).toString(16).slice(1)}`;
}
export function paletteOf(s: Pick<DesignState, 'palette' | 'custom'>): Palette {
  if (s.palette === 'custom' && s.custom) {
    const c = s.custom;
    return { name: 'Your colors', bg: c.bg, text: c.text, accent: c.accent, accent2: c.accent2, surface: mix(c.bg, c.text, 0.06), muted: mix(c.text, c.bg, 0.42), note: 'Your own palette. We will check it for contrast before launch.' };
  }
  return palettes[(s.palette === 'custom' ? 'harbor' : s.palette)];
}

// ---------- feel (first impressions) ----------
export interface Feel { name: string; font: FontId; palette: Exclude<PaletteId, 'custom'>; layout: LayoutId; motion: MotionId; dimension: DimensionId; radius: number; note: string }
export const feels: Record<FeelId, Feel> = {
  trust:    { name: 'Trustworthy', font: 'classic',    palette: 'harbor',     layout: 'split',     motion: 'smooth',  dimension: '2dd', radius: 10, note: 'For businesses people let into their home or their finances.' },
  bold:     { name: 'Bold',        font: 'industrial', palette: 'hazard',     layout: 'editorial', motion: 'kinetic', dimension: '3dd', radius: 2,  note: 'For crews that want to look like the biggest outfit in town.' },
  warm:     { name: 'Warm',        font: 'warm',       palette: 'terracotta', layout: 'classic',   motion: 'smooth',  dimension: '2dd', radius: 22, note: 'For places people visit, eat at, and come back to.' },
  premium:  { name: 'Premium',     font: 'luxe',       palette: 'inkgold',    layout: 'immersive', motion: 'calm',    dimension: '3ds', radius: 0,  note: 'For when the price is high and the experience has to match.' },
  fresh:    { name: 'Fresh',       font: 'modern',     palette: 'lagoon',     layout: 'bento',     motion: 'kinetic', dimension: '3dd', radius: 16, note: 'For new or modernizing businesses that want to look ahead.' },
  friendly: { name: 'Friendly',    font: 'friendly',   palette: 'citrus',     layout: 'split',     motion: 'smooth',  dimension: '2dd', radius: 20, note: 'For family-run shops where the owner still answers the phone.' },
  expert:   { name: 'Expert',      font: 'modern',     palette: 'arctic',     layout: 'split',     motion: 'calm',    dimension: '2ds', radius: 6,  note: 'For specialists whose customers are buying certainty.' },
  heritage: { name: 'Heritage',    font: 'heritage',   palette: 'sand',       layout: 'classic',   motion: 'calm',    dimension: '2ds', radius: 4,  note: 'For a family name on the door and decades of word of mouth.' },
};

export const motions: Record<MotionId, { name: string; speed: number; dimension: DimensionId; note: string }> = {
  calm:    { name: 'Calm',    speed: 0.4, dimension: '2ds', note: 'Slow fades. Lets the content breathe; great for premium.' },
  smooth:  { name: 'Smooth',  speed: 1,   dimension: '2dd', note: 'Gentle movement that guides the eye without showing off.' },
  kinetic: { name: 'Kinetic', speed: 1.8, dimension: '3dd', note: 'Energetic motion. Makes a small business feel big and busy.' },
};
export const dimensions: Record<DimensionId, { name: string; note: string }> = {
  '2ds': { name: '2D Static',  note: 'Flat and still. Fastest to load and easiest to read.' },
  '2dd': { name: '2D Dynamic', note: 'Flat shapes that drift and breathe as people scroll.' },
  '3ds': { name: '3D Static',  note: 'Sculpted depth that holds still: premium, gallery-like.' },
  '3dd': { name: '3D Dynamic', note: 'Objects that turn and float. The "how did they do that" option.' },
};
export const layouts: Record<LayoutId, { name: string; note: string; hero: number; services: number; free?: boolean }> = {
  classic:   { name: 'Centered',  hero: 0, services: 0, note: 'Centered and symmetrical. Familiar, steady, easy to trust.' },
  split:     { name: 'Split',     hero: 1, services: 1, note: 'Words on one side, picture on the other. The workhorse of service sites.' },
  editorial: { name: 'Editorial', hero: 2, services: 2, note: 'Huge type, bold asymmetry. Feels like a magazine cover.' },
  bento:     { name: 'Bento',     hero: 3, services: 2, free: true, note: 'A grid of tiles, each with one job. Feels app-like and organized.' },
  immersive: { name: 'Immersive', hero: 4, services: 0, free: true, note: 'Full-bleed visuals with words floating on top. Pure atmosphere.' },
};

// ---------- industries ----------
export interface Sub { name: string; headline: string; sub: string; services: [string, string, string]; cta?: string }
export interface Industry {
  name: string; tag: string; headline: string; sub: string; cta: string;
  services: [string, string, string]; proof: string; glyph: string;
  subs: Record<string, Sub>;
  must: SegType[]; nice: SegType[];
}

export const industries: Record<IndustryId, Industry> = {
  hvac: { name: 'HVAC & Plumbing', tag: 'Heating · Cooling · Plumbing', headline: 'Comfort, fixed fast.', sub: 'Same-day service across the county. Upfront pricing, licensed techs, no surprises.', cta: 'Book a service call', services: ['AC repair', 'Furnace tune-ups', 'Emergency plumbing'], proof: 'Licensed · Insured · 24/7', glyph: 'M12 3v18M5 7l14 10M19 7L5 17M3 12h18',
    must: ['hero', 'services', 'emergency', 'reviews', 'contact', 'areas'], nice: ['process', 'pricing', 'faq', 'team', 'booking', 'badges', 'beforeafter'],
    subs: {
      residential: { name: 'Residential HVAC', headline: 'Your home, the right temperature.', sub: 'Repairs, replacements and maintenance plans for homes across the county.', services: ['AC repair', 'Furnace install', 'Maintenance plans'] },
      commercial:  { name: 'Commercial HVAC', headline: 'Keep the building running.', sub: 'Rooftop units, preventive maintenance and fast response for property managers.', services: ['Rooftop units', 'Service contracts', 'Controls & BAS'], cta: 'Request a site visit' },
      plumbing:    { name: 'Plumbing', headline: 'Leaks stop here.', sub: 'Drains, water heaters and repiping from plumbers who clean up after themselves.', services: ['Drain cleaning', 'Water heaters', 'Repiping'] },
      electrical:  { name: 'Electrical', headline: 'Power done safely.', sub: 'Panels, EV chargers and rewiring by licensed electricians.', services: ['Panel upgrades', 'EV chargers', 'Rewiring'] },
    } },
  landscaping: { name: 'Landscaping', tag: 'Lawns · Hardscape · Seasonal', headline: 'Curb appeal, all year.', sub: 'Design, install and weekly care for yards that stop traffic.', cta: 'Get a free estimate', services: ['Lawn care', 'Patios & walls', 'Seasonal cleanups'], proof: 'Free on-site estimates', glyph: 'M12 21V9M12 9c0-4 3-6 7-6 0 4-3 6-7 6zm0 4c0-3-2-5-6-5 0 3 2 5 6 5z',
    must: ['hero', 'services', 'gallery', 'beforeafter', 'contact'], nice: ['process', 'areas', 'reviews', 'team', 'faq', 'pricing'],
    subs: {
      lawn:      { name: 'Lawn care', headline: 'The best lawn on the block.', sub: 'Mowing, feeding and aeration on a schedule you never think about.', services: ['Weekly mowing', 'Fertilization', 'Aeration'] },
      hardscape: { name: 'Hardscaping', headline: 'Built to outlast the seasons.', sub: 'Patios, walls and walkways designed and laid by our own crew.', services: ['Patios', 'Retaining walls', 'Fire pits'] },
      design:    { name: 'Landscape design', headline: 'Outdoor rooms, designed.', sub: 'Planting plans and full installs that turn a yard into a destination.', services: ['Design plans', 'Planting', 'Lighting'] },
      snow:      { name: 'Snow & ice', headline: 'Cleared before you wake up.', sub: 'Residential and commercial plowing and salting all winter.', services: ['Plowing', 'Salting', 'Seasonal contracts'] },
    } },
  restaurant: { name: 'Restaurant & Café', tag: 'Kitchen · Bar · Catering', headline: 'Pull up a chair.', sub: 'Seasonal plates, local pours and a table waiting for you tonight.', cta: 'Reserve a table', services: ['Dine-in', 'Catering', 'Private events'], proof: 'Open daily · Order online', glyph: 'M7 3v8a3 3 0 0 0 3 3v7M7 3v5m3-5v5m7-5c-2 0-3 3-3 6s1 4 3 4v8',
    must: ['hero', 'menu', 'booking', 'gallery', 'contact'], nice: ['reviews', 'about', 'team', 'faq', 'cta', 'shop'],
    subs: {
      finedining: { name: 'Fine dining', headline: 'An evening, not a meal.', sub: 'A seasonal tasting menu and a wine list worth the trip.', services: ['Tasting menu', 'Wine pairing', 'Chef’s table'] },
      cafe:       { name: 'Café & bakery', headline: 'Fresh out of the oven.', sub: 'Coffee, pastries and lunch made in-house every morning.', services: ['Coffee bar', 'Bakery', 'Lunch'], cta: 'Order ahead' },
      pizzeria:   { name: 'Pizza & casual', headline: 'Hot, fast, and the best in town.', sub: 'Stone-baked pies, wings and delivery to your door.', services: ['Pizza', 'Delivery', 'Game-day trays'], cta: 'Order now' },
      catering:   { name: 'Catering', headline: 'Feed the whole room.', sub: 'Office lunches, weddings and parties, plated or family style.', services: ['Corporate', 'Weddings', 'Private parties'], cta: 'Get a catering quote' },
    } },
  construction: { name: 'Construction', tag: 'Build · Remodel · Restore', headline: 'Built right the first time.', sub: 'Commercial and residential builds delivered on schedule and on budget.', cta: 'Request a bid', services: ['New builds', 'Renovations', 'Project management'], proof: 'Bonded · OSHA certified', glyph: 'M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6',
    must: ['hero', 'services', 'gallery', 'badges', 'contact'], nice: ['process', 'beforeafter', 'team', 'reviews', 'areas', 'faq'],
    subs: {
      remodel:    { name: 'Remodeling', headline: 'The kitchen you keep talking about.', sub: 'Kitchens, baths and basements finished on time, start to finish.', services: ['Kitchens', 'Bathrooms', 'Basements'] },
      commercial: { name: 'Commercial GC', headline: 'From permit to punch list.', sub: 'General contracting for retail, office and light industrial projects.', services: ['Tenant fit-outs', 'Ground-up', 'Design-build'] },
      roofing:    { name: 'Roofing', headline: 'A roof you can forget about.', sub: 'Inspections, repairs and full replacements with real warranties.', services: ['Replacements', 'Storm repair', 'Inspections'], cta: 'Book a free inspection' },
      concrete:   { name: 'Concrete & masonry', headline: 'Set in stone. Literally.', sub: 'Driveways, foundations and stonework poured and laid to last.', services: ['Driveways', 'Foundations', 'Stonework'] },
    } },
  law: { name: 'Law & Accounting', tag: 'Counsel · Tax · Advisory', headline: 'Clear advice. Real answers.', sub: 'Local professionals who explain things plainly and pick up the phone.', cta: 'Schedule a consultation', services: ['Business law', 'Tax planning', 'Estate planning'], proof: 'Serving Delaware since day one', glyph: 'M12 3v18M5 21h14M4 8h16M7 8l-3 6h6zm10 0l-3 6h6z',
    must: ['hero', 'services', 'about', 'team', 'contact'], nice: ['faq', 'reviews', 'process', 'badges', 'booking'],
    subs: {
      business:   { name: 'Business & corporate law', headline: 'Counsel for companies that move fast.', sub: 'Formation, contracts and Delaware corporate matters handled with care.', services: ['Entity formation', 'Contracts', 'M&A support'] },
      injury:     { name: 'Personal injury', headline: 'You focus on healing. We fight.', sub: 'No fee unless we win. Free case review, today.', services: ['Car accidents', 'Workplace injury', 'Slip & fall'], cta: 'Free case review' },
      accounting: { name: 'Accounting & tax', headline: 'Numbers you can sleep on.', sub: 'Tax prep, bookkeeping and planning for owners and families.', services: ['Tax preparation', 'Bookkeeping', 'Payroll'] },
      estate:     { name: 'Estate planning', headline: 'Protect what you’ve built.', sub: 'Wills, trusts and estate plans explained in plain English.', services: ['Wills', 'Trusts', 'Probate'] },
    } },
  salon: { name: 'Salon & Spa', tag: 'Hair · Skin · Nails', headline: 'Leave feeling like you.', sub: 'Cuts, color and care from a team that listens first.', cta: 'Book an appointment', services: ['Cut & color', 'Facials', 'Nails'], proof: 'Online booking · Gift cards', glyph: 'M6 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm0 12a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM8 7l12 10M8 17L20 7',
    must: ['hero', 'services', 'booking', 'gallery', 'pricing'], nice: ['team', 'reviews', 'shop', 'faq', 'about'],
    subs: {
      hair:   { name: 'Hair salon', headline: 'Color that turns heads.', sub: 'Balayage, cuts and treatments from stylists who listen.', services: ['Color', 'Cuts', 'Treatments'] },
      spa:    { name: 'Day spa', headline: 'One hour. Fully reset.', sub: 'Massage, facials and body treatments in a calm, private space.', services: ['Massage', 'Facials', 'Body treatments'] },
      barber: { name: 'Barbershop', headline: 'Sharp, every time.', sub: 'Fades, beard work and hot-towel shaves. Walk-ins welcome.', services: ['Fades', 'Beard trims', 'Hot-towel shave'], cta: 'Book a chair' },
      nails:  { name: 'Nail studio', headline: 'Details, perfected.', sub: 'Gel, acrylic and nail art in a clean, bright studio.', services: ['Gel manicure', 'Acrylics', 'Nail art'] },
    } },
  auto: { name: 'Auto Service', tag: 'Repair · Detail · Tires', headline: 'Back on the road today.', sub: 'Honest diagnostics and fast turnaround from mechanics who know your car.', cta: 'Schedule service', services: ['Diagnostics', 'Brakes & tires', 'Detailing'], proof: 'ASE certified · Loaners', glyph: 'M3 13l2-5a2 2 0 0 1 2-1h10a2 2 0 0 1 2 1l2 5v5h-3m-12 0H3v-5h18M7 18a2 2 0 1 0 0-1m10 1a2 2 0 1 0 0-1',
    must: ['hero', 'services', 'booking', 'reviews', 'contact'], nice: ['pricing', 'badges', 'faq', 'team', 'areas', 'emergency'],
    subs: {
      repair: { name: 'General repair', headline: 'Honest work. Fair price.', sub: 'Diagnostics, brakes and maintenance with photos of everything we find.', services: ['Diagnostics', 'Brakes', 'Oil & fluids'] },
      body:   { name: 'Collision & body', headline: 'Like it never happened.', sub: 'Insurance-approved collision repair and factory-match paint.', services: ['Collision repair', 'Paint', 'Dent removal'], cta: 'Get an estimate' },
      detail: { name: 'Detailing', headline: 'Showroom, again.', sub: 'Ceramic coating, paint correction and interior deep cleans.', services: ['Ceramic coating', 'Paint correction', 'Interior detail'] },
      tires:  { name: 'Tires & alignment', headline: 'Grip you can trust.', sub: 'Top brands, same-day install and alignment while you wait.', services: ['New tires', 'Alignment', 'Seasonal swaps'] },
    } },
  retail: { name: 'Retail Boutique', tag: 'New arrivals · Gifts · Local', headline: 'Found something you love?', sub: 'A curated shop of small-batch goods: in store and online.', cta: 'Shop the collection', services: ['New arrivals', 'Gift sets', 'Local makers'], proof: 'Free local pickup', glyph: 'M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2',
    must: ['hero', 'shop', 'gallery', 'about', 'contact'], nice: ['reviews', 'faq', 'team', 'booking', 'cta'],
    subs: {
      apparel: { name: 'Apparel', headline: 'Wear something nobody else has.', sub: 'Independent labels and small runs, picked by hand.', services: ['New arrivals', 'Denim', 'Accessories'] },
      home:    { name: 'Home goods', headline: 'Make it feel like home.', sub: 'Ceramics, textiles and furniture from local makers.', services: ['Ceramics', 'Textiles', 'Furniture'] },
      gifts:   { name: 'Gifts & stationery', headline: 'The gift they’ll actually keep.', sub: 'Cards, candles and curated gift boxes, wrapped free.', services: ['Gift boxes', 'Stationery', 'Candles'] },
      jewelry: { name: 'Jewelry', headline: 'Made to be passed down.', sub: 'Handcrafted rings, necklaces and custom pieces.', services: ['Engagement', 'Custom pieces', 'Repairs'], cta: 'Book a consultation' },
    } },
  realestate: { name: 'Real Estate', tag: 'Buy · Sell · Invest', headline: 'Home starts here.', sub: 'Local agents who know every street, school and sale price.', cta: 'Find your home', services: ['Buying', 'Selling', 'Market reports'], proof: 'Neighborhood experts', glyph: 'M3 11l9-7 9 7M6 10v10h12V10M10 20v-5h4v5',
    must: ['hero', 'listings', 'about', 'team', 'contact'], nice: ['reviews', 'areas', 'process', 'faq', 'booking'],
    subs: {
      residential: { name: 'Residential agent', headline: 'Find the one.', sub: 'Buyer and seller representation with local market expertise.', services: ['Buying', 'Selling', 'Home valuation'] },
      commercial:  { name: 'Commercial real estate', headline: 'Space that works for business.', sub: 'Leasing, sales and investment advisory for owners and tenants.', services: ['Leasing', 'Investment sales', 'Tenant rep'], cta: 'Talk to a broker' },
      property:    { name: 'Property management', headline: 'Hands-off ownership.', sub: 'Tenant screening, rent collection and maintenance, handled.', services: ['Tenant screening', 'Rent collection', 'Maintenance'], cta: 'Get a management quote' },
      luxury:      { name: 'Luxury homes', headline: 'Exceptional homes. Discreet service.', sub: 'Private listings and white-glove representation.', services: ['Private listings', 'Relocation', 'Concierge'] },
    } },
  fitness: { name: 'Fitness Studio', tag: 'Train · Recover · Repeat', headline: 'Stronger, every week.', sub: 'Small-group training and coaching that actually fits your schedule.', cta: 'Claim a free class', services: ['Group training', 'Personal coaching', 'Recovery'], proof: 'First class free', glyph: 'M4 9v6M8 7v10M16 7v10M20 9v6M8 12h8',
    must: ['hero', 'schedule', 'pricing', 'team', 'booking'], nice: ['reviews', 'gallery', 'faq', 'about', 'beforeafter'],
    subs: {
      gym:     { name: 'Strength gym', headline: 'Lift with purpose.', sub: 'Coached strength classes and open gym for every level.', services: ['Strength classes', 'Open gym', 'Nutrition'] },
      yoga:    { name: 'Yoga & pilates', headline: 'Breathe. Move. Return.', sub: 'Heated, restorative and reformer classes seven days a week.', services: ['Vinyasa', 'Reformer', 'Restorative'] },
      martial: { name: 'Martial arts', headline: 'Confidence, earned.', sub: 'Jiu-jitsu, kickboxing and kids programs taught by champions.', services: ['Jiu-jitsu', 'Kickboxing', 'Kids classes'] },
      pt:      { name: 'Personal training', headline: 'Your plan. Your coach.', sub: 'One-on-one coaching built around your goals and schedule.', services: ['1:1 coaching', 'Online programs', 'Assessments'], cta: 'Book an assessment' },
    } },
};

export interface Copy { tag: string; headline: string; sub: string; cta: string; services: [string, string, string]; proof: string; glyph: string; name: string }
export function copyFor(s: Pick<DesignState, 'industry' | 'sub'>): Copy {
  const ind = industries[s.industry];
  const sub = s.sub ? ind.subs[s.sub] : undefined;
  return {
    name: sub?.name ?? ind.name, tag: ind.tag, glyph: ind.glyph, proof: ind.proof,
    headline: sub?.headline ?? ind.headline, sub: sub?.sub ?? ind.sub, cta: sub?.cta ?? ind.cta, services: sub?.services ?? ind.services,
  };
}

// ---------- state ----------
export interface PageState { id: PageId; segs: Seg[] }
export type LogoState = { kind: 'none' } | { kind: 'gen'; style: number } | { kind: 'upload' };

export interface DesignState {
  business: string;
  industry: IndustryId;
  sub: string;
  feel: FeelId;
  font: FontId;
  displayFont?: FontKey;
  bodyFont?: FontKey;
  palette: PaletteId;
  custom?: CustomPalette;
  motion: MotionId;
  dimension: DimensionId;
  layout: LayoutId;
  radius: number;
  pages: PageState[];
  structured: boolean;
  locked: boolean;
  logo: LogoState;
}

export const GOOGLE_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Archivo+Black&family=Archivo:wght@400;600&family=Barlow:wght@400;600' +
  '&family=Bebas+Neue&family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&family=DM+Sans:wght@400;600&family=DM+Serif+Display' +
  '&family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Inter:wght@400;500;600&family=Jost:wght@400;500&family=Manrope:wght@400;600' +
  '&family=Outfit:wght@400;600;700&family=Playfair+Display:ital,wght@0,600;0,700;1,600&family=Space+Grotesk:wght@500;600;700' +
  '&family=Libre+Baskerville:wght@400;700&family=Lora:wght@500;600&family=Syne:wght@600;700;800&family=Sora:wght@400;600' +
  '&family=Righteous&family=Work+Sans:wght@400;500&display=swap';
