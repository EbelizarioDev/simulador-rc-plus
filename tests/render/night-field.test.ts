/** Night over the three fields (S4 of `odd/tasks/orden-23-dic.md`), and the three older lights untouched. */
import { readFileSync } from 'node:fs';
import {
  Box3, Color, InstancedMesh, Matrix4, Mesh, Vector3, type AmbientLight, type MeshBasicMaterial, type ShaderMaterial,
} from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FieldPanel } from '../../src/app/field-panel';
import { runwayPosition, seatStart, startPoints } from '../../src/app/start-points';
import { initialState } from '../../src/core/simulation';
import { vec3 } from '../../src/core/frames';
import { Fields } from '../../src/render/fields';
import { airframeDimensions } from '../../src/render/geometry';
import { Sky, type Daylight } from '../../src/render/sky';
import { FieldSurface } from '../../src/render/surface';
import { AMBIENT_COLOUR, buildWorld, sceneBudget } from '../../src/render/world';
import { RACE_START_NORTH_M } from '../../src/sim/race';
import { AIRCRAFT_REGISTRY } from '../../src/data/aircraft/registry';

const SITES = ['club', 'mesa', 'guamuchil'] as const;
const NIGHT = 'night' as Daylight;

function site() {
  const world = buildWorld(), { scene } = world;
  const sky = new Sky(world), fields = new Fields(scene, sky, new FieldSurface(scene));
  const uniforms = ((scene.getObjectByName('daylight') as Mesh).material as ShaderMaterial).uniforms;
  const fill = scene.getObjectByName('skyFill') as AmbientLight;
  return { ...world, sky, fields, uniforms, fill };
}
const luminance = ({ r, g, b }: Color) => .2126 * r + .7152 * g + .0722 * b;
const leaves = (scene: ReturnType<typeof site>['scene']) =>
  ((scene.getObjectByName('treeCanopies') as InstancedMesh).material as MeshBasicMaterial).color;

afterEach(() => { vi.unstubAllGlobals(); });

describe('night over the field', () => {
  it.each(SITES)('darkens the sky, the haze, the light and everything drawn without light at %s', (name) => {
    const { scene, sun, fields, uniforms, fill } = site();
    fields.select(name);
    // The ambient light and the map of the sky around are two halves of one fill.
    const around = () => luminance(fill.color) * fill.intensity + scene.environmentIntensity * luminance(AMBIENT_COLOUR) * Math.PI;
    fields.light('evening');
    const before = { sun: sun.intensity, fill: around(), leaves: luminance(leaves(scene)) };
    fields.light(NIGHT);
    for (const band of ['horizon', 'middle', 'zenith', 'cloud']) {
      expect(luminance(uniforms[band]!.value as Color), band).toBeLessThan(.05);
    }
    expect(scene.fog!.color).toEqual(uniforms.horizon!.value);
    expect(sun.intensity).toBeGreaterThan(0);
    expect(sun.intensity).toBeLessThan(.2 * before.sun);
    expect(sun.position.y).toBeGreaterThan(0);
    expect(around()).toBeLessThan(.3 * before.fill);
    expect(scene.environmentIntensity).toBeLessThan(.2);
    // Mesa Colorada has no trees of this kind.
    if (name !== 'mesa') expect(luminance(leaves(scene))).toBeLessThan(.15 * before.leaves);
    // Stars and a moon, and no sun.
    expect(uniforms.night!.value).toBe(1);
    if (name === 'guamuchil') {
      const nets = scene.getObjectByName('footballNets') as Mesh;
      expect(luminance((nets.material as MeshBasicMaterial).color)).toBeLessThan(.1);
    }
  });

  it.each(SITES)('gives %s back exactly as each older light had it', (name) => {
    const seen = (at: ReturnType<typeof site>) => JSON.stringify([
      Object.entries(at.uniforms).filter(([key]) => key !== 'moisture').map(([, { value }]) => value as unknown),
      at.sun.position, at.sun.color, at.sun.intensity, at.fill.color, at.fill.intensity, at.scene.environmentIntensity,
      at.scene.fog!.color, leaves(at.scene),
      ...['clubShade', 'mesaBuildingsShade', 'schoolGroundsShade', 'footballNets'].map((mesh) => {
        const paint = (at.scene.getObjectByName(mesh) as Mesh | undefined)?.material as MeshBasicMaterial | undefined;
        return paint && [paint.color, paint.opacity, at.scene.getObjectByName(mesh)!.visible];
      }),
      sceneBudget(at.scene),
    ]);
    for (const mode of ['day', 'evening', 'cloudy'] as const) {
      const never = site(), back = site();
      never.fields.select(name);
      back.fields.select(name);
      never.fields.light(mode);
      back.fields.light(NIGHT);
      back.fields.light(mode);
      expect(seen(back)).toBe(seen(never));
    }
  });

  it('keeps the numbers of midday, sunset and overcast', () => {
    const { scene, sun, fields, uniforms, fill } = site();
    const read = (mode: Daylight) => {
      fields.light(mode);
      const hex = (band: string) => (uniforms[band]!.value as Color).getHexString();
      return [sun.intensity, sun.color.getHexString(), sun.position.toArray(), hex('horizon'), hex('zenith'), hex('cloud'),
        uniforms.coverage!.value, uniforms.glow!.value, +(fill.intensity / Math.PI).toFixed(6), scene.environmentIntensity,
        leaves(scene).toArray(), ((scene.getObjectByName('clubShade') as Mesh).material as MeshBasicMaterial).opacity];
    };
    expect(read('day')).toEqual([6, 'fff3e2', [40, 70, 26], 'd5e3ee', '2372bc', 'fffef9', .566, .14, 1, 1, [1.06, 1.10, 1.14], .46]);
    expect(read('evening')).toEqual([8.5, 'ffb26c', [73, 16, 31], 'ffc89b', '2f4f87', 'ffceac', .532, .78, 1.35, 1, [.94, .64, .60], .46]);
    expect(read('cloudy')).toEqual([2.15, 'f5f7ff', [26, 55, -59], 'd0d9df', '6588b2', 'f1f6ff', .315, .035, 1.55, 1, [.77, .82, .96], .23]);
  });
});

