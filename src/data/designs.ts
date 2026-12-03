import type { DesignState } from './themes';
import { defaultPages } from './segments';
import { motions } from './themes';

// The rolodex. The Portfolio Curator agent adds cards here (data only: no layout code).
// `note` is the subtle teaching line shown under the card that's facing the viewer.
export interface RolodexCard { state: DesignState; note: string }
type Card = Pick<DesignState, 'business' | 'industry' | 'feel' | 'font' | 'palette' | 'motion' | 'layout' | 'radius'> & Partial<DesignState>;
const mk = (c: Card): DesignState => ({
  sub: '', dimension: motions[c.motion].dimension, structured: false, locked: false, logo: { kind: 'gen', style: c.business.length % 5 },
  pages: defaultPages(c.industry, c.layout), ...c,
});

export const rolodex: RolodexCard[] = [
  { state: mk({ business: 'Brandywine Comfort Co.', industry: 'hvac', feel: 'trust', font: 'classic', palette: 'harbor', motion: 'smooth', layout: 'split', radius: 10 }),
    note: 'Navy and orange is the most common pairing in home services: calm, then urgent.' },
  { state: mk({ business: 'Ironside Builders', industry: 'construction', feel: 'bold', font: 'trades', palette: 'hazard', motion: 'kinetic', layout: 'editorial', radius: 2 }),
    note: 'Condensed capitals read like signage. Contractors use them to look established.' },
  { state: mk({ business: 'Tilde & Thyme', industry: 'restaurant', sub: 'cafe', feel: 'warm', font: 'warm', palette: 'terracotta', motion: 'smooth', layout: 'classic', radius: 22 }),
    note: 'Rounded corners and a soft serif make a menu feel like an invitation.' },
  { state: mk({ business: 'Market Street Counsel', industry: 'law', feel: 'premium', font: 'editorial', palette: 'inkgold', motion: 'calm', layout: 'editorial', radius: 0 }),
    note: 'Sharp corners and slow motion: the visual language of a firm that bills by the hour.' },
  { state: mk({ business: 'Greenway Grounds', industry: 'landscaping', feel: 'fresh', font: 'friendly', palette: 'forest', motion: 'smooth', layout: 'split', radius: 18 }),
    note: 'Use a light ground when your work is outdoors. Dark sites feel like night.' },
  { state: mk({ business: 'Velvet & Vine Studio', industry: 'salon', sub: 'spa', feel: 'premium', font: 'luxe', palette: 'plum', motion: 'calm', layout: 'immersive', radius: 28, dimension: '3ds' }),
    note: 'An airy serif with lots of space is how salons signal a price point without saying it.' },
  { state: mk({ business: 'Route 9 Motorworks', industry: 'auto', feel: 'bold', font: 'industrial', palette: 'redline', motion: 'kinetic', layout: 'editorial', radius: 4 }),
    note: 'Red on steel borrows from motorsport. Pair it with heavy type, never script.' },
  { state: mk({ business: 'Christina Collective', industry: 'retail', feel: 'heritage', font: 'creative', palette: 'midnight', motion: 'smooth', layout: 'editorial', radius: 14 }),
    note: 'Boutiques lean editorial: the site should feel like a magazine you can buy from.' },
  { state: mk({ business: 'Riverfront Realty Group', industry: 'realestate', feel: 'trust', font: 'modern', palette: 'cobalt', motion: 'smooth', layout: 'split', radius: 12 }),
    note: 'Clean white and one strong blue keep listings, not decoration, in the spotlight.' },
  { state: mk({ business: 'Forge Athletic', industry: 'fitness', sub: 'gym', feel: 'fresh', font: 'trades', palette: 'ember', motion: 'kinetic', layout: 'bento', radius: 6, dimension: '3dd' }),
    note: 'Fitness brands use motion as proof of energy. Static sites feel like closed gyms.' },
  { state: mk({ business: 'Hagley Heating & Air', industry: 'hvac', feel: 'expert', font: 'modern', palette: 'arctic', motion: 'kinetic', layout: 'bento', radius: 16 }),
    note: 'Same trade, opposite mood: a modern grotesk makes an old service feel new.' },
  { state: mk({ business: 'Lantern House Café', industry: 'restaurant', feel: 'premium', font: 'luxe', palette: 'inkgold', motion: 'calm', layout: 'split', radius: 0 }),
    note: 'Go dark and gold when dinner is the destination, not the stop on the way.' },
];
