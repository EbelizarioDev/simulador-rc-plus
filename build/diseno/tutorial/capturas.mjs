import { writeFileSync } from 'node:fs'; import { homedir } from 'node:os';
import { chromium } from '/home/sistemasdev/repos/corp-knowledge-base/node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core/index.mjs';
const b=await chromium.launch({executablePath:homedir()+'/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:1280,height:720}});p.setDefaultTimeout(60000);const D='build/diseno/tutorial/';
const cajas=()=>p.evaluate(()=>[...document.querySelectorAll('button,select,summary')].filter(e=>e.checkVisibility()&&e.getBoundingClientRect().width>0).map(e=>{const r=e.getBoundingClientRect();return [e.id,e.textContent.trim().replace(/\s+/g,' ').slice(0,60),Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)]}).filter(a=>a[2]>=0&&a[2]<1280&&a[3]>=0&&a[3]<720));
const out={};const foto=async n=>{await p.waitForTimeout(1200);out[n]=await cajas();writeFileSync(D+'cajas.json',JSON.stringify(out));await p.screenshot({path:D+n+'.png',timeout:180000});console.log(n,out[n].map(a=>a.join('|')).join(' ; ').slice(0,1500))};
await p.goto('file://'+process.cwd()+'/build/flota/portable/Simulador-RC-Plus.html');await p.waitForTimeout(2500);
await p.evaluate(()=>[...document.querySelectorAll('[data-onboarding-choice]')].find(b=>/teclado/i.test(b.textContent))?.click());await foto('c-inicio');
for(const t of ['Entrenamiento','Arcade','Competencia']){await p.evaluate(t=>[...document.querySelectorAll('button')].find(b=>b.checkVisibility()&&b.textContent.trim().startsWith(t))?.click(),t);await foto('c-'+t.toLowerCase());await p.keyboard.press('Escape');await p.waitForTimeout(500)}
await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.checkVisibility()&&b.textContent.trim().startsWith('Taller'))?.click());await foto('c-taller');
await p.evaluate(()=>document.querySelector('#garage-fly').click());await foto('c-vuelo');
await p.evaluate(()=>document.querySelector('#practice-toggle').click());await foto('c-practica');
await p.evaluate(()=>document.querySelector('#practice-toggle').click());
await p.evaluate(()=>[...document.querySelectorAll('summary,button')].find(e=>/opciones de vuelo/i.test((e.getAttribute('aria-label')||'')+e.title+e.textContent))?.click());await foto('c-opciones');
await b.close();
