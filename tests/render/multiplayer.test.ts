import { describe, expect, it } from 'vitest';
import { Mesh, Scene, Vector3 } from 'three';
import { AIRCRAFT, AppFlight } from '../../src/app/flight';
import { initialState } from '../../src/core/simulation';
import { vec3 } from '../../src/core/frames';
import { buildFlightModel } from '../../src/render/ranger';
import { disposeAirframe } from '../../src/render/airframe';
import { Breakup } from '../../src/render/breakup';
import { repaint } from '../../src/app/traffic';

describe('Ranger multijugador', () => {
  it('ignores collision messages sent before the current launch', () => {
    const f = new AppFlight();
    f.startPoint = () => ({ north: 0, east: -1.6, headingDeg: 0 });
    const pose = [12,0,-11,0,0,0,1,0,16,0,0,1,f.generation];
    f.collide(pose);
    expect(f.crashed).toBe(true);
    expect(f.collision).toBe(true);
    expect(f.state.position.z).toBe(-11);
    f.reset();
    f.collide(pose);
    expect(f.crashed).toBe(false);
    expect(f.state.position.y).toBe(-1.6);
  });

  it('distinguishes a soft touchdown from a destructive wheel strike',()=>{
    for (const speed of [.6,10]) {
      const f = new AppFlight();
      f.state = initialState({position:vec3(0,0,-.23),velocity:vec3(8,0,speed)});
      for(let i=0;i<120;i++) f.stepOnce();
      expect(f.crashed).toBe(speed===10);
    }
  });

  it('isolates paint, drops separate pieces and preserves the model on reset', () => {
    const world = new Scene();
    const first = buildFlightModel(AIRCRAFT), second = buildFlightModel(AIRCRAFT);
    repaint(first,5);
    repaint(second,0);
    const hex = (mesh:Mesh) => Array.isArray(mesh.material) ? '' : mesh.material.userData.rangerPaint.getHexString();
    expect(hex(first.parts.wing)).toEqual('2783ff');
    expect(hex(second.parts.wing)).toEqual('e61920');
    first.group.position.y = 12;
    const debris = new Breakup(world,first,new Vector3(12,0,0),2);
    expect(debris.root.children.length).toBeGreaterThan(10);
    for(let i=0;i<400;i++) debris.step(.025);
    expect(debris.center.y).toBeLessThan(.5);
    expect(debris.root.children.every(p=>p.position.y>=0)).toBe(true);
    expect(debris.center.x).toBeGreaterThan(1);
    expect(first.group.position.y).toBe(12);
    debris.dispose();
    expect(world.children).toHaveLength(0);
    disposeAirframe(first);
    disposeAirframe(second);
  });
});
