import test from 'node:test';
import assert from 'node:assert/strict';
import { localDB } from './local-db.mjs';
import { exchange } from './server.mjs';

function setup() {
  const db = localDB();
  return async (payload,time=100000,status=200) => {
    const r = await exchange(new Request('http://local/api/flight',payload ? {
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),
    }:{}),db,time);
    const data = await r.json();
    assert.equal(r.status,status,data.error);
    return data;
  };
}
const create = {action:'create',field:'club',title:'Pista',listed:true,name:'Ana',color:0};
const join = room => ({action:'join',room,name:'Luis',color:0});
const sync = ({token,room},pose) => ({action:'sync',token,room,pose});
const pose = (x,y,z,epoch=1) => [x,y,z,0,0,0,1,0,12,0,0,0,epoch];

test('private rooms are unlisted, survive the creator leaving and expire',async()=>{
  const request = setup();
  const a = await request({...create,listed:false});
  const b = await request(join(a.room));
  assert.deepEqual(await request(),[]);
  assert.equal(b.pilots[1].color,1);
  assert.ok(!JSON.stringify(b).includes(a.token));
  await request({...sync(a,null),action:'leave'});
  assert.equal((await request(sync(b,null))).pilots.length,1);
  await request(join(a.room),131000,410);
});

test('eight unique seats and colors, no token in directory, failed impersonation',async()=>{
  const request = setup();
  const a = await request(create);
  let b;
  for(let i=1;i<8;i++) b=await request(join(a.room));
  assert.equal(new Set(b.pilots.map(p=>p.color)).size,8);
  assert.equal(new Set(b.pilots.map(p=>p.seat)).size,8);
  await request(join(a.room),100001,409);
  await request({...sync(a,null),token:crypto.randomUUID()},100001,410);
  assert.deepEqual(await request(),[{title:create.title,room:a.room,field:'club',total:8}]);
});

for (const z of [-.15,-35]) test('swept contact breaks both aircraft and survives polling at z='+z, async()=>{
  const request = setup();
  const a = await request(create);
  const b = await request(join(a.room));
  await request(sync(a,pose(-3,0,z)),100100);
  await request(sync(b,pose(3,0,z)),100130);
  await request(sync(a,pose(3,0,z)),100400);
  const hit = await request(sync(b,pose(-3,0,z)),100430);
  assert.ok(hit.pilots.every(p=>p.pose[11]===1));
  assert.ok(hit.pilots.every(p=>Math.abs(p.pose[0])<1));
  const later = await request(sync(a,pose(5,0,z)),100510);
  assert.deepEqual(later.pilots[0].pose,hit.pilots[0].pose);
  const reset = await request(sync(a,pose(0,0,-.15,2)),100620);
  assert.equal(reset.pilots[0].pose[11],0);
  assert.equal(reset.pilots[1].pose[11],1);
});

test('separation, reset teleport, invalid poses and radio timeout', async()=>{
  const request = setup();
  const a = await request(create);
  const b = await request(join(a.room));
  await request(sync(a,[]),100012,400);
  await request(sync(a,pose(-3,0,-2)),100100);
  await request(sync(b,pose(0,0,-4)),100110);
  await request({...sync(a,pose(3,0,-2)),radio:0},100200);
  const result = await request(sync(b,pose(0,0,-4)),100220);
  assert.equal(result.pilots[0].radio,0);
  assert.ok(result.pilots.every(p=>!p.pose[11]));
  await request(sync(a,pose(-3,0,-6,2)),100300);
  assert.ok((await request(sync(b,pose(0,0,-4)),100340)).pilots.every(p=>!p.pose[11]));
  assert.equal((await request(sync(b,null),105250)).pilots[0].radio,null);
});

test('slow clients can still collide at a simultaneous endpoint', async()=>{
  const request = setup();
  const a = await request(create);
  const b = await request(join(a.room));
  await request(sync(a,pose(-3,0,-2)),100100);
  await request(sync(b,pose(0,0,-2)),100110);
  await request(sync(a,pose(0,0,-2)),102200);
  const result = await request(sync(b,pose(0,0,-2)),102220);
  assert.ok(result.pilots.every(p=>p.pose[11]===1));
});

const startRace = ({token,room}) => ({action:'race-start',token,room});
const reportRace = ({token,room},kind,laps,timeMs,reason) => ({
  action:'race-report',token,room,kind,laps,...(timeMs===undefined?{}:{timeMs}),...(reason===undefined?{}:{reason}),
});
async function keepAlive(request,clients,from,to,step=20000) {
  for (let time=from+step; time<to; time+=step) {
    for (const client of clients) await request(sync(client,null),time);
  }
}

test('starting a race sets a five second countdown, three laps and empty results', async()=>{
  const request = setup();
  const a = await request(create,100000);
  const b = await request(join(a.room),100000);
  const started = await request(startRace(b),100000);
  assert.equal(started.serverNow,100000);
  assert.deepEqual(started.race,{status:'countdown',startAt:105000,laps:3,results:[]});
  await request(startRace(a),100100,409);
  const racing = await request(sync(a,null),105000);
  assert.equal(racing.race.status,'racing');
  assert.equal(racing.race.startAt,105000);
  await request(startRace(b),105100,409);
});

