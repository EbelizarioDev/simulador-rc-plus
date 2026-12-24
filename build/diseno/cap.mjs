import { chromium } from '/home/sistemasdev/repos/corp-knowledge-base/node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core/index.mjs';
import { homedir } from 'node:os';
const exe=homedir()+'/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const b = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const url='file://'+process.cwd()+'/dist/Simulador-RC-Plus.html';
const hide='body *{visibility:hidden!important} #view{visibility:visible!important}';
const [,, mode] = process.argv;
const p = await b.newPage({ viewport: mode==='phone'?{width:844,height:390}:{width:1280,height:800} });
p.setDefaultTimeout(110000);
await p.goto(url); await p.waitForTimeout(1500);
const cycle=()=>p.evaluate(()=>document.getElementById('preview-aircraft').click());
const name=()=>p.textContent('#preview-name');
const shot=async n=>{ const s=await p.addStyleTag({content:hide}); await p.waitForTimeout(500); await p.screenshot({path:`build/diseno/${n}.jpg`,type:'jpeg',quality:72}); await s.evaluate(e=>e.remove()); };
if(mode==='hangar'){
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  const ids=await p.evaluate(()=>[...document.querySelectorAll('#hangar-views button')].length); console.log('views',ids);
  await p.keyboard.press('h'); await p.waitForTimeout(1500);
  console.log(await p.textContent('#hangar-name'), '|', await p.textContent('#hangar-info')); await shot('hangar-ranger');
  await b.close();
} else {
  const want=process.argv[3]; if(want) for(let i=0;i<8&&!(await name()).includes(want);i++){await cycle();await p.waitForTimeout(600);}
  console.log(await name());
  if(mode==='start') await shot('start-'+process.argv[4]);
  if(mode==='one'){ await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.keyboard.press('h'); await p.waitForTimeout(1500); console.log(await p.textContent('#hangar-info')); await shot('hangar-'+process.argv[4]); }
  if(mode==='phone'||mode==='flight'){ await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.evaluate(()=>document.getElementById('cruise').click()); await p.waitForTimeout(1200); await shot(mode); await p.screenshot({path:`build/diseno/${mode}-actual.jpg`,type:'jpeg',quality:72}); }
  await b.close();
}
