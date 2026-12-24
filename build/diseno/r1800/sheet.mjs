import { chromium } from '/home/sistemasdev/repos/corp-knowledge-base/node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core/index.mjs';
import { homedir } from 'node:os'; import { readdirSync,readFileSync } from 'node:fs';
const b=await chromium.launch({executablePath:homedir()+'/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'});
const p=await b.newPage({viewport:{width:1600,height:1250}});
const fs=readdirSync('.').filter(f=>/^p\d/.test(f)).sort((a,b)=>parseInt(a.slice(1))-parseInt(b.slice(1)));
await p.setContent('<body style="margin:0;display:grid;grid-template-columns:repeat(4,1fr);gap:4px;font:14px sans-serif">'+fs.map(f=>`<div>${f}<img style="width:100%;height:390px;object-fit:contain" src="data:image/${f.split('.')[1].replace('jpg','jpeg')};base64,${readFileSync(f).toString('base64')}"></div>`).join(''));
await p.waitForTimeout(800);await p.screenshot({path:'sheet.png'});await b.close();
