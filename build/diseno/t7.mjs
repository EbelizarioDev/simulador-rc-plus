import { chromium } from '/home/sistemasdev/repos/corp-knowledge-base/node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core/index.mjs';
import { homedir } from 'node:os';
const exe = homedir() + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const url = 'file:///home/sistemasdev/repos/simulador-rc-plus/build/revision/aviones/Simulador-RC-Plus.html';
const out = 'build/diseno/t7';
const b = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = []; const only = process.argv[2];
for (const [n, width, height, touch] of [['desktop',1280,800,false],['landscape',844,390,true],['portrait',390,844,true]]) {
  if (only && only !== n) continue;
  const p = await (await b.newContext({ viewport:{width,height}, hasTouch:touch, isMobile:touch })).newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(n+' '+e.stack));
  p.on('console', m => { if (m.type()==='error') errors.push(n+' console '+m.text()); });
  const shot = f => p.screenshot({ path:`${out}/${f}-${n}.png` });
  const wait = ms => p.waitForTimeout(ms);
  await p.goto(url); await wait(3000); await p.click('#home-taller'); await wait(1500); await shot('garage-1220');
  const fit = await p.evaluate(() => { const s=document.querySelector('#garage-shop'); const c=document.querySelector('#garage-colour').getBoundingClientRect(); return {scroll:s.scrollHeight,client:s.clientHeight,colourBottom:Math.round(c.bottom),stage:Math.round(document.querySelector('#garage-stage').getBoundingClientRect().height)}; });
  console.log(n,'fit',JSON.stringify(fit));
  // Every version and part combination.
  let count = 0; const seen = new Set();
  const parts = () => p.$$eval('#selector [data-part]:not([data-part=version])', gs => gs.map(g => [...g.querySelectorAll('button')].map(x=>x.textContent)).filter(o=>o.length));
  const press = async t => { await p.evaluate(t => [...document.querySelectorAll('#selector button')].find(x=>x.textContent===t).click(), t); };
  const walk = async (groups) => { if (!groups.length) { count++; const w=await p.textContent('#hangar-info'); const s=await p.textContent('.garage-stats'); seen.add((await p.textContent('.garage-facts'))+s); return; }
    for (const o of groups[0]) { await press(o); await walk(groups.slice(1)); } };
  for (let f=0; f<5; f++) {
    const versions = await p.$$eval('[data-part=version] button', x=>x.map(y=>y.textContent));
    for (const v of versions.length ? versions : ['']) { if (v) await press(v); await walk(await parts()); await wait(700); if (v||n==='desktop') await shot('all-'+f+v.slice(0,4)); }
    await p.click('#hangar-next');
  }
  console.log(n,'combinations',count,'distinct',seen.size,'errors',errors.length);
  await p.context().close();
}
console.log('ERRORS', errors); await b.close();
