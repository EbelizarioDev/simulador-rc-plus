import { chromium } from '/home/sistemasdev/repos/corp-knowledge-base/node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core/index.mjs';
import { homedir } from 'node:os';
const b = await chromium.launch({ executablePath: homedir()+'/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell' });
for (const [f,w,h] of [['01-pista',1280,800],['02-garaje',1280,800],['03-tablero',1280,800],['04-pista-celular',844,390],['05-garaje-celular',844,390],['06-tablero-celular',844,390]]) {
  const p = await b.newPage({ viewport:{width:w,height:h} });
  p.on('pageerror',e=>console.log(f,e.message));
  await p.goto('file://'+process.cwd()+'/design/inicio-taller-hud/'+f+'.html');
  // 2x2 contact sheet
  const shots=[];
  for (const s of ['inicio','actividades','taller','vuelo']) { await p.evaluate(s=>go(s),s); await p.waitForTimeout(150); shots.push((await p.screenshot({type:'jpeg',quality:80})).toString('base64'));
    const o=await p.evaluate(()=>{const s=document.body.dataset.screen;return [...document.querySelectorAll('.'+s+' button')].filter(e=>e.offsetParent&&!e.closest('.menu')).filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.right>innerWidth+1||r.left<-1||e.scrollWidth>e.clientWidth+2)}).map(e=>e.textContent.trim().slice(0,30))}); if(o.length)console.log(f,s,'overflow',o); }
  const q=await b.newPage({viewport:{width:w<900?1688:1600,height:w<900?780:1000}});
  await q.setContent('<body style="margin:0;display:grid;grid-template-columns:1fr 1fr">'+shots.map(x=>`<img style="width:100%" src="data:image/jpeg;base64,${x}">`).join(''));
  await q.screenshot({path:`build/diseno/sheet-${f}.png`}); await q.close(); await p.close();
}
await b.close();
