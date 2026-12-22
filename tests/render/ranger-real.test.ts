/** The three Rangers as copies of the real models (S6, L7-L9 of `odd/tasks/selector-y-piezas.md`). */
import { Box3, Color, Mesh, MeshStandardMaterial, Object3D, Scene, SRGBColorSpace, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { stripState } from '../../src/app/flight';
import { paints, repaint } from '../../src/app/traffic';
import { NEUTRAL_CONTROLS } from '../../src/core/forces';
import {
  AIRCRAFT_REGISTRY, RANGER_1800_ID, RANGER_850_ID, RANGER_ID, aircraftById,
} from '../../src/data/aircraft/registry';
import { composeAircraft, partOptions } from '../../src/data/config/parts';
import { disposeAirframe, type AirframeModel } from '../../src/render/airframe';
import { Breakup } from '../../src/render/breakup';
import { airframeDimensions } from '../../src/render/geometry';
import { factoryAccent } from '../../src/render/ranger-livery';
import { buildFlightModel } from '../../src/render/ranger';

const sizes = [RANGER_850_ID, RANGER_ID, RANGER_1800_ID];
const build = (id: string) => buildFlightModel(aircraftById(id).aircraft);

function meshes(model: AirframeModel): Mesh[] {
  const list: Mesh[] = [];
  model.group.traverse((object) => { if (object instanceof Mesh) list.push(object); });
  return list;
}

/** The program a material compiles to, with the parts of three's own that its paint hooks into. */
function program(material: MeshStandardMaterial) {
  const shader = {
    uniforms: {} as Record<string, { value: Color }>,
    vertexShader: '#include <begin_vertex>',
    fragmentShader: '#include <color_fragment>#include <roughnessmap_fragment>#include <metalnessmap_fragment>',
  };
  material.onBeforeCompile(shader as never, undefined as never);
  return shader;
}

/** What the visible meshes under an object span, in the airframe's axes. */
function box(root: Object3D): Box3 {
  root.updateWorldMatrix(true, true);
  const out = new Box3(), point = new Vector3();
  root.traverseVisible((object) => {
    if (!(object instanceof Mesh)) return;
    const p = object.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i += 1) out.expandByPoint(point.fromBufferAttribute(p, i).applyMatrix4(object.matrixWorld));
  });
  return out;
}

/** Height and half width of the hull at a share of its own length, over that length. */
function outline(model: AirframeModel): number[] {
  const hull = model.parts.fuselage.geometry;
  const p = hull.getAttribute('position');
  hull.computeBoundingBox();
  const { min, max } = hull.boundingBox!;
  const length = max.x - min.x, out: number[] = [];
  for (let share = 0.05; share < 1; share += 0.1) {
    const x = max.x - share * length;
    let near = Infinity;
    for (let i = 0; i < p.count; i += 1) near = Math.min(near, Math.abs(p.getX(i) - x));
    let top = -Infinity, bottom = Infinity, wide = 0;
    for (let i = 0; i < p.count; i += 1) {
      if (Math.abs(p.getX(i) - x) > near + 1e-6) continue;
      top = Math.max(top, p.getY(i)); bottom = Math.min(bottom, p.getY(i)); wide = Math.max(wide, p.getZ(i));
    }
    out.push(top / length, bottom / length, wide / length);
  }
  return out;
}

describe('the factory colours', () => {
  it('are one per version, and only the Rangers have one to change', () => {
    const accents = [RANGER_850_ID, RANGER_ID, RANGER_1800_ID].map((id) => {
      const model = build(id);
      const accent = factoryAccent(model)!;
      const worn = (model.parts.wing.material as MeshStandardMaterial).userData.rangerPaint as Color;
      // What the picker starts from is what the model wears.
      expect('#' + worn.getHexString(), id).toBe(accent);
      disposeAirframe(model);
      return new Color(accent);
    });
    const hues = accents.map((color) => color.getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace).h * 360);
    expect(hues[0]).toBeGreaterThan(15);
    expect(hues[0]).toBeLessThan(40);
    expect(Math.min(hues[1]!, 360 - hues[1]!)).toBeLessThan(10);
    expect(hues[2]).toBeGreaterThan(90);
    expect(hues[2]).toBeLessThan(140);
    for (const { id } of AIRCRAFT_REGISTRY.filter((entry) => !entry.id.startsWith('ranger'))) {
      const model = build(id);
      expect(factoryAccent(model), id).toBeUndefined();
      disposeAirframe(model);
    }
  });

  it.each(sizes)('give way to the picked paint on %s and nothing else changes', (id) => {
    const model = build(id);
    const look = () => meshes(model).map((mesh) => {
      const material = mesh.material as MeshStandardMaterial;
      const shader = material.userData.rangerPaint ? program(material) : undefined;
      return [mesh.name, material.name, material.color.getHexString(), material.roughness, shader?.fragmentShader];
    });
    const before = look();
    repaint(model, 5);
    expect(look()).toEqual(before);
    const painted = meshes(model).filter((mesh) => (mesh.material as MeshStandardMaterial).userData.rangerPaint);
    expect(painted.length).toBeGreaterThanOrEqual(8);
    for (const mesh of painted) {
      const { uniforms, fragmentShader } = program(mesh.material as MeshStandardMaterial);
      expect('#' + uniforms.rangerPaint!.value.getHexString()).toBe(paints[5][1]);
      expect(fragmentShader).toContain('rangerPaint');
    }
    // Another of the same size still leaves the factory in its own colour.
    const other = build(id);
    expect('#' + ((other.parts.wing.material as MeshStandardMaterial).userData.rangerPaint as Color).getHexString())
      .toBe(factoryAccent(other));
    for (const one of [model, other]) disposeAirframe(one);
  });

  it.each(sizes)('come with the type’s name and no maker’s on %s', (id) => {
    const model = build(id);
    const texts = meshes(model).flatMap((mesh) => {
      const material = mesh.material as MeshStandardMaterial;
      expect(material.map ?? null, mesh.name).toBeNull();
      return [mesh.name, material.name, ...(material.userData.rangerPaint ? [program(material).fragmentShader] : [])];
    });
    expect(texts.join('\n')).not.toMatch(/fms/i);
    expect(program(model.parts.fuselage.material as MeshStandardMaterial).fragmentShader).toContain('ranger(');
    disposeAirframe(model);
  });
});

