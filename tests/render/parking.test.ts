import { describe, expect, it } from 'vitest';
import { Box3, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { frameParking } from '../../src/app/parking-panel';
import { parkedCars, parking } from '../../src/render/parking';
import { Fields } from '../../src/render/fields';
import { Sky } from '../../src/render/sky';
import { FieldSurface } from '../../src/render/surface';
import { buildWorld, sceneBudget, STRIP_WIDTH_M } from '../../src/render/world';

describe('parking beside the pits', () => {
  it('grounds both cars on eight wheels, clear of one another and of the strip', () => {
    const pair = parkedCars();
    expect(pair.userData.vehicles).toEqual(['Honda Accord Coupé 1999','Volkswagen Vento 2016']);
    const geo = pair.geometry;
    const vertices = geo.getAttribute('position');
    const trim = geo.getAttribute('vehicleTrim');
    expect(geo.getAttribute('vehicleLocal').count).toBe(vertices.count);
    expect(trim.count).toBe(vertices.count);
    const bounds = [new Box3(),new Box3()];
    const tyres = [0,0];
    for (let i=0;i<vertices.count;i++) {
      const id = trim.getX(i);
      const point = new Vector3().fromBufferAttribute(vertices,i);
      bounds[id]!.expandByPoint(point);
      if (point.y < .0001 && trim.getY(i) === 4) tyres[id]!++;
    }
    expect(tyres).toEqual([8,8]); // two contact vertices per tyre
    expect(bounds[0]!.intersectsBox(bounds[1]!)).toBe(false);
    bounds.forEach((box,i) => {
      expect(box.min.y).toBeCloseTo(0,6);
      expect(box.max.y).toBeCloseTo(parking[i]!.height,5);
      expect(box.max.z).toBeLessThan(-STRIP_WIDTH_M/2);
    });
    expect(geo.getAttribute('normal').array.every(Number.isFinite)).toBe(true);
  });

  it('shares one draw call across the sites and their changes in sunlight', () => {
    const world = buildWorld();
    const fields = new Fields(world.scene,new Sky(world),new FieldSurface(world.scene));
    const first = world.scene.getObjectByName('clubParking') as Mesh;
    expect(first.isMesh).toBe(true);
    expect(Array.isArray(first.material)).toBe(false);
    for (const field of ['mesa','club','mesa'] as const) {
      fields.select(field);
      fields.light(field === 'club' ? 'cloudy' : 'evening');
      const matches: Mesh[] = [];
      world.scene.traverseVisible(object => {
        if (object.name === 'clubParking') matches.push(object as Mesh);
      });
      expect(matches).toHaveLength(1);
      expect(matches[0]).toBe(first);
      expect(sceneBudget(world.scene).triangles).toBeLessThanOrEqual(40_000);
      expect(sceneBudget(world.scene).drawCalls).toBeLessThanOrEqual(16);
    }
  });

  it('keeps the entire subject in all four presets on narrow and wide displays', () => {
    const pair = parkedCars();
    const vertices = pair.geometry.getAttribute('position');
    const trim = pair.geometry.getAttribute('vehicleTrim');
    const camera = new PerspectiveCamera();
    const point = new Vector3();
    for (const view of ['both','accord','vento','back'] as const) {
      for (const aspect of [390/844,1,16/9,21/9]) {
        frameParking(camera,view,aspect);
        camera.updateMatrixWorld();
        let x = 0, y = 0;
        for (let i=0;i<vertices.count;i++) {
          if (view === 'accord' && trim.getX(i) !== 0) continue;
          if (view === 'vento' && trim.getX(i) !== 1) continue;
          point.fromBufferAttribute(vertices,i).project(camera);
          x = Math.max(x,Math.abs(point.x));
          y = Math.max(y,Math.abs(point.y));
        }
        expect(x,view+' x at '+aspect).toBeLessThan(.99);
        expect(y,view+' y at '+aspect).toBeLessThan(.83);
      }
    }
  });
});
