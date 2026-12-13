// Produce a single local file. No server, external texture URL or network cache needed.
import { build } from 'vite';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const { output } = await build({
  mode: 'portable',
  base: './',
  build: {
    write: false,
    assetsInlineLimit: Infinity,
    modulePreload: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
let html = output.find(item => item.fileName === 'index.html').source;
for (const item of output) {
  if (item.type === 'chunk') {
    html = html.replace(/<script type="module"[^>]+src="[^"]+"><\/script>/,
      () => '<script type="module">' + item.code.replaceAll(/<\/script/gi, '<\\/script') + '</script>');
  } else if (item.fileName.endsWith('.css')) {
    html = html.replace(/<link rel="stylesheet"[^>]+href="[^"]+">/, () => '<style>' + item.source + '</style>');
  }
}
if (/<(?:script|link) [^>]*(?:src|href)=/.test(html) || output.length !== 3) {
  throw new Error('Unexpected asset in portable build');
}
const notices = await Promise.all(['LICENSE', 'node_modules/three/LICENSE'].map(path => readFile(path, 'utf8')));
await mkdir('dist', { recursive: true });
await writeFile('dist/Simulador-RC-Plus.html', html + '\n<!--\n' + notices.join('\n') + '\n-->\n');