describe('the shapes', () => {
  it('are each version’s own and not one resized', () => {
    const models = [RANGER_850_ID, RANGER_ID, RANGER_1800_ID].map(build);
    const [small, middle, large] = models.map(outline) as [number[], number[], number[]];
    const apart = (a: number[], b: number[]) => Math.max(...a.map((value, i) => Math.abs(value - b[i]!)));
    for (const [a, b] of [[small, middle], [middle, large], [small, large]] as const) expect(apart(a, b)).toBeGreaterThan(0.01);
    // From the spinner's tip to the wing's leading edge, over the published length.
    const nose = models.map((model) => (box(model.propeller).max.x - model.dimensions.wing.leadingEdgeX) / model.dimensions.length);
    expect(nose[0]).toBeCloseTo(0.21, 3);
    expect(nose[1]).toBeCloseTo(0.2323, 3);
    expect(nose[2]).toBeCloseTo(0.2424, 3);
    for (const model of models) disposeAirframe(model);
  });

  it.each([RANGER_850_ID, RANGER_1800_ID])('of %s sweep the fin past the stern and taper the wing beyond its break', (id) => {
    const model = build(id);
    const { dimensions: d, parts } = model;
    expect(box(parts.rudder).min.x).toBeLessThan(box(parts.fuselage).min.x - 0.05 * d.length);
    // The rudder closes the stern down to its underside.
    expect(box(parts.rudder).min.y).toBeCloseTo(-aircraftById(id).aircraft.tailHardPoint!.offset.z, 2);
    const break_ = d.wing.planform![1]!, tip = d.wing.planform!.at(-1)!;
    expect(break_.chordToRootChord).toBe(1);
    expect(tip.chordToRootChord).toBeLessThan(0.6);
    // The published area is what the outline encloses.
    expect(d.wing.area).toBeCloseTo(aircraftById(id).aircraft.geometry.wingArea, 6);
    disposeAirframe(model);
  });

  it.each(sizes)('of %s break up into their own pieces and come to rest', (id) => {
    const model = build(id);
    model.update(stripState(aircraftById(id).aircraft), 0, NEUTRAL_CONTROLS);
    const scene = new Scene();
    const wreck = new Breakup(scene, model, new Vector3(9, -3, 0), 3);
    const visible = meshes(model).filter((mesh) => mesh.visible).length;
    expect(wreck.root.children.length).toBeGreaterThan(20);
    expect(wreck.root.children.length).toBeLessThanOrEqual(visible);
    for (let i = 0; i < 1300 && wreck.moving; i += 1) wreck.step(1 / 100);
    for (const piece of wreck.root.children) {
      expect(piece.position.toArray().every(Number.isFinite)).toBe(true);
      expect(piece.position.y).toBeGreaterThanOrEqual(0);
    }
    wreck.dispose();
    disposeAirframe(model);
  });

  it('stay finite with every part fitted, and the parts wear the livery', () => {
    for (const id of sizes) {
      const { gear, structure, flaps } = partOptions(id);
      for (const g of gear.options) for (const s of structure.options) for (const f of flaps.options) {
        const { aircraft } = composeAircraft(id, { gear: g, structure: s, flaps: f });
        const model = buildFlightModel(aircraft);
        model.update(stripState(aircraft), 0, { ...NEUTRAL_CONTROLS, aileron: 1, elevator: 1, rudder: 1, flap: 1 });
        for (const { name, geometry } of meshes(model).filter((mesh) => mesh.visible)) {
          for (const attribute of ['position', 'normal'] as const) {
            const values = geometry.getAttribute(attribute);
            expect(values.count, name).toBeGreaterThan(0);
            expect(Array.from(values.array).every(Number.isFinite), `${id} ${g} ${f} ${name} ${attribute}`).toBe(true);
          }
        }
        expect(model.thirdWheelId).toBe(g === 'conventional' ? 'tail' : 'nose');
        expect(model.flaps === undefined).toBe(f === 'none');
        if (model.flaps) for (const flap of [model.flaps.left, model.flaps.right]) {
          expect(flap.material).toBe(model.parts.wing.material);
          expect(flap.geometry.getAttribute('paintPoint').count).toBe(flap.geometry.getAttribute('position').count);
        }
        disposeAirframe(model);
      }
    }
  });
});

