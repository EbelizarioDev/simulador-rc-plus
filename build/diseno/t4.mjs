import { chromium } from '/home/sistemasdev/repos/corp-knowledge-base/node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core/index.mjs';
import { homedir } from 'node:os';
const exe = homedir() + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const root = process.env.SIM_ROOT ?? '/home/sistemasdev/repos/simulador-rc-plus';
const url = `file://${root}/build/revision/aviones/Simulador-RC-Plus.html`;
const out = process.env.SIM_OUT ?? 'build/diseno/t4';
const b = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const only = process.argv[2];
for (const [n, width, height, touch] of [['desktop',1280,800,false],['landscape',844,390,true],['portrait',390,844,true]]) {
  if (only && only !== n) continue;
  const p = await (await b.newContext({ viewport:{width,height}, hasTouch:touch, isMobile:touch })).newPage();
  p.setDefaultTimeout(120000);
  p.on('pageerror', e => errors.push(n+' '+e.stack));
  p.on('console', m => { if (m.type()==='error') errors.push(n+' console '+m.text()); });
  const shot = f => p.screenshot({ path:`${out}/${f}-${n}.png` });
  const wait = ms => p.waitForTimeout(ms);
  const say = async t => console.log(n, t, '|', (await p.textContent('#hangar-name')), '|', await p.textContent('#garage-role'), '|', (await p.textContent('.garage-stats')));
  await p.goto(url); await wait(4000); await shot('start-ranger');
  await p.click('#solo-paint button:nth-of-type(6)'); await wait(1200); await shot('start-ranger-blue');
  await p.click('#home-taller'); await wait(1800); await shot('garage-ranger'); await say('garage');
  const small = await p.evaluate(() => [...document.querySelectorAll('#hangar button')].filter(e=>e.offsetWidth).map(e=>[e.id||e.textContent||e.title,Math.round(e.offsetWidth),Math.round(e.offsetHeight)]).filter(([,w,h])=>w<44||h<44));
  console.log(n,'small targets',JSON.stringify(small));
  if (n==='desktop') await p.keyboard.press('ArrowRight'); else await p.click('#hangar-next');
  await wait(1800); await say('next'); await shot('garage-pa18');
  await p.click('#garage-fly'); await wait(2500);
  console.log(n,'flying', await p.isVisible('#hud-strip'), await p.textContent('#pause'));
  await p.click('#menu-open'); await p.click('#menu-change-aircraft'); await wait(1500); await say('from flight');
  await p.click('#hangar-prev'); await wait(1000);
  for (const t of (process.env.SIM_PARTS ?? 'Balsa,Nitro').split(',')) { await p.getByRole('button',{name:t,exact:true}).click(); await wait(300); }
  await wait(1500); await say('parts'); await shot('garage-parts');
  if (n!=='desktop') { await p.evaluate(()=>{document.querySelector('#garage-shop').scrollTop=9999}); await wait(500); await shot('garage-parts-end'); }
  await p.click('#garage-fly'); await wait(3500); await shot('flight-parts');
  console.log(n,'flying again', await p.isVisible('#hud-strip'), await p.textContent('#pause'), await p.textContent('#hud-aircraft'));
  await p.click('#menu-open'); await p.click('#menu-home'); await wait(2500); await shot('start-parts');
  console.log(n,'home', await p.isVisible('#home'));
  await p.click('#home-taller'); await wait(1000);
  for (const [k,name] of [[2,'extra'],[1,'j3'],[1,'t28']]) { for (let i=0;i<k;i++) { await p.click('#hangar-next'); await wait(500); } await wait(1500); await shot('garage-'+name); await say(name); }
  await p.click('#garage-inspect'); await wait(1500); await shot('inspect-t28');
  await p.click('#projection'); await wait(1200); await shot('inspect-cotas');
  await p.click('#test-controls'); await wait(1200); await shot('inspect-mandos');
  if (n==='desktop') { await p.focus('#test-aileron'); await p.keyboard.press('ArrowRight'); console.log('slider keeps arrows', await p.inputValue('#test-aileron'), await p.textContent('#hangar-name'));
    await p.keyboard.press('Escape'); await wait(400); console.log('shop back', await p.isVisible('#garage-shop'));
    await p.keyboard.press('Escape'); } else await p.click('#leave-hangar');
  await wait(2000); await shot('start-t28');
  console.log(n,'home focus', await p.evaluate(()=>document.activeElement.id));
  if (n==='portrait') { await p.evaluate(()=>{document.querySelector('#home .board').scrollTop=160}); await wait(700); await shot('start-scrolled'); }
  await p.context().close();
}
console.log('ERRORS', errors); await b.close();
