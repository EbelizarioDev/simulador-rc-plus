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