describe('the lights along the runway', () => {
  const lamps = (at: ReturnType<typeof site>) => {
    const mesh = at.scene.getObjectByName('runwayLights') as InstancedMesh, matrix = new Matrix4();
    expect(mesh).toBeInstanceOf(InstancedMesh);
    return Array.from({ length: mesh.count }, (_, i) => {
      mesh.getMatrixAt(i, matrix);
      return new Vector3().setFromMatrixPosition(matrix);
    });
  };

  it.each(SITES)('glow at %s at night only, inside the draw budget', (name) => {
    const at = site(), { scene, fields } = at;
    fields.select(name);
    const row = scene.getObjectByName('runwayLights')!;
    for (const mode of ['day', 'evening', 'cloudy'] as const) {
      fields.light(mode);
      expect(row.visible).toBe(false);
    }
    const { drawCalls } = sceneBudget(scene);
    fields.light(NIGHT);
    expect(row.visible).toBe(true);
    // One draw for all of them, in the place of the painted shadows.
    expect(sceneBudget(scene).drawCalls).toBe(drawCalls);
    expect(sceneBudget(scene).drawCalls).toBeLessThanOrEqual(16);
    expect(sceneBudget(scene).triangles).toBeLessThanOrEqual(40_000);
    const all = lamps(at);
    for (const side of [-1, 1]) expect(all.filter((p) => Math.sign(p.z) === side).length).toBeGreaterThanOrEqual(6);
    for (const p of all) expect(Math.abs(p.z)).toBeGreaterThan(6);
  });

  it('follow the field, and stand on the markers each airfield already has', () => {
    const at = site(), { scene, fields } = at;
    fields.light(NIGHT);
    for (const [name, mesh] of [['club', 'club'], ['mesa', 'mesaBuildings']] as const) {
      fields.select(name);
      const props = scene.getObjectByName(mesh) as InstancedMesh, labels = props.userData.obstacles as string[], matrix = new Matrix4();
      const markers = labels.flatMap((label, i) => {
        if (label !== 'Baliza' && label !== 'Luz de pista') return [];
        props.getMatrixAt(i, matrix);
        return [new Vector3().setFromMatrixPosition(matrix)];
      // The pole of the far end shares the club markers' label.
      }).filter((p) => Math.abs(p.z) < 8);
      const spots = new Set(markers.map((p) => p.x.toFixed(1) + '/' + p.z.toFixed(1)));
      expect(new Set(lamps(at).map((p) => p.x.toFixed(1) + '/' + p.z.toFixed(1)))).toEqual(spots);
    }
    fields.select('guamuchil');
    expect(scene.getObjectByName('runwayLights')!.visible).toBe(true);
    for (const p of lamps(at)) expect(p.x).toBeLessThan(66);
  });

  it('are not obstacles: the widest aircraft runs over one without a contact', () => {
    const { scene, fields } = site();
    fields.select('guamuchil');
    const day = fields.obstacles;
    fields.light(NIGHT);
    fields.invalidateObstacles();
    const matrix = new Matrix4(), mesh = scene.getObjectByName('runwayLights') as InstancedMesh;
    const d = airframeDimensions(AIRCRAFT_REGISTRY.reduce((a, b) => a.aircraft.geometry.wingspan > b.aircraft.geometry.wingspan ? a : b).aircraft);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      const p = new Vector3().setFromMatrixPosition(matrix);
      const from = initialState({ position: vec3(p.x - .05, p.z, -d.restHeight) }), to = initialState({ position: vec3(p.x + .05, p.z, -d.restHeight) });
      expect(fields.obstacles.contacts(from, to, d)).toEqual(day.contacts(from, to, d));
      expect(fields.obstacles.contacts(from, to, d)).toEqual([]);
    }
  });

  it.each(SITES)('leave the start, room and race places of %s free', (name) => {
    const at = site();
    at.fields.select(name);
    at.fields.light(NIGHT);
    const seats = [1, 2, 3, 4, 5, 6, 7, 8];
    const places = [
      ...startPoints(name),
      ...seats.flatMap((seat) => [seatStart(name, 'runway', seat), seatStart(name, 'stations', seat)]),
      ...seats.map((seat) => { const p = runwayPosition(seat); return { north: RACE_START_NORTH_M + p.north, east: p.east }; }),
    ];
    // Half the widest wing, 1 m, on a place in the open field.
    for (const lamp of lamps(at)) for (const { north, east } of places) {
      expect(Math.hypot(lamp.x - north, lamp.z - east)).toBeGreaterThan(1.05);
    }
    expect(new Box3().setFromPoints(lamps(at)).max.y).toBeLessThan(.7);
  });
});

