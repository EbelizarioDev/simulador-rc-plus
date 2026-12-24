import { chromium } from '/home/sistemasdev/repos/corp-knowledge-base/node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core/index.mjs';
import { homedir } from 'node:os'; import { readFileSync, writeFileSync } from 'node:fs';
const exe = homedir() + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const url='file:///home/sistemasdev/repos/simulador-rc-plus/build/revision/aviones/Simulador-RC-Plus.html', out='build/diseno/t7';
const b = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errs=[];
const page = async (w,h,touch) => { const p=await (await b.newContext({viewport:{width:w,height:h},hasTouch:touch,isMobile:touch})).newPage(); p.setDefaultTimeout(60000); p.on('pageerror',e=>errs.push(e.stack)); await p.goto(url); await p.waitForTimeout(2500); return p; };
const press = (p,t) => p.evaluate(t => [...document.querySelectorAll('#selector button')].find(x=>x.textContent===t).click(), t);
{ const p=await page(390,844,true); const w=ms=>p.waitForTimeout(ms);
  await p.click('#home-taller'); await w(500); await press(p,'Nitro'); await press(p,'Kit de flaps'); await p.click('#garage-fly'); await w(1500);
  await p.screenshot({path:out+'/strip-portrait.png'}); 
  console.log('strip', await p.evaluate(()=>{const s=document.querySelector('#hud-strip').getBoundingClientRect(),m=document.querySelector('#hud-more-toggle').getBoundingClientRect();return [s.height,m.right,innerWidth]}));
  await p.click('#hud-more-toggle'); await w(500); await p.screenshot({path:out+'/more-portrait.png'}); await p.context().close(); }
// Small window for a smooth rate: smoke from the ground, idle propeller, settings.
{ const p=await page(640,400,false); const w=ms=>p.waitForTimeout(ms);
  await p.click('#home-taller'); await w(500); await press(p,'Nitro'); await p.click('#garage-fly'); await w(700);
  await p.keyboard.press('c'); await w(100); await p.keyboard.press('c'); await w(700);
  await p.screenshot({path:out+'/idle-side.png'}); await p.keyboard.press('t'); await w(3500); await p.screenshot({path:out+'/smoke-side.png'});
  await p.keyboard.press('c'); await p.keyboard.press('c'); await w(300); await p.screenshot({path:out+'/smoke-chase.png'});
  await p.keyboard.press('c'); await w(400); await p.screenshot({path:out+'/smoke-cockpit.png'}); await p.context().close(); }
{ const p=await page(1280,800,false); const w=ms=>p.waitForTimeout(ms);
  await p.click('#home-taller'); await w(500); await press(p,'Nitro'); await p.click('#garage-fly'); await w(700);
  await p.click('#hud-more-toggle'); await p.click('#practice-toggle'); await p.click('[data-practice=setup]'); await p.click('#nitro-flooding'); await w(300);
  console.log('flooding', await p.getAttribute('#nitro-flooding','aria-pressed'));
  await p.locator('#nitro-flooding').scrollIntoViewIfNeeded(); await p.screenshot({path:out+'/ajustes.png'});
  await p.click('#practice-dismiss'); await p.click('#hud-more-toggle'); await p.keyboard.press('t'); await w(1200);
  console.log('slam', await p.textContent('#state-text'), await p.textContent('#power')); await p.screenshot({path:out+'/flooded.png'});
  await p.keyboard.down('s'); await w(3500); await p.keyboard.up('s'); await w(500); console.log('restarted', await p.isHidden('#banner'), await p.textContent('#power'));
  await p.reload(); await w(2500); console.log('kept after reload', await p.evaluate(()=>localStorage.getItem('simulador-rc-plus:nitro-ahogo')));
  // Kit in the bench.
  await p.click('#home-taller'); await w(500); await press(p,'Kit de flaps'); await p.click('#garage-inspect'); await w(300); await p.click('#test-controls'); await w(300);
  await p.focus('#test-flap'); await p.keyboard.press('End'); const s=[]; for(let i=0;i<9;i++){ s.push(await p.textContent('#out-flap')); await w(200);} console.log('bench',s); await w(1500); await p.screenshot({path:out+'/bench-kit.png'}); await p.context().close(); }
// Frame cost of the smoke: same flight, nitro with and without the trail drawn.
{ const p=await page(640,400,false); const w=ms=>p.waitForTimeout(ms);
  const run=async(t,eco)=>{ await p.click('#home-taller'); await w(400); await press(p,t); await p.click('#garage-fly'); await p.keyboard.press('t'); await w(3000);
    const r=await p.evaluate(()=>new Promise(d=>{let n=0;const t=performance.now();const f=()=>{n++; if(performance.now()-t>4000)d((performance.now()-t)/n); else requestAnimationFrame(f)};requestAnimationFrame(f)}));
    await p.click('#menu-open'); await p.click('#menu-home'); await w(500); return r.toFixed(1); };
  for(let i=0;i<3;i++) console.log('ms/frame electric',await run('Eléctrico'),'nitro',await run('Nitro')); await p.context().close(); }
console.log('ERRORS',errs); await b.close();
