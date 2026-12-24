import { chromium } from '/home/sistemasdev/repos/corp-knowledge-base/node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core/index.mjs';
import { homedir } from 'node:os'; import { readFileSync } from 'node:fs';
const exe = homedir() + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const html = readFileSync('build/revision/aviones/Simulador-RC-Plus.html','utf8').replace('<head>','<head><meta name="flight-server" content="1">');
const b = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errs=[];
for (const [n,w,h,t] of [['phone-portrait',390,844,true],['phone-landscape',844,390,true],['desktop',1280,800,false]]) {
  const p = await (await b.newContext({viewport:{width:w,height:h},hasTouch:t,isMobile:t})).newPage(); p.setDefaultTimeout(90000);
  p.on('pageerror',e=>errs.push(n+' '+e.message));
  let slow=false, late=0; const calls=[];
  await p.route('http://sim.test/**', async r => {
    if (!r.request().url().includes('/api/flight')) return r.fulfill({contentType:'text/html',body:html});
    if (r.request().method()==='GET') return r.fulfill({json:[]});
    const d=JSON.parse(r.request().postData()); calls.push(d.action);
    const room={room:'ABCDEFGH',title:'Prueba',field:'valley',listed:false,seat:2,token:'t',serverNow:0,pilots:[{seat:2,name:'Yo',color:0,pose:null,radio:null}]};
    if (d.action==='sync' && slow) { await new Promise(f=>setTimeout(f,2500)); late++; }
    await r.fulfill({json:room}).catch(()=>{});
  });
  await p.goto('http://sim.test/'); await p.waitForTimeout(3000);
  await p.screenshot({path:`build/diseno/t2/start-${n}.png`});
  if (n!=='phone-landscape') {
    const field=await p.evaluate(()=>document.querySelector('#room-field').options[0].value);
    await p.click('#online-mode'); await p.click('#new-room'); 
    await p.click('#create-room button[type=submit], #create-room button:not(.cancel)');
    await p.waitForSelector('#ready:not([hidden])'); 
    await p.click('#devices button'); await p.waitForTimeout(1500); slow=true; await p.waitForTimeout(1500);
    console.log(n,'in room; squad visible',await p.isVisible('#squad'), await p.isVisible('#inflight'));
    await p.click('#menu-open'); await p.getByRole('button',{name:'Volver al inicio'}).click();
    await p.waitForTimeout(5000);
    console.log(n,'home',await p.isVisible('#home'),'squad',await p.isVisible('#squad'),'late',late,'left',calls.includes('leave'),'last',calls.slice(-3),'url',p.url());
    await p.click('#online-mode'); await p.waitForTimeout(400); console.log(n,'directory again',await p.isVisible('#directory')); await p.click('#solo-mode');
  }
  await p.click('#home-free-flight'); await p.waitForTimeout(1500); console.log(n,'flight',await p.isVisible('#inflight'));
  await p.screenshot({path:`build/diseno/t2/flight-${n}.png`});
}
console.log('errors',errs); await b.close();
