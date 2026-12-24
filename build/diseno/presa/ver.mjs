import { chromium } from '/home/sistemasdev/repos/corp-knowledge-base/node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core/index.mjs';
import { homedir } from 'node:os';
const b=await chromium.launch({executablePath:homedir()+'/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'});
const p=await b.newPage({viewport:{width:1700,height:1000}});await p.goto('file://'+process.cwd()+'/presa.html');await p.waitForTimeout(800);await p.screenshot({path:'presa.png',fullPage:true});await b.close();
