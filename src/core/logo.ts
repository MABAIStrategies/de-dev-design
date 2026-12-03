import { fontLib, fonts, paletteOf, type DesignState } from '../data/themes';
import { displayName } from '../data/segments';

// Logo maker + uploaded assets (kept in memory for the session; a share link restores generated logos only).
let uploadedLogo: string | null = null;
let uploadedFont: { family: string; name: string } | null = null;

export const getUploadedLogo = () => uploadedLogo;
export function setUploadedLogo(url: string | null) { if (uploadedLogo) URL.revokeObjectURL(uploadedLogo); uploadedLogo = url; }
export const getUploadedFont = () => uploadedFont;
export async function loadUploadedFont(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const face = new FontFace('DEDD Upload', buf);
  await face.load();
  document.fonts.add(face);
  uploadedFont = { family: "'DEDD Upload', Georgia, serif", name: file.name.replace(/\.(ttf|otf|woff2?)$/i, '') };
  return uploadedFont.name;
}

export const LOGO_STYLES = 5;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function initials(name: string) {
  const words = name.replace(/[^A-Za-z0-9 &]/g, ' ').split(/\s+/).filter((w) => w && !/^(and|&|the|of|co|llc|inc)$/i.test(w));
  return (words.length ? words.slice(0, 2).map((w) => w[0]).join('') : 'YB').toUpperCase();
}

export function logoSVG(s: DesignState, style: number, size = 40): string {
  const p = paletteOf(s);
  const disp = s.displayFont && s.displayFont !== 'upload' ? fontLib[s.displayFont].family : fontLib[fonts[s.font].display].family;
  const ini = esc(initials(displayName(s)));
  const f = `font-family="${disp.replace(/"/g, "'")}" font-weight="700"`;
  const st = ((style % LOGO_STYLES) + LOGO_STYLES) % LOGO_STYLES;
  const inner = [
    `<circle cx="50" cy="50" r="46" fill="${p.accent}"/><circle cx="50" cy="50" r="38" fill="none" stroke="${p.bg}" stroke-width="2" opacity=".5"/><text x="50" y="62" text-anchor="middle" font-size="36" ${f} fill="${p.bg}">${ini}</text>`,
    `<rect x="6" y="6" width="88" height="88" rx="22" fill="${p.text}"/><text x="50" y="64" text-anchor="middle" font-size="42" ${f} fill="${p.bg}">${ini}</text><circle cx="78" cy="22" r="7" fill="${p.accent}"/>`,
    `<path d="M50 4l40 14v28c0 24-18 42-40 50C28 88 10 70 10 46V18z" fill="${p.accent}"/><text x="50" y="60" text-anchor="middle" font-size="32" ${f} fill="${p.bg}">${ini}</text>`,
    `<rect x="18" y="18" width="64" height="64" transform="rotate(45 50 50)" fill="none" stroke="${p.accent}" stroke-width="6"/><text x="50" y="62" text-anchor="middle" font-size="34" ${f} fill="${p.text}">${ini}</text>`,
    `<circle cx="50" cy="50" r="46" fill="none" stroke="${p.accent}" stroke-width="4"/><path d="M20 66h60" stroke="${p.accent2}" stroke-width="5" stroke-linecap="round"/><text x="50" y="58" text-anchor="middle" font-size="34" ${f} fill="${p.text}">${ini}</text>`,
  ][st];
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">${inner}</svg>`;
}
