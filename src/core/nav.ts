// Smooth-scroll jumps shared by every section.
type ScrollFn = (target: HTMLElement | number, opts?: { offset?: number; duration?: number; immediate?: boolean }) => void;
let scroller: ScrollFn = (t) => {
  const y = typeof t === 'number' ? t : t.getBoundingClientRect().top + window.scrollY;
  window.scrollTo({ top: y, behavior: 'smooth' });
};
let stopFn = () => {};
let startFn = () => {};
export const setScroller = (fn: ScrollFn, stop?: () => void, start?: () => void) => { scroller = fn; if (stop) stopFn = stop; if (start) startFn = start; };
export function jumpTo(id: string, offset = 0) {
  const el = document.getElementById(id);
  if (el) scroller(el, { offset, duration: 1.6 });
}
export function scrollToY(y: number, immediate = false) { scroller(y, { duration: 1.2, immediate }); }
export function pauseScroll() { stopFn(); return () => startFn(); }
