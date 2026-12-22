import { collision } from './collisions.mjs';
// Both the Worker and the local server run these statements in one transaction per exchange.
const reply = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (error, status = 400) => reply({error}, status);
const codePattern = /^[A-Z2-9]{8}$/;
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const code = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), n => alphabet[n % 32]).join('');
const validName = (s, max) => typeof s === 'string' && s.trim() && s.length <= max && /^[\p{L}\p{N} ._\-]+$/u.test(s);
const validPose = p => Array.isArray(p) && p.length === 13 && [0,1].includes(p[11]) && Number.isInteger(p[12]) && p.every(v => Number.isFinite(v) && Math.abs(v) < 100000)
  && Math.abs(Math.hypot(...p.slice(3,7))-1) < .01 && p[7] >= 0 && p[7] <= 1;

export async function exchange(req, db, now = Date.now()) {
  const cutoff = now - 30000;
  const sql = (query, ...args) => db.prepare(query).bind(...args);
  if (req.method === 'GET') {
    const result = await sql(`SELECT room,title,field,count(*) AS total FROM pilots
      WHERE listed=1 AND seen>? GROUP BY room ORDER BY max(seen) DESC LIMIT 100`, cutoff).all();
    return reply(result.results);
  }
  if (req.method !== 'POST' || !req.headers.get('content-type')?.startsWith('application/json')
      || req.headers.get('sec-fetch-site') === 'cross-site') return fail('Solicitud no válida', 403);
  if (Number(req.headers.get('content-length')) > 2048) return fail('Solicitud demasiado larga');
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return fail('Faltan datos');
  const { action, token, title, field, color, name, pose, radio } = body;
  const creating = action === 'create';
  const joining = creating || action === 'join';
  const room = creating ? code() : body.room;
  if (typeof room !== 'string' || !codePattern.test(room)) return fail('El código debe tener 8 caracteres.');
  const key = joining ? crypto.randomUUID() : token;
  if (typeof key !== 'string' || key.length !== 36) return fail('Sesión no válida', 403);
  if (action === 'leave') {
    await sql('DELETE FROM pilots WHERE room=? AND token=?',room,key).run();
    return reply({ok:true});
  }
  const statements = [];
  if (joining) {
    if (!validName(name,16)) return fail('Usa letras, números, espacios, puntos o guiones en tu nombre.');
    if (!Number.isInteger(color) || color < 0 || color > 7) return fail('Elige un color.');
    statements.push(sql('DELETE FROM pilots WHERE seen<=?',cutoff));
    if (creating) {
      if (!validName(title,30) || !['club','mesa','guamuchil'].includes(field)) return fail('Revisa el nombre y el campo de la sala.');
      statements.push(sql(`INSERT INTO pilots(token,room,title,field,listed,name,color,seat,seen)
        SELECT ?,?,?,?,?,?,?,1,? WHERE NOT EXISTS (SELECT 1 FROM pilots WHERE room=?)`,
        key,room,title.trim(),field,body.listed === true ? 1 : 0,name.trim(),color,now,room));
    } else {
      // Pick a free seat and paint atomically. Prefer the requested paint, even after a departure.
      statements.push(sql(`WITH slots(n) AS (VALUES(0),(1),(2),(3),(4),(5),(6),(7)),
        occupied AS (SELECT * FROM pilots WHERE room=?),
        free AS (SELECT n+1 seat FROM slots WHERE n+1 NOT IN (SELECT seat FROM occupied) ORDER BY n LIMIT 1),
        paint AS (SELECT n color FROM slots WHERE n NOT IN (SELECT color FROM occupied) ORDER BY n<>?,n LIMIT 1)
        INSERT INTO pilots(token,room,title,field,listed,name,color,seat,seen)
        SELECT ?,room,title,field,listed,?,paint.color,free.seat,? FROM occupied,paint,free LIMIT 1`,
        room,color,key,name.trim(),now));
    }
  } else if (action === 'sync') {
    if (pose !== null && !validPose(pose)) return fail('Posición no válida.');
    const message = Number.isInteger(radio) && radio >= 0 && radio < 4 ? radio : null;
    statements.push(sql(`UPDATE pilots SET before=seen, previous=pose, seen=?,
        hit=CASE WHEN json_extract(hit,'$[12]')=? THEN hit ELSE NULL END, pose=?, radio=coalesce(?,radio),
        sent=CASE WHEN ? IS NULL THEN sent ELSE ? END
        WHERE token=? AND room=? AND seen>?`,now,pose?.[12] ?? null,pose && JSON.stringify(pose),message,message,now,key,room,cutoff));
  } else return fail('Acción no válida.');
  statements.push(sql(`SELECT name,seat,color,pose,previous,before,hit,seen,radio,sent,token=? AS me,title,field,listed
    FROM pilots WHERE room=? AND seen>? ORDER BY seat`,key,room,cutoff));
  const rows = (await db.batch(statements)).at(-1).results;
  const me = rows.find(row => row.me);
  if (!me) {
    if (creating) return fail('Vuelve a crear la sala.',409);
    if (joining && rows.length) return fail('La sala está llena.',409);
    return fail('La sesión terminó o la sala ya no existe.',410);
  }
  for (const row of rows) {
    row.pose = JSON.parse(row.pose);
    row.previous = JSON.parse(row.previous);
    row.hit = JSON.parse(row.hit);
  }
  if (action === 'sync') {
    for (const other of rows) {
      if (other === me) continue;
      const hits = collision(me,other);
      if (!hits) continue;
      // Recheck both sessions atomically. Neither an old packet nor a simultaneous hit
      // can destroy a newly reset plane. Both seats receive the same collision event.
      const result = await sql(`UPDATE pilots SET hit=CASE seat WHEN ? THEN ? ELSE ? END
        WHERE room=? AND seat IN (?,?) AND (SELECT count(*) FROM pilots WHERE room=? AND hit IS NULL
        AND ((seat=? AND seen=?) OR (seat=? AND seen=?)))=2 RETURNING seat`,
        me.seat,JSON.stringify(hits[0]),JSON.stringify(hits[1]),room,me.seat,other.seat,
        room,me.seat,me.seen,other.seat,other.seen).all();
      if (result.results.length===2) {
        [me.hit,other.hit]=hits;
        break;
      }
    }
  }
  return reply({room, title:me.title, field:me.field, listed:!!me.listed, seat:me.seat,
    ...(joining ? {token:key} : {}),
    pilots:rows.map(({name,seat,color,pose,hit,seen,radio,sent}) =>
      ({name,seat,color,pose:hit || pose, seen, radio:sent && now-sent < 5000 ? radio : null}))});
}

export function handle(request, db, page) {
  const path = new URL(request.url).pathname;
  if (path === '/api/flight') return exchange(request,db);
  if (path !== '/') return new Response('No encontrado',{status:404});
  return new Response(page, {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}});
}
