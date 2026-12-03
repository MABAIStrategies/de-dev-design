// Binary assets are stored as base64 text in /assets so the repo can be managed by text-only tools.
// This runs before dev/build and writes the real files where Vite expects them.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dest = { 'logo.webp': 'src/assets' };
for (const f of readdirSync(join(root, 'assets')).filter((x) => x.endsWith('.b64'))) {
  const name = f.replace(/\.b64$/, '');
  const dir = join(root, dest[name] ?? 'public');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), Buffer.from(readFileSync(join(root, 'assets', f), 'utf8'), 'base64'));
}
console.log('[assets] decoded');
