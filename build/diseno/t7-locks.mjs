import { chromium } from '/home/sistemasdev/repos/corp-knowledge-base/node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core/index.mjs';
import { homedir } from 'node:os'; import { readFileSync } from 'node:fs';
const exe = homedir() + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const html = readFileSync('build/revision/aviones/Simulador-RC-Plus.html','utf8').replace('<head>','<head><meta name="flight-server" content="1">');
const b = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errs=[];
for (const [n,w,h,t] of [['desktop',1280,800,false],['landscape',844,390,true],['portrait',390,844,true]]) {
  const p = await (await b.newContext({viewport:{width:w,height:h},hasTouch:t,isMobile:t})).newPage(); p.setDefaultTimeout(60000);
  p.on('pageerror',e=>errs.push(n+' '+e.stack)); const calls=[];
  await p.route('http://sim.test/**', async r => {
    if (!r.request().url().includes('/api/flight')) return r.fulfill({contentType:'text/html',body:html});
    if (r.request().method()==='GET') return r.fulfill({json:[]});
    const d=JSON.parse(r.request().postData()); calls.push(d.action+(d.color??''));
    await r.fulfill({json:{room:'ABCDEFGH',title:'Prueba',field:'club',listed:false,seat:2,token:'t',serverNow:0,pilots:[{seat:2,name:'Yo',color:0,pose:null,radio:null}]}}).catch(()=>{});
  });
  const wait=ms=>p.waitForTimeout(ms), tap=s=>p.evaluate(s=>document.querySelector(s).click(),s);
  const press = t => p.evaluate(t => [...document.querySelectorAll('#selector button')].find(x=>x.textContent===t).click(), t);
  const own = async l => { await tap('#home-taller'); await wait(500); console.log(n,l,'|',await p.$$eval('#selector [aria-pressed=true]',x=>x.map(y=>y.textContent).join(',')),'|',await p.textContent('#menu-paint strong')); await tap('#leave-hangar'); await wait(300); };
  await p.goto('http://sim.test/'); await wait(2500);
  await tap('#home-taller'); await wait(400); for (const x of ['1800 mm','Balsa','Nitro']) await press(x); await tap('#menu-paint button:nth-of-type(5)'); await tap('#leave-hangar'); await wait(300); await own('chosen');
  // Lobby opened and closed.
  await p.click('#online-mode'); await wait(400); console.log(n,'lobby shows',await p.textContent('#preview-name')); await p.click('#solo-mode'); await wait(300); await own('lobby closed');
  // Room, left by its own button.
  await p.click('#online-mode'); await p.click('#new-room'); await p.click('#create-room button.primary'); await p.waitForSelector('#ready:not([hidden])'); await p.click('#devices button'); await wait(1200);
  console.log(n,'room',await p.textContent('#preview-name'),'fuel hidden',await p.isHidden('#tank'),'flooding locked',await p.isDisabled('#nitro-flooding'),calls.filter(c=>/create/.test(c)));
  await tap('#squad'); await wait(200); await tap('#leave'); await wait(900); console.log(n,'left: home',await p.isVisible('#home'),'lobby',await p.isVisible('#lobbies'),calls.includes('leave')); await own('after room');
  // Room, left from the ready screen.
  await p.click('#online-mode'); await p.click('#new-room'); await p.click('#create-room button.primary'); await p.waitForSelector('#ready:not([hidden])'); await tap('#leave'); await wait(600); console.log(n,'left ready: home',await p.isVisible('#home')); await own('after ready');
  // School with a demonstration taken over.
  await tap('[data-home-activities=training]'); await wait(200); await tap('[data-activity=school]'); await wait(600); console.log(n,'school',await p.textContent('#preview-name'),await p.isDisabled('#nitro-flooding')); await tap('#demo-loop'); await wait(1200); await tap('#restore'); await wait(500); await tap('#menu-open'); await tap('#menu-home'); await wait(500); await own('after school');
  // Lesson from the pilot's own flight.
  await p.click('#home-free-flight'); await wait(600); await tap('#lesson-list button'); await tap('#lesson-start'); await wait(600); console.log(n,'lesson',await p.isVisible('#attempt'),await p.textContent('#preview-name'),'garage disabled',await p.isDisabled('#open-garage')); await tap('#menu-open'); await tap('#menu-home'); await wait(600); await own('after lesson');
  await p.context().close();
}
console.log('ERRORS',errs); await b.close();
