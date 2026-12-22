import { readFile, mkdir, writeFile } from 'node:fs/promises';
const page = (await readFile('dist/Simulador-RC-Plus.html','utf8')).replace('<head>', '<head><meta name="flight-server" content="enabled">');
const api = (await readFile('multiplayer/collisions.mjs','utf8')) + '\n' +
  (await readFile('multiplayer/server.mjs','utf8')).replace("import { collision } from './collisions.mjs';",'');
await mkdir('dist/server',{recursive:true});
await writeFile('dist/server/index.js', api.replaceAll('export ', '') + '\nconst page = ' + JSON.stringify(page) +
  ';\nexport default { fetch(request, env) { return handle(request,env.DB,page); } };\n');
