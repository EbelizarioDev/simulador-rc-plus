import { readFile, mkdir, writeFile } from 'node:fs/promises';
const page = (await readFile('dist/Simulador-RC-Plus.html','utf8')).replace('<head>', '<head><meta name="flight-server" content="enabled">');
// One file: the modules the server imports go before it, and its own imports out.
const api = (await Promise.all(['multiplayer/collisions.mjs','multiplayer/looks.mjs','multiplayer/server.mjs']
  .map(path => readFile(path,'utf8')))).join('\n').replace(/^import .* from '\.\/[a-z]+\.mjs';$/gm,'');
await mkdir('dist/server',{recursive:true});
await writeFile('dist/server/index.js', api.replaceAll('export ', '') + '\nconst page = ' + JSON.stringify(page) +
  ';\nexport default { fetch(request, env) { return handle(request,env.DB,page); } };\n');
