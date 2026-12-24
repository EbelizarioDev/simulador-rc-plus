import { chromium } from '/home/sistemasdev/repos/corp-knowledge-base/node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core/index.mjs';
import { homedir } from 'node:os';
const exe = homedir() + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const url='file:///home/sistemasdev/repos/simulador-rc-plus/build/revision/aviones/Simulador-RC-Plus.html', out='build/diseno/t7';
const b = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errs=[];
const page = async (w,h,touch,steady) => { const p=await (await b.newContext({viewport:{width:w,height:h},hasTouch:touch,isMobile:touch})).newPage(); p.setDefaultTimeout(60000); p.on('pageerror',e=>errs.push(e.stack));
  // A clock of 1/60 s per frame: the picture a machine at 60 Hz shows, however slow this one is.
  if (steady) await p.addInitScript(()=>{ let t=0; window.frames60=0; performance.now=()=>t; const r=window.requestAnimationFrame.bind(window); window.requestAnimationFrame=f=>r(()=>{t+=1000/60;window.frames60++;f(t);}); });
  await p.goto(url); await p.waitForTimeout(2500); return p; };
const press = (p,t) => p.evaluate(t => [...document.querySelectorAll('#selector button')].find(x=>x.textContent===t).click(), t);
const frames = (p,n) => p.evaluate(n=>new Promise(d=>{const e=window.frames60+n;const f=()=>window.frames60>=e?d():requestAnimationFrame(f);f();}),n);
{ const p=await page(900,560,false,true);
  await p.evaluate(()=>document.querySelector('#home-taller').click()); await frames(p,20); await press(p,'Nitro'); await p.evaluate(()=>document.querySelector('#garage-fly').click()); await frames(p,60);
  await p.screenshot({path:out+'/s-idle.png'}); await p.keyboard.press('t'); await frames(p,150); await p.screenshot({path:out+'/s-chase.png'});
  await p.keyboard.press('o'); await p.keyboard.press('j'); await frames(p,60); await p.screenshot({path:out+'/s-ground.png'}); await p.keyboard.press('Space'); await frames(p,20);
  await p.keyboard.press('Space'); await p.keyboard.press('j'); await p.keyboard.press('z'); await frames(p,30); await p.screenshot({path:out+'/s-rewound.png'});
  await p.context().close(); }
for (const [n,w,h] of [['landscape',844,390],['portrait',390,844]]) { const p=await page(w,h,true); await p.click('#home-taller'); await p.waitForTimeout(500); await press(p,'Nitro'); await p.click('#garage-fly'); await p.waitForTimeout(800); await p.click('#hud-more-toggle'); await p.waitForTimeout(600); await p.screenshot({path:`${out}/more-${n}.png`});
  await p.click('#practice-toggle'); await p.waitForTimeout(400); await p.screenshot({path:`${out}/practice-${n}.png`}); await p.context().close(); }
{ const p=await page(1280,800,false); await p.screenshot({path:out+'/home-factory.png'}); await p.click('#home-taller'); await p.waitForTimeout(700); const col=async i=>{await p.click(`#menu-paint button:nth-of-type(${i})`);await p.waitForTimeout(300)}; const cap=()=>p.textContent('#menu-paint strong');
  const log=[await cap()]; await press(p,'850 mm'); await p.waitForTimeout(300); log.push(await cap()); await col(6); log.push(await cap()); await press(p,'1800 mm'); await p.waitForTimeout(300); log.push(await cap()); await col(5); await p.screenshot({path:out+'/colour-1800.png'}); await press(p,'850 mm'); await p.waitForTimeout(300); log.push(await cap()); await col(1); log.push(await cap()); await press(p,'1220 mm'); await p.waitForTimeout(400); log.push(await cap()); console.log(log.join(' | ')); await p.context().close(); }
console.log('ERRORS',errs); await b.close();
