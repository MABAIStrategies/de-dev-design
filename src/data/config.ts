// Business settings Mark (or the Studio Director agent) edits. Everything here is safe to change
// without touching layout or animation code.

export const site = {
  name: 'Delaware Dev & Design',
  shortName: 'DE Dev & Design',
  location: 'Wilmington, Delaware',
  serviceArea: 'Delaware & Greater Philadelphia',
  // TODO(Mark): set the real inbox. Used only as the fallback if the lead endpoint is down.
  contactEmail: '',
  // TODO(Mark): paste a Calendly / Google booking link to show a "Book a walkthrough" button.
  bookingUrl: 'https://calendar.app.google/YQM26WttMeYMQbDv8',
  leadEndpoint: '/api/lead',
  // Site-wide backdrop: 'studio' (drafting-room grid, default) or 'liquid' (marbled ink and gold).
  backdrop: 'studio' as 'studio' | 'liquid',
};

// Price ranges per tier, in whole dollars. While a value is null the estimator shows the tier and
// what's included, and holds the dollar figure for the call. Set numbers here and the estimator
// starts showing ranges automatically.
export const pricing: Record<TierId, { from: number | null; to: number | null; monthly?: number | null }> = {
  launch: { from: null, to: null },
  growth: { from: null, to: null },
  signature: { from: null, to: null },
};
export const carePlanMonthly: number | null = null;

export type TierId = 'launch' | 'growth' | 'signature';

export const tiers: Record<TierId, { name: string; line: string; includes: string[] }> = {
  launch: {
    name: 'Launch',
    line: 'A sharp, fast, single-story site that gets you found.',
    includes: ['Up to 3 pages', 'Mobile-first build', 'Google Business setup', 'Contact + lead form'],
  },
  growth: {
    name: 'Growth',
    line: 'A full site built to turn visitors into booked work.',
    includes: ['Up to 8 pages', 'Booking or quote flow', 'Local SEO foundation', 'Motion + custom visuals'],
  },
  signature: {
    name: 'Signature',
    line: 'A flagship experience people talk about.',
    includes: ['Unlimited pages', '3D / interactive storytelling', 'Store or client portal', 'Brand system'],
  },
};
