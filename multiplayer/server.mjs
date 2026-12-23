import { AIRCRAFT_SHAPES, DEFAULT_AIRCRAFT, LOST_PARTS, collision } from './collisions.mjs';
import { isLook } from './looks.mjs';
// Both the Worker and the local server run these statements in one transaction per exchange.
const reply = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (error, status = 400) => reply({error}, status);
const codePattern = /^[A-Z2-9]{8}$/;
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const code = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), n => alphabet[n % 32]).join('');
const validName = (s, max) => typeof s === 'string' && s.trim() && s.length <= max && /^[\p{L}\p{N} ._\-]+$/u.test(s);
// Thirteen numbers, and two more for an aircraft with a gear that folds or several decorations: where the
// legs are, 1 down and 0 up, and which decoration. They travel in the stored pose, so no column holds them.
const validFittings = p => p.length === 13 || p.length === 15 && p[13] >= 0 && p[13] <= 1 && Number.isInteger(p[14]) && p[14] >= 0 && p[14] < 16;
const validPose = p => Array.isArray(p) && validFittings(p) && [0,1].includes(p[11]) && Number.isInteger(p[12]) && p.every(v => Number.isFinite(v) && Math.abs(v) < 100000)
  && Math.abs(Math.hypot(...p.slice(3,7))-1) < .01 && p[7] >= 0 && p[7] <= 1;
const validAircraft = id => typeof id === 'string' && Object.hasOwn(AIRCRAFT_SHAPES,id);
const validLost = mask => Number.isInteger(mask) && mask >= 0 && mask < 1<<LOST_PARTS.length;
const validReason = reason => typeof reason === 'string' && /^[\p{L} ]{1,24}$/u.test(reason);

export const RACE_LAPS = 3;
export const RACE_COUNTDOWN_MS = 5000;
export const RACE_TIMEOUT_MS = 5 * 60 * 1000;
export const RACE_MIN_LAP_MS = 3000;

