// Lightweight event hook. Agents and analytics plug in here without touching section code.
// Set window.__deddTrack (e.g. from an analytics snippet) to forward events anywhere.
declare global { interface Window { __deddTrack?: (name: string, data?: Record<string, unknown>) => void; dataLayer?: unknown[] } }

export function track(name: string, data: Record<string, unknown> = {}) {
  try {
    window.__deddTrack?.(name, data);
    window.dataLayer?.push({ event: name, ...data });
  } catch { /* analytics must never break the page */ }
}
