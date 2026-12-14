import { describe, expect, it } from 'vitest';
import { Box3, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { buildWorld, sceneBudget, STRIP_WIDTH_M } from '../../src/render/world';
import { Club } from '../../src/render/club';
import { FieldSurface } from '../../src/render/surface';
import { Fields } from '../../src/render/fields';
import { schoolParking } from '../../src/render/guamuchil-layout';
import { Sky } from '../../src/render/sky';
import { layeredNoise } from '../../src/render/noise';

describe('the complete flying field', () => {
  it('keeps the lit field inside the original budget with both surfaces and all skies', () => {
    const world = buildWorld();
    const { scene, sun } = world;
    const surface = new FieldSurface(scene);
    const sky = new Sky(world);
    const club = new Club(scene);
    const strip = scene.getObjectByName('strip') as Mesh;
    const grass = strip.material;
    const footprint = new Box3().setFromObject(strip);
    const direction = sky.offset.clone();
    for (const mode of ['evening', 'cloudy', 'day'] as const) {
      sky.set(mode);
      club.light(sky.offset, mode);
      expect(sun.position).toEqual(sky.offset);
      expect(sun.position.y).toBeGreaterThan(0);
      expect(sun.intensity).toBeGreaterThan(0);
      expect(scene.fog?.color).toEqual(scene.background);
      for (const kind of ['asphalt', 'mownGrass'] as const) {
        surface.set(kind);
        expect(new Box3().setFromObject(strip)).toEqual(footprint);
        expect(Boolean((strip.material as MeshStandardMaterial).map)).toBe(kind === 'mownGrass');
        const budget = sceneBudget(scene);
        expect(budget.drawCalls).toBeLessThanOrEqual(16);
        expect(budget.triangles).toBeLessThanOrEqual(40_000);
      }
    }
    expect(strip.material).toBe(grass);
    expect(sky.offset).toEqual(direction);
    const clubBoxes = scene.getObjectByName('club') as InstancedMesh;
    const matrix = new Matrix4();
    const unit = new Box3(new Vector3(-.5, -.5, -.5), new Vector3(.5, .5, .5));
    for (let i = 0; i < clubBoxes.count; i++) {
      clubBoxes.getMatrixAt(i, matrix);
      const bounds = unit.clone().applyMatrix4(matrix);
      expect(bounds.min.z > STRIP_WIDTH_M / 2 || bounds.max.z < -STRIP_WIDTH_M / 2).toBe(true);
    }
  });
  it('fits the sports field across the whole ground and restores both airfields in place', () => {
    const world = buildWorld(), { scene } = world;
    const fields = new Fields(scene,new Sky(world),new FieldSurface(scene));
    const get = (name: string) => scene.getObjectByName(name)!;
    const ground = get('ground') as Mesh, strip = get('strip') as Mesh;
    fields.setSurface('asphalt');
    const paved = strip.material, valley = ground.material;
    fields.select('mesa');
    fields.setSurface('mownGrass');
    const grass = strip.material, desert = ground.material;
    fields.select('guamuchil');
    const school = get('guamuchil'), earth = ground.material;
    const count = scene.children.length;
    for (const sky of ['day','evening','cloudy'] as const) {
      fields.light(sky);
      fields.select('guamuchil');
      expect(get('guamuchil')).toBe(school);
      expect(school.visible).toBe(true);
      expect(school.getObjectByName('footballNets')).toBeTruthy();
      expect(school.getObjectByName('guamuchilPalms')).toBeTruthy();
      expect(scene.children).toHaveLength(count);
      fields.setSurface('asphalt');
      expect(strip.material).toBe(earth);
      expect(ground.material).toBe(earth);
      expect((earth as MeshStandardMaterial).customProgramCacheKey()).toContain('guamuchil');
      expect(get('clubParking').position).toEqual(new Vector3(schoolParking.x,0,schoolParking.z));
      expect(get('windSockPole').position.z).toBe(-30);
      expect(get('windSockPivot').position.z).toBe(-30);
      for (const name of ['stripMarkings','pilotStations','mesaColorada','club','treeCanopies']) {
        expect(get(name).visible).toBe(false);
      }
      const budget = sceneBudget(scene);
      expect(budget.drawCalls).toBeLessThanOrEqual(16);
      expect(budget.triangles).toBeLessThanOrEqual(40_000);
      fields.select('club');
      expect(school.visible).toBe(false);
      expect(strip.material).toBe(paved);
      expect(ground.material).toBe(valley);
      expect(get('stripMarkings').visible).toBe(true);
      expect(get('pilotStations').visible).toBe(true);
      expect(get('windSockPole').position.z).toBe(-22);
      expect(get('clubParking').position).toEqual(new Vector3());
      fields.select('mesa');
      expect(strip.material).toBe(grass);
      expect(ground.material).toBe(desert);
      expect(get('mesaColorada').visible).toBe(true);
      expect(get('clubParking').position).toEqual(new Vector3());
    }
  });

  it('seeds seamless textures, including negative coordinates', () => {
    const a = layeredNoise(7827, 6, 5);
    const b = layeredNoise(7827, 6, 5);
    for (const u of [-2.29, -.05, .2, 4.68]) {
      expect(a(u, .14)).toEqual(b(u, .14));
      expect(a(u + 1, -.86)).toBeCloseTo(b(u, .14), 9);
    }
  });

  it('switches scenery in place and reuses the same meshes, runway and settings for each site', () => {
    const world = buildWorld();
    const { scene } = world;
    const fields = new Fields(scene, new Sky(world), new FieldSurface(scene));
    const strip = scene.getObjectByName('strip') as Mesh;
    const ground = scene.getObjectByName('ground') as Mesh;
    const meadow = ground.material;
    const footprint = new Box3().setFromObject(strip);
    const track = scene.getObjectByName('stripMarkings');
    fields.select('mesa');
    const arid = ground.material;
    const first = scene.getObjectByName('mesaColorada')!;
    expect(fields.finish).toBe('asphalt');
    expect(arid).not.toBe(meadow);
    fields.setSurface('mownGrass');
    expect((strip.material as MeshStandardMaterial).map).not.toBeNull();
    const shade = scene.getObjectByName('mesaBuildingsShade') as InstancedMesh;
    const rotor = scene.getObjectByName('windPump')!;
    fields.wind({ x: -1, y: 1, z: 0 }, 14);
    const angle = rotor.rotation.z;
    fields.wind({ x: 0, y: 0, z: 0 }, 18);
    expect(rotor.rotation.z).toBe(0);
    expect(angle).not.toBe(0);
    const allocated = scene.children.length;
    for (const site of ['club', 'mesa', 'club', 'mesa'] as const) {
      fields.select(site);
      const desert = site === 'mesa';
      if (site === 'club') fields.setSurface('asphalt');
      expect(fields.finish).toBe(desert ? 'mownGrass' : 'asphalt');
      expect(scene.children).toHaveLength(allocated);
      expect(scene.getObjectByName('mesaColorada')).toBe(first);
      expect(first.visible).toBe(desert);
      expect(scene.getObjectByName('treeCanopies')!.visible).toBe(!desert);
      expect(scene.getObjectByName('club')!.visible).toBe(!desert);
      expect(ground.material).toBe(desert ? arid : meadow);
      expect(new Box3().setFromObject(strip)).toEqual(footprint);
      expect(scene.getObjectByName('stripMarkings')).toBe(track);
      for (const mode of ['evening', 'cloudy', 'day'] as const) {
        fields.light(mode);
        expect(scene.fog?.color).toEqual(scene.background);
        expect(shade.boundingSphere!.radius).toBeGreaterThan(0);
        const budget = sceneBudget(scene);
        expect(budget.drawCalls).toBeLessThanOrEqual(16);
        expect(budget.triangles).toBeLessThanOrEqual(40_000);
      }
    }
    const buildings = scene.getObjectByName('mesaBuildings') as InstancedMesh;
    const matrix = new Matrix4();
    buildings.geometry.computeBoundingBox();
    for (let i = 0; i < buildings.count; i++) {
      buildings.getMatrixAt(i, matrix);
      const bounds = buildings.geometry.boundingBox!.clone().applyMatrix4(matrix);
      expect(bounds.min.z > STRIP_WIDTH_M / 2 || bounds.max.z < -STRIP_WIDTH_M / 2).toBe(true);
    }
  });
});
