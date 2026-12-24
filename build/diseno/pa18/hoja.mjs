import { chromium } from '/home/sistemasdev/repos/corp-knowledge-base/node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core/index.mjs';
import { homedir } from 'node:os'; import { readdirSync,readFileSync,statSync } from 'node:fs';
const b=await chromium.launch({executablePath:homedir()+'/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'});
const p=await b.newPage({viewport:{width:1600,height:1400}});
const fs=readdirSync('.').filter(f=>/^f\d\d$/.test(f)&&statSync(f).size>12000);
const t=f=>{const d=readFileSync(f);return d[0]==0x89?'png':d[0]==0xff?'jpeg':'webp'};
await p.setContent('<body style="margin:0;display:grid;grid-template-columns:repeat(7,1fr);gap:3px;font:13px sans-serif">'+fs.map(f=>`<div>${f}<img style="width:100%;height:180px;object-fit:contain" src="data:image/${t(f)};base64,${readFileSync(f).toString('base64')}"></div>`).join(''));
await p.waitForTimeout(800);await p.screenshot({path:'hoja.png'});await b.close();
