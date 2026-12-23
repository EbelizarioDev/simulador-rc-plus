import { describe, expect, it } from 'vitest';
import { InstancedMesh, Matrix4, Vector3 } from 'three';
import { AIRCRAFT, AppFlight } from '../../src/app/flight';
import { runwayPosition } from '../../src/app/start-points';
import { initialState } from '../../src/core/simulation';
import { quatFromAxisAngle, vec3 } from '../../src/core/frames';
import { aircraftById, PA18_ID } from '../../src/data/aircraft/registry';
import { airframeDimensions } from '../../src/render/geometry';
import { Fields } from '../../src/render/fields';
import { FieldSurface } from '../../src/render/surface';
import { Sky } from '../../src/render/sky';
import { buildWorld } from '../../src/render/world';
import { parking } from '../../src/render/parking';
import { pitch } from '../../src/render/guamuchil-layout';

const world = buildWorld();
const fields = new Fields(world.scene,new Sky(world),new FieldSurface(world.scene));
const ranger = airframeDimensions(AIRCRAFT);
const cub = airframeDimensions(aircraftById(PA18_ID).aircraft);
const at = (north:number,east:number,height:number,bank=0) => initialState({
  position:vec3(north,east,-height), attitude:quatFromAxisAngle(vec3(1,0,0),bank),
});
function contact(north:number,east:number,height:number) {
  const p=at(north,east,height);
  return fields.obstacles.hit(p,p,ranger);
}

describe('field contacts in the physical step',()=>{
  for (const field of ['club','guamuchil','mesa'] as const) {
    it(field+' keeps all eight starts, the centerline and space between parked vehicles clear',()=>{
      fields.select(field);
      for(let seat=1;seat<=8;seat++) {
        const { east } = runwayPosition(seat);
        expect(contact(0,east,.133)).toBeUndefined();
        if (field!=='guamuchil') {
          for (let x=0;x<=150;x+=5) expect(contact(x,east,.133)).toBeUndefined();
        }
      }
      for (let x=-30;x<=150;x++) expect(contact(x,0,.133)).toBeUndefined();
      const {x,z}=fields.parkingOffset;
      for (const car of parking) {
        const north = x+car.x, east = z+car.z;
        expect(fields.obstacles.hit(at(north,east,2),at(north,east,1.18),ranger)).toBe(car.name);
        expect(contact(north,east,1.9)).toBeUndefined();
      }
      expect(contact(x+45.8,z-18.9,.75)).toBeUndefined();
    });
  }

  it('uses the real trunk and crown transforms and respects the cleared space',()=>{
    fields.select('club');
    for (const name of ['treeTrunks','treeCanopies']) {
      const mesh = world.scene.getObjectByName(name) as InstancedMesh;
      const m = new Matrix4();
      mesh.getMatrixAt(0,m);
      const p = new Vector3().setFromMatrixPosition(m);
      expect(contact(p.x,p.z,p.y || .7)).toBe(name==='treeTrunks'?'Tronco':'Copa de árbol');
      expect(contact(p.x,p.z,50)).toBeUndefined();
    }
    expect(contact(7,-26,1.72)).toBeUndefined();
    expect(contact(7,-26,3.24)).toBe('Cobertizo');
    expect(contact(47,-47,3)).toBe('Hangar');
    expect(contact(-18,-22,2)).toBe('Poste de la manga');
    expect(contact(0,-92,1.05)).toBe('Cerca');
    fields.select('mesa');
    expect(contact(5,-41,9)).toBe('Torre y oficinas');
    expect(contact(31,-40.5,3)).toBe('Hangar');
    expect(contact(0,6.84,.133)).toBe('Luz de pista');
  });

  it('keeps both goal mouths open, with solid posts, crossbars and sloping nets',()=>{
    fields.select('guamuchil');
    for (const dir of [-1,1]) {
      const x=pitch.x+dir*pitch.length/2,z=pitch.z;
      expect(contact(x,z,1)).toBeUndefined();
      expect(contact(x,z,2.44)).toBe('Portería');
      expect(contact(x,z,3.1)).toBeUndefined();
      expect(contact(x+dir*1.55,z,1.22)).toBe('Red de la portería');
      for (const side of [-1,1]) {
        expect(contact(x,z+side*3.66,1.4)).toBe('Portería');
        expect(contact(x,z+side*3.15,1.4)).toBe('Portería');
        const clear=at(x,z+side*3.15,1.4,Math.PI/2);
        expect(fields.obstacles.hit(clear,clear,ranger)).toBeUndefined();
        const narrow=at(x,z+side*2.92,1.4);
        expect(fields.obstacles.hit(narrow,narrow,ranger)).toBeUndefined();
        expect(fields.obstacles.hit(narrow,narrow,cub)).toBe('Portería');
      }
    }
    expect(contact(36,-27.5,3.97)).toBe('Gradas y letreros');
    expect(contact(-60,-130,2)).toBe('Edificio');
    expect(contact(-28,-79,2)).toBe('Tronco');
    expect(contact(-18,-22,2)).toBeUndefined();
    expect(contact(-18,-30,2)).toBe('Poste de la manga');
    fields.select('club');
    expect(contact(66,7,2.44)).toBeUndefined();
  });

  it('sweeps thin objects and records terminal damage with a clean reset',()=>{
    fields.select('guamuchil');
    expect(fields.obstacles.hit(at(65.4,3.34,1),at(66.9,3.34,1),ranger)).toBe('Portería');
    const f=new AppFlight();
    f.obstacleTest=(a,b)=>fields.obstacles.hit(a,b,ranger);
    f.state=initialState({position:vec3(65,3.34,-1.35),velocity:vec3(16,0,0)});
    for(let i=0;i<30;i++) f.stepOnce();
    expect(f.obstacle).toBe('Portería');
    expect(f.crashed).toBe(true);
    expect(f.collision).toBe(false);
    expect(f.state.position.x).toBeLessThan(66);
    expect(f.telemetry.latest()?.damage).toEqual({modelled:true,zones:f.damage});
    f.reset();
    f.stepOnce();
    expect(f.crashed).toBe(false);
    expect(f.obstacle).toBeUndefined();
  });
});

it('allows a straight roll from the centerline but catches an outboard wing on the near post of the far goal',()=>{
  fields.select('guamuchil');
  for (const seat of [1,5]) {
    const f = new AppFlight();
    f.startPoint = () => ({ north: 0, east: runwayPosition(seat).east, headingDeg: 0 });
    f.reset();
    f.obstacleTest = (a,b)=>fields.obstacles.hit(a,b,ranger);
    f.controls = {...f.controls, throttle:.4};
    for(let i=0;i<5000 && !f.crashed && f.state.position.x<68;i++) f.stepOnce();
    expect(f.state.position.x).toBeGreaterThan(65);
    expect(f.obstacle).toBe(seat===5 ? 'Portería' : undefined);
  }
});
