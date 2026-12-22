import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { localDB } from './local-db.mjs';
import { handle } from './server.mjs';

const db = localDB();
const page = readFileSync('dist/Simulador-RC-Plus.html','utf8').replace('<head>', '<head><meta name="flight-server" content="enabled">');
const port = Number(process.env.PORT || 5194);
createServer(async (req,res) => {
  try {
    let body = '';
    req.setEncoding('utf8');
    for await (const part of req) {
      body += part;
      if (body.length > 2048) return res.writeHead(413).end();
    }
    const request = new Request('http://localhost'+ req.url,{method:req.method,headers:req.headers,body:body || undefined});
    const response = await handle(request,db,page);
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(await response.text());
  } catch (e) {
    console.error(e);
    res.writeHead(500).end();
  }
}).listen(port,process.env.HOST || '127.0.0.1',()=>console.log('Simulador RC Plus · http://localhost:'+port));