test('race reports rank finishers by time and leave DNF last until the next race resets them', async()=>{
  const request = setup();
  const a = await request(create,100000);
  const b = await request(join(a.room),100000);
  const c = await request({action:'join',room:a.room,name:'Carla',color:2},100000);
  await request(startRace(a),100000);
  await request(sync(a,null),105000);
  const t = 200000;
  await keepAlive(request,[a,b,c],105000,t-1000);
  await request(sync(a,null),t-1000);
  await request(sync(b,null),t-1000);
  await request(sync(c,null),t-1000);
  await request(reportRace(a,'lap',1,30000),t);
  await request(reportRace(a,'lap',2,60000),t);
  await request(reportRace(b,'lap',1,25000),t);
  await request(reportRace(b,'lap',2,50000),t);
  await request(reportRace(c,'lap',1,40000),t);
  await request(reportRace(c,'dnf',1,undefined,'impacto'),t);
  const during = await request(reportRace(a,'finish',3,90000),t);
  assert.equal(during.race.status,'racing', 'Carla is DNF but Luis is still flying');
  assert.deepEqual(during.race.results.map(r=>[r.name,r.status,r.laps,r.timeMs]),[
    ['Ana','finished',3,90000],
    ['Luis','racing',2,50000],
    ['Carla','dnf',1,null],
  ]);
  const finished = await request(reportRace(b,'finish',3,80000),t);
  assert.equal(finished.race.status,'finished');
  assert.deepEqual(finished.race.results.map(r=>[r.name,r.status,r.timeMs]),[
    ['Luis','finished',80000],
    ['Ana','finished',90000],
    ['Carla','dnf',null],
  ]);
  // Results persist through later polls until a new race starts.
  assert.deepEqual((await request(sync(a,null),t+100)).race.results,finished.race.results);
  const next = await request(startRace(b),t+200);
  assert.equal(next.race.status,'countdown');
  assert.equal(next.race.startAt,t+5200);
  assert.deepEqual(next.race.results,[]);
});

test('invalid race reports are rejected without changing stored race state', async()=>{
  const request = setup();
  const a = await request(create,100000);
  const b = await request(join(a.room),100000);
  await request(startRace(a),100000);
  await request(sync(a,null),105000);
  await request(reportRace(a,'lap',1,30000),106000);
  const before = (await request(sync(b,null),106100)).race;
  const t = 106200;
  await request(reportRace(a,'lap',2,100),t,400); // implausibly fast
  await request(reportRace(a,'lap',2,25000),t,400); // time before the previous lap
  await request(reportRace(a,'lap',1,40000),t,400); // lap count goes backwards
  await request(reportRace(a,'lap',4,120000),t,400); // more laps than the race
  await request(reportRace(a,'finish',2,60000),t,400); // must finish all three laps
  await request(reportRace(a,'lap',2,0),t,400);
  await request(reportRace(a,'bogus',2,60000),t,400);
  await request({action:'race-report',token:crypto.randomUUID(),room:a.room,kind:'lap',laps:1,timeMs:30000},t,410);
  await request(reportRace(a,'dnf',0,undefined,'impacto'),t,400); // laps cannot go backwards
  await request(reportRace(a,'dnf',1,undefined,'bad!'),t,400);
  const after = (await request(sync(b,null),t)).race;
  assert.deepEqual(after,{...before,status:before.status});
});

test('a race times out after five minutes with DNFs for pilots still flying', async()=>{
  const request = setup();
  const a = await request(create,100000);
  const b = await request(join(a.room),100000);
  await request(startRace(a),100000);
  await request(reportRace(a,'lap',1,30000),106000);
  const timeout = 105000 + 5*60*1000;
  await keepAlive(request,[a,b],106000,timeout-1000);
  await request(sync(a,null),timeout-1000);
  await request(sync(b,null),timeout-1000);
  const done = await request(sync(b,null),timeout);
  assert.equal(done.race.status,'finished');
  assert.deepEqual(done.race.results.map(r=>[r.name,r.status,r.laps,r.reason]),[
    ['Ana','dnf',1,'tiempo'],
    ['Luis','dnf',0,'tiempo'],
  ]);
});

test('leaving during a race records a DNF and an old-style client keeps working', async()=>{
  const request = setup();
  const a = await request(create,100000);
  const b = await request(join(a.room),100000);
  // Old-style clients ignore race fields entirely.
  const synced = await request(sync(a,pose(5,0,-18)),100100);
  assert.ok(Array.isArray(synced.pilots));
  assert.equal(synced.race.status,'idle');
  assert.equal(typeof synced.serverNow,'number');
  await request(startRace(a),100200);
  await request(sync(a,null),105300);
  await request(reportRace(a,'lap',1,30000),106000);
  await request({...sync(b,null),action:'leave'},106500);
  const after = await request(sync(a,null),106600);
  assert.deepEqual(after.race.results.map(r=>[r.name,r.status,r.reason]),[
    ['Ana','racing',undefined],
    ['Luis','dnf','abandono'],
  ]);
  assert.equal(after.race.status,'racing');
  const done = await request(reportRace(a,'finish',3,90000),106700);
  assert.equal(done.race.status,'finished');
});
