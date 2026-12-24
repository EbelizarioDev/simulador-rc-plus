import { chromium } from '/home/sistemasdev/repos/corp-knowledge-base/node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core/index.mjs';
import { homedir } from 'node:os'; import { writeFileSync } from 'node:fs';
const exe = homedir() + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const [,, out, cols, w, ...files] = process.argv;
const dir = process.cwd()+'/build/diseno/t4/';
writeFileSync(dir+'sheet.html', `<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:6px;background:#f0f">`+files.map(f=>`<img src="${f}.png" width=${w}>`).join(''));
const b = await chromium.launch({ executablePath: exe }); const p = await b.newPage({viewport:{width:cols*w+6*(cols-1),height:300}});
await p.goto('file://'+dir+'sheet.html'); await p.screenshot({path:dir+out+'.png',fullPage:true}); await b.close();
