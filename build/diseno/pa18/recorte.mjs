import { chromium } from '/home/sistemasdev/repos/corp-knowledge-base/node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core/index.mjs';
import { homedir } from 'node:os'; import { readFileSync } from 'node:fs';
const b=await chromium.launch({executablePath:homedir()+'/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'});
const p=await b.newPage({viewport:{width:1600,height:1290}});
const c=[['ref-10.webp',190,320,220,90],['ref-10.webp',380,320,220,110],['ref-18.png',100,280,260,170],['ref-18.png',450,190,190,170],['ref-06.webp',330,340,230,140],['ref-10.webp',630,290,110,110]];
await p.setContent('<body style="margin:0;display:grid;grid-template-columns:1fr 1fr;gap:4px">'+c.map(([f,x,y,w,h])=>`<div style="width:796px;height:424px;overflow:hidden;position:relative;background:#fff"><img style="position:absolute;transform-origin:0 0;transform:scale(${Math.min(796/w,424/h)}) translate(${-x}px,${-y}px)" src="data:image/${f.split('.')[1]};base64,${readFileSync(f).toString('base64')}"></div>`).join(''));
await p.waitForTimeout(800);await p.screenshot({path:'recortes.png'});await b.close();
