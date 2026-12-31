import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** Puts script and styles into index.html, clips included, so that the game opens with a double click, without a server. */
const singleFile = (): Plugin => ({
  name: 'single-file',
  enforce: 'post',
  generateBundle(_, bundle) {
    const page = bundle['index.html'];
    if (page?.type !== 'asset') throw new Error('single-file: no index.html');
    let html = String(page.source);
    // Voices, music, sculpted figures and the large pictures are for the web build only: together they would make the page several times as large.
    const extra = Object.values(bundle).flatMap((part) => (part.type === 'chunk' ? Object.entries(part.modules).filter(([id, m]) => /\/assets\/(voice|music|busts|leaders)\/|\/assets\/shell\/(?!beta\/)|\/node_modules\/three\//.test(id) && m.renderedLength > 0) : []));
    if (extra.length > 0) throw new Error(`single-file: ${extra.length} voices, tracks, figures or pictures have slipped in`);
    for (const [name, part] of Object.entries(bundle)) {
      if (part === page) continue;
      const tag = part.type === 'chunk' ? new RegExp(`<script[^>]*src="\\./${name}"[^>]*></script>`) : new RegExp(`<link[^>]*href="\\./${name}"[^>]*>`);
      if (!tag.test(html)) throw new Error(`single-file: ${name} is not referenced by index.html`);
      const text = part.type === 'chunk' ? `<script type="module">${part.code.replaceAll('</script', '<\\/script')}</script>` : `<style>${String(part.source)}</style>`;
      html = html.replace(tag, () => text);
      delete bundle[name];
    }
    page.source = html;
  },
});

/** The licences of fonts and icons go out with the pages that use them. */
const notices = (): Plugin => ({ name: 'notices', apply: 'build', generateBundle() { this.emitFile({ type: 'asset', fileName: 'THIRD_PARTY_NOTICES.md', source: readFileSync('THIRD_PARTY_NOTICES.md', 'utf8') }); } });

export default defineConfig(({ mode }) => ({
  plugins: [react(), mode === 'beta' ? singleFile() : notices()],
  // GitHub Pages serves the game below its name: VITE_BASE=/aquifer-wars/. The beta is opened from disk and stays relative.
  // The opening film lies beside the page (public/video/); the beta is one file and goes without.
  publicDir: mode === 'beta' ? false : 'public',
  base: mode === 'beta' ? './' : process.env.VITE_BASE || './',
  // A page opened from disk may not read the files beside it, so the beta carries its clips and the second campaign inside the script.
  ...(mode === 'beta' ? { build: { assetsInlineLimit: Number.MAX_SAFE_INTEGER, rolldownOptions: { output: { codeSplitting: false } } } } : { build: { license: { fileName: 'licenses.md' } } }),
  // A second copy of the project runs beside the first with AW_PORT set to another number.
  server: { port: Number(process.env.AW_PORT ?? 5188), strictPort: true },
  preview: { port: Number(process.env.AW_PORT ?? 5188) + 1, strictPort: true },
}));
