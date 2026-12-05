import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `--mode single` emits one self-contained index.html (used for offline review previews).
export default defineConfig(({ mode }) => ({
  plugins: mode === 'single' ? [viteSingleFile()] : [],
  build: {
    outDir: mode === 'single' ? 'dist-preview' : 'dist',
    assetsInlineLimit: mode === 'single' ? 100_000_000 : 4096,
    target: 'es2020',
    // /pay is its own light page (no WebGL); the single-file review build stays home-page only.
    rolldownOptions: mode === 'single' ? undefined : { input: { main: resolve(__dirname, 'index.html'), pay: resolve(__dirname, 'pay.html') } },
  },
}));
