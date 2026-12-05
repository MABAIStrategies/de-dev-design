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

// Price ranges per tier, in whole dollars. A tier shows its range in the estimator only when
// showPrice is true and both numbers are set; otherwise it shows `hiddenLabel` and a button to book a
// call with Mark. Signature is quote-only on purpose: its range is kept here for internal reference.
export const pricing: Record<TierId, { from: number | null; to: number | null; showPrice: boolean; hiddenLabel?: string }> = {
  launch: { from: 250, to: 750, showPrice: true },
  growth: { from: 751, to: 1500, showPrice: true },
  signature: { from: 1501, to: 5000, showPrice: false, hiddenLabel: 'Custom quote. Let\'s talk it through.' },
};
// Monthly care plan range in whole dollars (hosting, updates, small edits). The estimator shows "up to".
export const carePlan: { from: number | null; to: number | null } = { from: 0, to: 199 };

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

// Client payments (/pay). Stripe does the charging; nothing here is a secret. The Worker reads the same
// numbers from this file, so the page and the charge can never disagree.
//   enabled: false hides every pay link and makes /api/pay refuse, until STRIPE_SECRET_KEY is set and Mark says go.
//   deposits: flat project deposit per tier in whole dollars; null = no self-serve deposit (quote, then invoice).
//   careMonthly: care-plan subscription in whole dollars per month; null hides the care-plan card.
// TODO(Mark): confirm these amounts before switching Stripe to live keys.
export const payments: { enabled: boolean; deposits: Record<TierId, number | null>; careMonthly: number | null; refundNote: string } = {
  enabled: true,
  deposits: { launch: 250, growth: 500, signature: null },
  careMonthly: 99,
  refundNote: 'Deposits reserve your build slot and are refundable in full until design work starts. Care plans are month to month; cancel any time.',
};
