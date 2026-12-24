import { chromium } from '/home/sistemasdev/repos/corp-knowledge-base/node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core/index.mjs';
import { homedir } from 'node:os'; import { readFileSync } from 'node:fs';
const exe = homedir() + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const html = readFileSync('build/revision/aviones/Simulador-RC-Plus.html','utf8').replace('<head>','<head><meta name="flight-server" content="1">');
const b = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({viewport:{width:1280,height:800}}); p.setDefaultTimeout(60000);
const errs=[]; p.on('pageerror',e=>errs.push(e.message));
await p.route('http://sim.test/**', async r => {
  if (!r.request().url().includes('/api/flight')) return r.fulfill({contentType:'text/html',body:html});
  if (r.request().method()==='GET') return r.fulfill({json:[]});
  await r.fulfill({json:{room:'ABCDEFGH',title:'Prueba',field:'club',listed:false,seat:2,token:'t',serverNow:0,pilots:[{seat:2,name:'Yo',color:0,pose:null,radio:null}]}}).catch(()=>{});
});
const wait=ms=>p.waitForTimeout(ms), vis=s=>p.isVisible(s), name=()=>p.textContent('#hangar-name');
await p.goto('http://sim.test/'); await wait(3000);
await p.click('#home-taller'); await wait(500); await p.keyboard.press('ArrowRight'); await wait(500); await p.keyboard.press('Escape'); await wait(500);
console.log('cub on board', await p.textContent('#preview-name'));
await p.click('#online-mode'); await p.click('#new-room'); await p.click('#create-room button.primary'); await p.waitForSelector('#ready:not([hidden])');
await p.click('#devices button'); await wait(1500);
console.log('room flight', await vis('#inflight'), await p.textContent('#preview-name'));
await p.keyboard.press('m'); await wait(400); console.log('M in room opens?', await vis('#hangar'));
await p.keyboard.press('h'); await wait(800); console.log('H in room opens', await vis('#hangar'), 'arrow disabled', await p.isDisabled('#hangar-next'), 'part disabled', await p.getByRole('button',{name:'Balsa',exact:true}).isDisabled(), 'paint hidden', !(await vis('#menu-paint')));
await p.keyboard.press('ArrowRight'); await wait(300); console.log('still', await name());
await p.click('#garage-fly'); await wait(500); await p.click('#menu-open'); console.log('menu entry disabled', await p.isDisabled('#menu-change-aircraft'));
await p.click('#menu-home'); await wait(800); console.log('home', await vis('#home'));
await p.click('#home-taller'); await wait(500); await p.click('#hangar-next'); await wait(500); console.log('unlocked', await name());
await p.click('#garage-fly'); await wait(1000);
// Unchanged: the flight goes on; Esc leaves it paused.
await p.keyboard.press('t'); await wait(5000); const alt=()=>p.textContent('#speed');
await p.keyboard.press('m'); await wait(500); const before=await alt(); await wait(1500); console.log('speed kept', before, await alt());
await p.keyboard.press('Escape'); await wait(500); console.log('flight', await vis('#inflight'), await p.textContent('#pause'), await alt());
await p.keyboard.press('m'); await wait(400); await p.click('#garage-fly'); await wait(1200); console.log('resumed', await p.textContent('#pause'), await alt());
await p.click('#hud-more-toggle'); await p.click('#open-garage'); await wait(500); console.log('toolbar opens', await vis('#hangar'), 'focus', await p.evaluate(()=>document.activeElement.id));
await p.click('#hangar-next'); await wait(500); await p.click('#garage-fly'); await wait(600); console.log('changed resets', await alt(), await p.textContent('#height'));
// A lesson locks every way in.
await p.click('#hud-more-toggle').catch(()=>{}); if(!(await vis('#toolbar'))) await p.click('#hud-more-toggle');
await p.click('[data-menu=lesson]'); await p.click('#lesson-list button >> nth=0'); await p.click('#lesson-start'); await wait(800);
console.log('lesson', await vis('#attempt'), await p.textContent('#preview-name'), 'toolbar disabled', await p.isDisabled('#open-garage'));
for (const k of ['m','h']) { await p.keyboard.press(k); await wait(300); console.log(k,'opens?', await vis('#hangar')); }
await p.keyboard.press('Escape'); if (!(await vis('#menu-open'))) console.log('no menu'); await p.click('#menu-open'); console.log('menu disabled', await p.isDisabled('#menu-change-aircraft'));
await p.click('#menu-home'); await wait(700); console.log('restored after lesson', await p.textContent('#preview-name'));
console.log('ERRORS', errs); await b.close();
