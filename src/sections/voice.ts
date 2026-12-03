import gsap from 'gsap';
import { fontLib, fonts, industries, type FontId, type FontKey } from '../data/themes';
import { getState, setState } from '../core/store';
import { getUploadedFont, loadUploadedFont } from '../core/logo';
import { localVoice, type VoiceResult } from '../core/voiceEngine';
import { beat } from '../core/redesign';
import { track } from '../core/track';
import type { ConfiguratorApi } from './configurator';

// Step 04: describe your personality (or drop an identity.md / a font file) and get up to three fonts,
// each with a reason, plus the three customers you're most likely to win and how the site speaks to them.

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const familyOf = (k: FontKey) => (k === 'upload' ? getUploadedFont()?.family ?? 'serif' : fontLib[k].family);
const nameOf = (k: FontKey) => (k === 'upload' ? getUploadedFont()?.name ?? 'Your font' : fontLib[k].name);

export function mountVoice(root: HTMLElement, cfg: ConfiguratorApi) {
  root.innerHTML = `
    <div class="ai-box">
      <label class="sr-only" for="persona">Your company personality</label>
      <textarea id="persona" rows="3" maxlength="2000" placeholder="Describe your company’s personality. Who you are, how you talk, what you’re proud of…"></textarea>
      <div class="ai-tools">
        <label class="ai-attach" title="Attach identity.md">＋ identity.md<input type="file" accept=".md,.txt,text/markdown,text/plain" data-f="identity" hidden></label>
        <label class="ai-attach" title="Upload a font file">＋ Font file<input type="file" accept=".ttf,.otf,.woff,.woff2" data-f="font" hidden></label>
        <span class="ai-files"></span>
        <button type="button" class="ai-go">Submit <span>→</span></button>
      </div>
    </div>
    <div class="ai-out" aria-live="polite" hidden>
      <span class="sub-h">Fonts for you <small>pick a heading and a body font</small></span>
      <div class="ai-fonts"></div>
      <span class="sub-h">Your most likely best customers</span>
      <div class="ai-icps"></div>
    </div>
    <span class="sub-h">Or pick a pairing</span>
    <div class="opts opts--fonts" role="group" aria-label="Font pairing">
      ${Object.entries(fonts).map(([k, v]) => `<button type="button" class="opt" data-pair="${k}" aria-pressed="false"><span class="aa" style="font-family:${fontLib[v.display].family};text-transform:${fontLib[v.display].caps ? 'uppercase' : 'none'}">Aa</span><small>${v.name}</small></button>`).join('')}
    </div>`;

  const ta = root.querySelector<HTMLTextAreaElement>('#persona')!;
  const out = root.querySelector<HTMLElement>('.ai-out')!;
  const files = root.querySelector<HTMLElement>('.ai-files')!;
  const go = root.querySelector<HTMLButtonElement>('.ai-go')!;
  let identity = '';
  let identityName = '';
  let uploadedName = '';
  let result: VoiceResult | null = null;

  const showFiles = () => {
    files.innerHTML = [identityName && `<span class="file">${esc(identityName)}</span>`, uploadedName && `<span class="file">${esc(uploadedName)}</span>`].filter(Boolean).join('');
  };
  root.querySelectorAll<HTMLInputElement>('input[type=file]').forEach((inp) => inp.addEventListener('change', async () => {
    const f = inp.files?.[0];
    if (!f) return;
    if (inp.dataset.f === 'identity') {
      if (f.size > 200_000) return;
      identity = (await f.text()).slice(0, 6000);
      identityName = f.name;
    } else {
      try { uploadedName = await loadUploadedFont(f); setState({ displayFont: 'upload' }); } catch { uploadedName = ''; }
    }
    showFiles();
    track('voice_attach', { kind: inp.dataset.f });
  }));

  const renderOut = () => {
    if (!result) return;
    const s = getState();
    out.hidden = false;
    root.querySelector('.ai-fonts')!.innerHTML = result.fonts.map((r) => `
      <div class="fcard">
        <b class="fname" style="font-family:${familyOf(r.key)}">${esc(nameOf(r.key))}</b>
        <p>${esc(r.reason)}</p>
        <div class="seg-ctl sm">
          <button type="button" data-role="displayFont" data-k="${r.key}" aria-pressed="${(s.displayFont ?? fonts[s.font].display) === r.key}">Headings</button>
          <button type="button" data-role="bodyFont" data-k="${r.key}" aria-pressed="${(s.bodyFont ?? fonts[s.font].body) === r.key}">Body</button>
        </div>
      </div>`).join('');
    root.querySelector('.ai-icps')!.innerHTML = result.icps.map((c, i) => `
      <div class="icp"><span class="icp-n">0${i + 1}</span><b>${esc(c.name)}</b><p>${esc(c.why)}</p><p class="icp-r">${esc(c.reflected)}</p></div>`).join('');
  };

  async function submit() {
    const profile = ta.value.trim();
    const s = getState();
    go.classList.add('is-busy');
    let res: VoiceResult | null = null;
    const wait = beat('voice-ai');
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 12000);
      const r = await fetch('/api/voice', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal,
        body: JSON.stringify({ profile, identity, business: s.business, industry: industries[s.industry].name, sub: s.sub, feel: s.feel }),
      });
      clearTimeout(timer);
      if (r.ok) {
        const j = await r.json();
        if (Array.isArray(j.fonts) && j.fonts.length && Array.isArray(j.icps)) res = { fonts: j.fonts, icps: j.icps, source: 'ai' };
      }
    } catch { /* fall back */ }
    if (!res) res = localVoice(profile, identity, s, uploadedName || undefined);
    else if (uploadedName) res.fonts = [{ key: 'upload' as const, reason: `Your own typeface, ${uploadedName}. Using it is the fastest way to look like you on day one.` }, ...res.fonts].slice(0, 3);
    await wait;
    result = res;
    go.classList.remove('is-busy');
    renderOut();
    gsap.from(out.querySelectorAll('.fcard, .icp'), { y: 18, opacity: 0, stagger: 0.07, duration: 0.6, ease: 'power3.out' });
    track('voice_submit', { source: res.source, chars: profile.length, identity: !!identity, font: !!uploadedName });
    cfg.relayout();
  }
  go.addEventListener('click', submit);
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit(); });

  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const role = t.closest<HTMLButtonElement>('[data-role]');
    if (role) { setState({ [role.dataset.role!]: role.dataset.k as FontKey } as never); return; }
    const pair = t.closest<HTMLButtonElement>('[data-pair]');
    if (pair) { setState({ font: pair.dataset.pair as FontId, displayFont: undefined, bodyFont: undefined }); track('design_choice', { group: 'font', value: pair.dataset.pair }); }
  });

  const refresh = () => {
    const s = getState();
    root.querySelectorAll<HTMLButtonElement>('[data-pair]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pair === s.font && !s.displayFont && !s.bodyFont)));
    if (result) {
      root.querySelectorAll<HTMLButtonElement>('[data-role]').forEach((b) => {
        const cur = b.dataset.role === 'displayFont' ? s.displayFont ?? fonts[s.font].display : s.bodyFont ?? fonts[s.font].body;
        b.setAttribute('aria-pressed', String(cur === b.dataset.k));
      });
    }
  };
  refresh();
  return { refresh };
}
