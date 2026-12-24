import { chromium } from '/home/sistemasdev/repos/corp-knowledge-base/node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core/index.mjs';
import { homedir } from 'node:os'; import { readdirSync } from 'node:fs';
const b=await chromium.launch({executablePath:homedir()+'/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'});
const p=await b.newPage({viewport:{width:1700,height:900}});const f=readdirSync('.').filter(x=>x.endsWith('.jpg')).sort((a,b)=>parseInt(a.slice(1))-parseInt(b.slice(1)));
await p.goto('file://'+process.cwd()+'/');await p.setContent('<body style="margin:0;display:grid;grid-template-columns:repeat(7,1fr);gap:4px;font:12px sans-serif">'+f.map(x=>`<div>${x}<br><img src="file://${process.cwd()}/${x}" style="width:100%;height:190px;object-fit:contain"></div>`).join(''));await p.waitForTimeout(3000);
console.log(await p.evaluate(()=>[...document.images].map(i=>i.src.split('/').pop()+':'+i.naturalWidth+'x'+i.naturalHeight).join(' ')));await p.screenshot({path:'hoja.png',fullPage:true});await b.close();