describe('the 1220 V2', () => {
  const { aircraft } = aircraftById(RANGER_ID);
  const wheel = (mesh: Mesh) => ({ ...box(mesh), centre: box(mesh).getCenter(new Vector3()) });

  it('fills the published span, length and wing area with its own outline', () => {
    const model = build(RANGER_ID);
    const whole = box(model.group);
    expect(whole.max.z - whole.min.z).toBeCloseTo(1.22, 5);
    expect(whole.max.x - whole.min.x).toBeCloseTo(0.947, 5);
    // The published length runs from the spinner to the swept fin, well past the stern.
    expect(box(model.parts.rudder).min.x).toBeCloseTo(whole.min.x, 6);
    expect(box(model.parts.fuselage).min.x - whole.min.x).toBeGreaterThan(0.09);
    // The upper skins seen from above, with the part cut away over the cabin put back.
    let plan = 0;
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
    for (const mesh of [model.parts.wing, model.parts.aileronLeft, model.parts.aileronRight]) {
      mesh.updateWorldMatrix(true, false);
      const { index } = mesh.geometry, p = mesh.geometry.getAttribute('position');
      for (let i = 0; i < index!.count; i += 3) {
        [a, b, c].forEach((v, j) => v.fromBufferAttribute(p, index!.getX(i + j)).applyMatrix4(mesh.matrixWorld));
        plan += Math.max(0, ((b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z)) / 2);
      }
    }
    expect(plan + 0.117 * 0.0605).toBeGreaterThan(aircraft.geometry.wingArea - 0.002);
    expect(plan + 0.117 * 0.0605).toBeLessThan(aircraft.geometry.wingArea + 0.002);
    disposeAirframe(model);
  });

  it.each(['tricycle', 'conventional'] as const)('stands on the points the flight model touches the strip with, %s', (gear) => {
    const craft = composeAircraft(RANGER_ID, { gear }).aircraft;
    const model = buildFlightModel(craft);
    const { gear: g } = model.dimensions;
    for (const [mesh, x, z, bottom] of [
      [model.wheels.mainLeft, g.mainStationX, -g.halfTrack, g.axleY - g.wheelRadius],
      [model.wheels.mainRight, g.mainStationX, g.halfTrack, g.axleY - g.wheelRadius],
      [model.thirdWheel, g.thirdStationX, 0, g.thirdAxleY - g.thirdWheelRadius],
    ] as const) {
      const { centre, min } = wheel(mesh);
      expect(centre.x).toBeCloseTo(x, 6);
      expect(centre.z).toBeCloseTo(z, 6);
      expect(min.y).toBeCloseTo(bottom, 6);
    }
    disposeAirframe(model);
  });

  it('has larger main tyres than nose tyre, on a sprung leg that turns with it', () => {
    const model = build(RANGER_ID);
    const height = (mesh: Mesh) => box(mesh).max.y - box(mesh).min.y;
    expect(height(model.wheels.mainLeft)).toBeGreaterThan(1.2 * height(model.thirdWheel));
    let owner = model.group.getObjectByName('nose-spring')?.parent ?? null;
    while (owner && owner !== model.steer) owner = owner.parent;
    expect(owner).toBe(model.steer);
    disposeAirframe(model);
  });

  it('changes nothing the flight, the collisions or the lessons read', () => {
    for (const flaps of ['none', 'kit'] as const) {
      const craft = composeAircraft(RANGER_ID, { flaps }).aircraft;
      const model = buildFlightModel(craft);
      expect(model.dimensions).toEqual(airframeDimensions(craft));
      disposeAirframe(model);
    }
  });

  it('leaves the white and the navy alone when the accent changes', () => {
    const model = build(RANGER_ID);
    for (const mesh of [model.parts.fuselage, model.parts.wing, model.parts.tailplane, model.parts.fin]) {
      const { fragmentShader, uniforms } = program(mesh.material as MeshStandardMaterial);
      // The accent is the paint's only input: white is the ground and navy a constant.
      expect(Object.keys(uniforms), mesh.name).toEqual(['rangerPaint']);
      const [ground, dye] = fragmentShader.split('float glass=0.;') as [string, string];
      expect(ground).toMatch(/const vec3 ivory[\s\S]*const vec3 navy[\s\S]*vec3 paint=ivory;/);
      expect(dye).toContain('rangerPaint');
      if (mesh !== model.parts.tailplane) expect(dye, mesh.name).toContain('navy');
    }
    // The stock propeller, spinner and gear carry no accent.
    for (const mesh of [model.propeller.getObjectByName('spinner'), model.parts.mainGear, model.parts.wingStruts]) {
      expect(((mesh as Mesh).material as MeshStandardMaterial).userData.rangerPaint).toBeUndefined();
    }
    disposeAirframe(model);
  });
});
