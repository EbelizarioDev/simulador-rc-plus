import { chromium } from '/home/sistemasdev/repos/corp-knowledge-base/node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core/index.mjs';
import { homedir } from 'node:os';
const exe = homedir() + '/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const b = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({viewport:{width:1280,height:800}}); p.setDefaultTimeout(60000);
p.on('pageerror', e => console.log('ERR', e.stack.slice(0,900)));
await p.goto('file:///home/sistemasdev/repos/simulador-rc-plus/build/revision/aviones/Simulador-RC-Plus.html'); await p.waitForTimeout(3000);
await p.click('#home-free-flight'); await p.waitForTimeout(1500); await p.keyboard.press('m'); await p.waitForTimeout(800);
for (const t of ['Balsa','Nitro','Rueda de cola']) { console.log(t); await p.getByRole('button',{name:t,exact:true}).click(); await p.waitForTimeout(700); await p.screenshot({path:`build/diseno/t4/dbg-${t}.png`}); }
await b.close();