describe('choosing the night', () => {
  const page = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');

  it('is a fourth option after the other three, and reaches the scene unless a lesson holds the light', () => {
    const options = [.../<select id="daylight"[^]*?<\/select>/.exec(page)![0].matchAll(/value="(\w+)">([^<]+)/g)].map((m) => [m[1], m[2]]);
    expect(options).toEqual([['day', 'Mañana'], ['evening', 'Atardecer / amanecer'], ['cloudy', 'Nublado'], ['night', 'Noche']]);

    const parts = new Map<string, { value: string; listeners: Record<string, () => void> }>();
    vi.stubGlobal('document', {
      getElementById(id: string) {
        if (!parts.has(id)) {
          const listeners: Record<string, () => void> = {};
          parts.set(id, Object.assign({ value: '', listeners }, {
            addEventListener(kind: string, run: () => void) { listeners[kind] = run; }, blur() {}, textContent: '', hidden: false,
          }));
        }
        return parts.get(id);
      },
    });
    const { fields } = site(), chosen: string[] = [];
    const panel = new FieldPanel(fields, (mode) => chosen.push(mode), () => {}, { sync() {} });
    const pick = (value: string) => { const light = parts.get('daylight')!; light.value = value; light.listeners.change!(); };
    for (const mode of ['night', 'day', 'evening', 'cloudy', 'dusk']) pick(mode);
    expect(chosen).toEqual(['night', 'day', 'evening', 'cloudy']);
    panel.lesson(true);
    pick('night');
    expect(chosen).toHaveLength(4);
  });

  it('is offered on the start board too, with the morning and the low sun, and both controls agree', () => {
    const markup = /<select id="home-light"[^]*?<\/select>/.exec(page)![0];
    const options = [...markup.matchAll(/<option value="(\w+)"( hidden)?>([^<]+)/g)].map((m) => [m[1], !!m[2], m[3]]);
    // Cloudy is chosen in flight only, but the board still has to name it.
    expect(options).toEqual([['day', false, 'Mañana'], ['evening', false, 'Atardecer / amanecer'], ['night', false, 'Noche'], ['cloudy', true, 'Nublado']]);

    const parts = new Map<string, { value: string; listeners: Record<string, () => void> }>();
    vi.stubGlobal('document', {
      getElementById(id: string) {
        if (!parts.has(id)) {
          const listeners: Record<string, () => void> = {};
          parts.set(id, Object.assign({ value: id === 'daylight' || id === 'home-light' ? 'day' : '', listeners }, {
            addEventListener(kind: string, run: () => void) { listeners[kind] = run; }, blur() {}, textContent: '', hidden: false,
          }));
        }
        return parts.get(id);
      },
    });
    const chosen: string[] = [];
    const panel = new FieldPanel(site().fields, (mode) => chosen.push(mode), () => {}, { sync() {} });
    const home = parts.get('home-light')!, flight = parts.get('daylight')!;
    const pick = (light: typeof home, value: string) => { light.value = value; light.listeners.change!(); };
    pick(home, 'night');
    expect([flight.value, chosen.at(-1)]).toEqual(['night', 'night']);
    pick(flight, 'cloudy');
    expect([home.value, chosen.at(-1)]).toEqual(['cloudy', 'cloudy']);
    panel.lesson(true);
    pick(home, 'evening');
    expect(chosen).toEqual(['night', 'cloudy']);
    expect([home.value, flight.value]).toEqual(['cloudy', 'cloudy']);
  });

  it('has a button for the lamps and tells the key', () => {
    expect(page).toMatch(/<button id="lights"[^>]*title="Luces del avión \(Q\)"[^>]*>Luces<\/button>/);
    expect(page).toContain('<b>Q</b> Luces del avión');
    expect(page).toMatch(/<b>Q<\/b> aircraft lights/);
  });
});