const idleRace = () => ({ status: 'idle', startAt: 0, laps: RACE_LAPS, results: [] });
const terminal = result => result && (result.status === 'finished' || result.status === 'dnf');
const statusRank = { finished: 0, racing: 1, dnf: 2 };
function rankResults(results) {
  return [...results].sort((a, b) => {
    if (statusRank[a.status] !== statusRank[b.status]) return statusRank[a.status] - statusRank[b.status];
    if (a.status === 'finished') {
      return (a.timeMs - b.timeMs) || (b.laps - a.laps) || (a.seat - b.seat);
    }
    return (b.laps - a.laps) || (a.seat - b.seat);
  });
}
const parseRace = row => row
  ? { status: row.status, startAt: row.start_at, laps: row.laps, results: JSON.parse(row.results) }
  : idleRace();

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
  // A page from before these fields flies the Ranger 1220, keeps every piece and has the first pilot's look.
  const { aircraft = DEFAULT_AIRCRAFT, lost = 0, look = 0 } = body;
  const creating = action === 'create';
  const joining = creating || action === 'join';
  const room = creating ? code() : body.room;
  if (typeof room !== 'string' || !codePattern.test(room)) return fail('El código debe tener 8 caracteres.');
  const key = joining ? crypto.randomUUID() : token;
  if (typeof key !== 'string' || key.length !== 36) return fail('Sesión no válida', 403);

  const loadRace = async () => {
    const row = (await sql('SELECT status,start_at,laps,results FROM races WHERE room=?', room).all()).results[0];
    return parseRace(row);
  };
  const saveRace = async race => {
    race.results = rankResults(race.results);
    await sql(`INSERT INTO races(room,status,start_at,laps,results,updated) VALUES(?,?,?,?,?,?)
      ON CONFLICT(room) DO UPDATE SET status=excluded.status,start_at=excluded.start_at,
      laps=excluded.laps,results=excluded.results,updated=excluded.updated`,
      room, race.status, race.startAt, race.laps, JSON.stringify(race.results), now).run();
  };
  const activePilots = async () => (await sql(
    'SELECT name,seat,color FROM pilots WHERE room=? AND seen>? ORDER BY seat', room, cutoff).all()).results;
  const progressLaps = (race, seat) => race.results.find(result => result.seat === seat)?.laps ?? 0;
  const putResult = (race, entry) => {
    const index = race.results.findIndex(result => result.seat === entry.seat);
    if (index >= 0) race.results[index] = entry;
    else race.results.push(entry);
  };
  const settleRace = async (race, forceSave = false) => {
    let changed = forceSave;
    if (race.status === 'countdown' && now >= race.startAt) {
      race.status = 'racing';
      changed = true;
    }
    if (race.status === 'racing') {
      const pilots = await activePilots();
      if (now - race.startAt >= RACE_TIMEOUT_MS) {
        for (const pilot of pilots) {
          if (race.results.some(result => result.seat === pilot.seat && terminal(result))) continue;
          putResult(race, {
            seat: pilot.seat, name: pilot.name, color: pilot.color,
            laps: progressLaps(race, pilot.seat), timeMs: null, status: 'dnf', reason: 'tiempo',
          });
          changed = true;
        }
        race.status = 'finished';
        changed = true;
      } else if (!pilots.length || pilots.every(pilot =>
        race.results.some(result => result.seat === pilot.seat && terminal(result)))) {
        race.status = 'finished';
        changed = true;
      }
    }
    if (changed) await saveRace(race);
    return race;
  };
  const currentRace = async () => {
    const race = await loadRace();
    if (race.status === 'idle') return race;
    return settleRace(race);
  };
  const roomQuery = () => sql(`SELECT name,seat,color,pose,previous,before,hit,seen,radio,sent,aircraft,lost,look,token=? AS me,title,field,listed
    FROM pilots WHERE room=? AND seen>? ORDER BY seat`, key, room, cutoff);
  const parseRows = rows => {
    for (const row of rows) {
      row.pose = JSON.parse(row.pose);
      row.previous = JSON.parse(row.previous);
      row.hit = JSON.parse(row.hit);
    }
    return rows;
  };
  const pilotsOf = rows => rows.map(({name,seat,color,pose,hit,seen,radio,sent,aircraft,lost,look}) =>
    ({name,seat,color,aircraft,lost,look,pose:hit || pose, seen, radio:sent && now-sent < 5000 ? radio : null}));

  if (action === 'leave') {
    const leaving = (await sql('SELECT name,seat,color FROM pilots WHERE room=? AND token=?', room, key).all()).results[0];
    const race = await loadRace();
    if (leaving && (race.status === 'countdown' || race.status === 'racing')) {
      const existing = race.results.find(result => result.seat === leaving.seat);
      if (!terminal(existing)) {
        putResult(race, {
          seat: leaving.seat, name: existing?.name ?? leaving.name, color: existing?.color ?? leaving.color,
          laps: existing?.laps ?? 0, timeMs: null, status: 'dnf', reason: 'abandono',
        });
        await saveRace(race);
      }
    }
    await sql('DELETE FROM pilots WHERE room=? AND token=?',room,key).run();
    if (race.status === 'racing') await settleRace(race);
    return reply({ok:true});
  }

  if (action === 'race-start' || action === 'race-report') {
    const member = (await sql('SELECT name,seat,color FROM pilots WHERE room=? AND token=? AND seen>?',
      room, key, cutoff).all()).results[0];
    if (!member) return fail('La sesión terminó o la sala ya no existe.', 410);
    const race = await loadRace();
    if (action === 'race-start') {
      if (race.status !== 'idle') await settleRace(race);
      if (race.status === 'countdown' || race.status === 'racing') {
        return fail('La carrera ya está en marcha.', 409);
      }
      const next = { status: 'countdown', startAt: now + RACE_COUNTDOWN_MS, laps: RACE_LAPS, results: [] };
      await saveRace(next);
      const rows = parseRows((await roomQuery().all()).results);
      const me = rows.find(row => row.me);
      return reply({room, title:me.title, field:me.field, listed:!!me.listed, seat:me.seat,
        pilots:pilotsOf(rows), serverNow:now, race:next});
    }
    if (race.status === 'idle') return fail('No hay carrera en marcha.', 409);
    if (race.status === 'finished') return fail('La carrera terminó.', 409);
    if (race.status === 'countdown' && now < race.startAt) return fail('La carrera aún no empieza.', 409);
    if (now - race.startAt >= RACE_TIMEOUT_MS) return fail('La carrera terminó.', 409);
    const { kind, laps, timeMs, reason } = body;
    if (!['lap','finish','dnf'].includes(kind) || !Number.isInteger(laps) || laps < 0 || laps > race.laps) {
      return fail('Reporte no válido.');
    }
    if (kind !== 'dnf' && (typeof timeMs !== 'number' || !Number.isFinite(timeMs))) {
      return fail('Tiempo no válido.');
    }
    if (kind === 'dnf' && reason !== undefined && !validReason(reason)) {
      return fail('Reporte no válido.');
    }
    const existing = race.results.find(result => result.seat === member.seat);
    if (terminal(existing)) return fail('Reporte fuera de orden.', 409);
    const previousLaps = existing?.laps ?? 0;
    const previousTime = existing?.timeMs;
    const entry = {
      seat: member.seat, name: existing?.name ?? member.name, color: existing?.color ?? member.color,
    };
    if (kind === 'lap') {
      if (laps < 1 || laps >= race.laps) return fail('Reporte no válido.');
      if (laps <= previousLaps) return fail('Las vueltas deben avanzar.');
      if (timeMs < laps * RACE_MIN_LAP_MS || (previousTime != null && timeMs <= previousTime)) {
        return fail('Tiempo no válido.');
      }
      putResult(race, { ...entry, laps, timeMs, status: 'racing' });
    } else if (kind === 'finish') {
      if (laps !== race.laps) return fail('Reporte no válido.');
      if (laps <= previousLaps) return fail('Las vueltas deben avanzar.');
      if (timeMs < race.laps * RACE_MIN_LAP_MS || (previousTime != null && timeMs <= previousTime)) {
        return fail('Tiempo no válido.');
      }
      putResult(race, { ...entry, laps, timeMs, status: 'finished' });
    } else {
      if (laps < previousLaps) return fail('Las vueltas deben avanzar.');
      putResult(race, { ...entry, laps, timeMs: null, status: 'dnf', reason: reason ?? 'impacto' });
    }
    if (race.status === 'countdown') race.status = 'racing';
    await settleRace(race, true);
    const rows = parseRows((await roomQuery().all()).results);
    const me = rows.find(row => row.me);
    return reply({room, title:me.title, field:me.field, listed:!!me.listed, seat:me.seat,
      pilots:pilotsOf(rows), serverNow:now, race});
  }

  const statements = [];
  if (joining) {
    if (!validName(name,16)) return fail('Usa letras, números, espacios, puntos o guiones en tu nombre.');
    if (!Number.isInteger(color) || color < 0 || color > 7) return fail('Elige un color.');
    if (!validAircraft(aircraft)) return fail('Elige un avión de la lista.');
    if (!isLook(look)) return fail('Elige un aspecto de la lista.');
    statements.push(sql('DELETE FROM pilots WHERE seen<=?',cutoff));
    if (creating) {
      if (!validName(title,30) || !['club','mesa','guamuchil'].includes(field)) return fail('Revisa el nombre y el campo de la sala.');
      statements.push(sql(`INSERT INTO pilots(token,room,title,field,listed,name,color,aircraft,look,seat,seen)
        SELECT ?,?,?,?,?,?,?,?,?,1,? WHERE NOT EXISTS (SELECT 1 FROM pilots WHERE room=?)`,
        key,room,title.trim(),field,body.listed === true ? 1 : 0,name.trim(),color,aircraft,look,now,room));
    } else {
      // Pick a free seat and paint atomically. Prefer the requested paint, even after a departure.
      statements.push(sql(`WITH slots(n) AS (VALUES(0),(1),(2),(3),(4),(5),(6),(7)),
        occupied AS (SELECT * FROM pilots WHERE room=?),
        free AS (SELECT n+1 seat FROM slots WHERE n+1 NOT IN (SELECT seat FROM occupied) ORDER BY n LIMIT 1),
        paint AS (SELECT n color FROM slots WHERE n NOT IN (SELECT color FROM occupied) ORDER BY n<>?,n LIMIT 1)
        INSERT INTO pilots(token,room,title,field,listed,name,color,aircraft,look,seat,seen)
        SELECT ?,room,title,field,listed,?,paint.color,?,?,free.seat,? FROM occupied,paint,free LIMIT 1`,
        room,color,key,name.trim(),aircraft,look,now));
    }
  } else if (action === 'sync') {
    if (pose !== null && !validPose(pose)) return fail('Posición no válida.');
    if (!validLost(lost)) return fail('Piezas no válidas.');
    const message = Number.isInteger(radio) && radio >= 0 && radio < 4 ? radio : null;
    statements.push(sql(`UPDATE pilots SET before=seen, previous=pose, seen=?,
        hit=CASE WHEN json_extract(hit,'$[12]')=? THEN hit ELSE NULL END, pose=?, lost=?, radio=coalesce(?,radio),
        sent=CASE WHEN ? IS NULL THEN sent ELSE ? END
        WHERE token=? AND room=? AND seen>?`,now,pose?.[12] ?? null,pose && JSON.stringify(pose),lost,message,message,now,key,room,cutoff));
  } else return fail('Acción no válida.');
  statements.push(roomQuery());
  const rows = parseRows((await db.batch(statements)).at(-1).results);
  const me = rows.find(row => row.me);
  if (!me) {
    if (creating) return fail('Vuelve a crear la sala.',409);
    if (joining && rows.length) return fail('La sala está llena.',409);
    return fail('La sesión terminó o la sala ya no existe.',410);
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
  const race = await currentRace();
  return reply({room, title:me.title, field:me.field, listed:!!me.listed, seat:me.seat,
    ...(joining ? {token:key} : {}),
    pilots:pilotsOf(rows), serverNow:now, race});
}

export function handle(request, db, page) {
  const path = new URL(request.url).pathname;
  if (path === '/api/flight') return exchange(request,db);
  if (path !== '/') return new Response('No encontrado',{status:404});
  return new Response(page, {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}});
}
