// "Calm motion" is an opt-in accessibility switch. The full experience is the default for everyone;
// only a visitor who flips the switch on the site gets the calmer version.
const KEY = 'dedd:calm';
let calm = false;
try { calm = localStorage.getItem(KEY) === '1'; } catch { /* storage blocked: default to full motion */ }

const listeners = new Set<(c: boolean) => void>();

export const isCalm = () => calm;
export function setCalm(next: boolean) {
  calm = next;
  try { localStorage.setItem(KEY, next ? '1' : '0'); } catch { /* non-fatal */ }
  document.documentElement.classList.toggle('calm', next);
  listeners.forEach((fn) => fn(next));
}
export const onCalmChange = (fn: (c: boolean) => void) => { listeners.add(fn); return () => listeners.delete(fn); };
document.documentElement.classList.toggle('calm', calm);
