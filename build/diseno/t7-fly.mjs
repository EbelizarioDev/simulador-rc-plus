import { chromium } from '/home/sistemasdev/repos/corp-knowledge-base/node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core/index.mjs';
import { homedir } from 'node:os'; import { readFileSync, writeFileSync } from 'node:fs';
const exe = homedir() + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const html = readFileSync('build/revision/aviones/Simulador-RC-Plus.html','utf8');
const quick = html.replace(/(powerplant\.fullThrottleSeconds[`"'][^}]*?value:)480/g,'$125');
if (quick===html) throw new Error('no tank to shorten'); writeFileSync('/tmp/quick-tank.html',quick);
const out = 'build/diseno/t7';
const b = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = []; const only = process.argv[2];
for (const [n, width, height, touch] of [['desktop',1280,800,false],['landscape',844,390,true],['portrait',390,844,true]]) {
  if (only && only !== n) continue;
  const p = await (await b.newContext({ viewport:{width,height}, hasTouch:touch, isMobile:touch })).newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(n+' '+e.stack)); p.on('console', m => { if (m.type()==='error') errors.push(n+' console '+m.text()); });
  await p.addInitScript(() => { window.gains=[]; const c=AudioContext.prototype.createGain; AudioContext.prototype.createGain=function(){const g=c.call(this); window.gains.push(g); return g;}; });
  const shot = f => p.screenshot({ path:`${out}/${f}-${n}.png` });
  const wait = ms => p.waitForTimeout(ms);
  const press = t => p.evaluate(t => [...document.querySelectorAll('#selector button')].find(x=>x.textContent===t).click(), t);
  const sound = () => p.evaluate(()=>window.gains.slice(1).reduce((a,g)=>a+g.gain.value,0).toFixed(3));
  const tank = () => p.evaluate(()=>({strip:document.querySelector('#tank').hidden?'-':document.querySelector('#tank').innerText.replace(/\s+/g,' '),more:document.querySelector('#energy').textContent,banner:document.querySelector('#banner').hidden?'-':document.querySelector('#state-text').textContent}));
  const inst = async () => p.evaluate(()=>[...document.querySelectorAll('#hud-instruments div')].map(d=>d.textContent).find(t=>t.startsWith('Flaps')));
  await p.goto('file:///tmp/quick-tank.html'); await wait(2500);
  await p.click('#home-taller'); await wait(800); for (const t of ['Nitro','Kit de flaps']) await press(t);
  await wait(500); await p.click('#garage-fly'); await wait(2000); await shot('nitro-idle'); console.log(n,'idle',await tank(),'sound',await sound(),'speed',await p.textContent('#speed'));
  // Flaps on the kit, gradual, before the run.
  await p.click('#hud-more-toggle'); await p.evaluate(()=>document.querySelector('[data-menu=instruments]').click());
  const flap = async () => touch ? p.click('#flap') : p.keyboard.press('f');
  await flap(); const steps=[]; for (let i=0;i<6;i++){ steps.push(await inst()); await wait(250);} console.log(n,'kit flaps',steps);
  await flap(); await wait(2500); console.log(n,'landing',await inst()); await flap(); await wait(2500);
  await p.evaluate(()=>document.querySelector('[data-menu=instruments]').click()); console.log(n,'more',await tank()); await shot('more'); await p.click('#hud-more-toggle');
  if (touch) { const r=await p.locator('#left-stick').boundingBox(); await p.touchscreen.tap(r.x+r.width/2,r.y+4); } else await p.keyboard.press('t');
  await wait(4500); await shot('nitro-climb'); console.log(n,'flying',await tank(),'sound',await sound(),'h',await p.textContent('#height'));
  let low=false; for (let i=0;i<60;i++){ await wait(700); const t=await tank(); if(!low&&/bajo/.test(t.banner)){low=true;console.log(n,'low',t);await shot('nitro-low');} if(/Sin combustible/.test(t.banner)){console.log(n,'empty',t,'sound',await sound());await shot('nitro-empty');break;} if(/Impacto/.test(t.banner)){console.log(n,'crash',t);break;} }
  await p.click('#menu-open'); await p.click('#menu-home'); await wait(1500); console.log(n,'home sound',await sound()); await shot('home-after');
  await p.click('#home-free-flight'); await wait(1200); console.log(n,'again',await tank());
  if (!touch) { await p.keyboard.press('t'); await wait(1500); await p.keyboard.press('Space'); await wait(300); const a=await p.screenshot(); await wait(900); const c=await p.screenshot(); console.log('paused picture still', a.equals(c)); await shot('paused'); await p.keyboard.press('Space');
    await wait(2500); await p.keyboard.press('l'); await wait(1200); await p.click('#replay-play'); await wait(2500); await shot('replay'); await p.keyboard.press('Escape'); await wait(300);
    await p.keyboard.press('r'); await wait(400); await shot('reset'); }
  // 1800 and Super Cub.
  for (const [name,steps] of [['1800',async()=>press('1800 mm')],['cub',async()=>p.click('#hangar-next')]]) {
    await p.click('#menu-open'); await p.click('#menu-change-aircraft'); await wait(600); await steps(); await wait(600); await p.click('#garage-fly'); await wait(900);
    await p.click('#hud-more-toggle'); await p.evaluate(()=>document.querySelector('[data-menu=instruments]').click()); await flap(); await flap(); const s=[]; for (let i=0;i<8;i++){ s.push((await inst())?.replace(/\s+/g,' ')); await wait(200);} console.log(n,name,s, 'flap button', await p.isVisible('#flap'), await tank());
    await p.evaluate(()=>document.querySelector('[data-menu=instruments]').click()); await p.click('#hud-more-toggle'); await shot('flaps-'+name);
  }
  await p.context().close();
}
console.log('ERRORS', errors); await b.close();
