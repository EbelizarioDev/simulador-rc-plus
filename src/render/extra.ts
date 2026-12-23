import { BufferGeometry, Mesh, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import type { AirframeModel } from './airframe';
import type { AirframeDimensions } from './geometry';
import { paintExtra } from './extra-skin';
import { loft, mount, rod, rotor, standard, type Point } from './model-parts';

const power = (n: number, p: number): number => Math.sign(n) * Math.pow(Math.abs(n), p);

/**
 * The aerobatic fuselage: a round cowl, a slim body, a raised turtle deck and
 * a long taper to the tailpost. Section proportions are fractions of the profile's own published
 * hull width and depth, so changing the data file moves the model with it.
 */
function fuselage(d: AirframeDimensions): BufferGeometry {
  const W = d.fuselageWidth / 2;
  const H = d.fuselageHeight / 2;
  const frontX = d.propeller.stationX - 0.004;
  const at = (t: number): number => d.noseX - t * d.length;
  // [x, half width, top, bottom, roundness, roof taper]
  const sections: [number, number, number, number, number, number][] = [
    [frontX, W * 0.49, H * 0.43, -H * 0.43, 1, 0.05],
    [frontX - 0.005, W * 0.86, H * 0.72, -H * 0.72, 1, 0.06],
    [at(0.105), W * 0.94, H * 0.82, -H * 0.8, 0.96, 0.08],
    [at(0.16), W * 1.0, H * 0.87, -H * 0.84, 0.9, 0.09],
    [at(0.23), W * 1.0, H * 0.88, -H * 0.85, 0.78, 0.1],
    [at(0.285), W * 0.96, H * 0.86, -H * 0.84, 0.7, 0.1],
    [at(0.34), W, H * .87, -H * .86, .69, .1],
    [at(0.48), W * .94, H * .91, -H * .81, .68, .11],
    [at(0.61), W * .83, H * .97, -H * .70, .7, .1],
    [at(0.72), W * 0.68, H * 0.82, -H * 0.64, 0.74, 0.09],
    [at(0.8), W * 0.53, H * 0.76, -H * 0.5, 0.78, 0.08],
    [at(0.88), W * 0.37, H * 0.68, -H * 0.36, 0.84, 0.06],
    [at(0.94), W * 0.25, H * 0.6, -H * 0.24, 0.9, 0.05],
    [at(0.98), W * 0.16, H * 0.55, -H * 0.15, 0.94, 0.04],
    [d.tailX, W * 0.08, H * 0.5, -H * 0.08, 0.98, 0.03],
  ];
  return loft(sections.length, 44, (i, a): Point => {
    const [x, width, top, low, round, taper] = sections[i]!;
    const t = 0.5 + 0.5 * power(Math.cos(a), round);
    return [x, low + (top - low) * t, width * power(Math.sin(a), round) * (1 - taper * t ** 4)];
  });
}

/** One wheel pant (spat): a teardrop pod over the top of the tyre, open underneath. */
function spat(d: AirframeDimensions, side: -1 | 1): BufferGeometry {
  const g = d.gear;
  const r = g.wheelRadius;
  const front = g.mainStationX + r * 2.15;
  const rear = g.mainStationX - r * 2.7;
  const centreY = g.axleY + r * 0.37;
  const centreZ = side * g.halfTrack;
  const count = 11;
  return loft(count, 24, (i, a): Point => {
    const u = i / (count - 1);
    const s = Math.max(0.035, Math.pow(Math.sin(Math.PI * Math.min(Math.max(u, 0.001), 0.999)), 0.62));
    const x = front + (rear - front) * u;
    const halfHeight = r * 1.02 * s;
    const halfWidth = (g.wheelWidth / 2 + 0.011) * s;
    return [x, centreY + halfHeight * Math.cos(a), centreZ + halfWidth * Math.sin(a)];
  });
}

/** The main legs, carbon legs meeting the axle inside each pant. */
function mainGear(model: AirframeModel): void {
  const { dimensions: d, parts } = model;
  const g = d.gear;
  const bars: BufferGeometry[] = [];
  for (const side of [-1, 1] as const) {
    const top: Point = [
      g.mainStationX - d.wing.rootChord * 0.16,
      -d.fuselageHeight * 0.28,
      side * d.fuselageWidth * 0.42,
    ];
    const mid: Point = [
      g.mainStationX,
      g.axleY + g.wheelRadius * 0.38,
      side * (g.halfTrack - g.wheelWidth * 0.55),
    ];
    bars.push(rod(top, mid, 0.007, 0.005, 10).translate(-g.mainStationX,0,0).scale(2.1,1,1).translate(g.mainStationX,0,0));
    bars.push(
      rod(mid, [g.mainStationX, g.axleY, side * (g.halfTrack + g.wheelWidth * 0.55)], 0.0034, 0.003, 8),
    );
  }
  parts.mainGear.geometry = mergeGeometries(bars);
  parts.mainGear.material = standard(0x2f343b, 0.46, 0.25);
  // Spats on both mains, a named part beside the wheels so an inspector can find them.
  const pants = mergeGeometries([spat(d, -1), spat(d, 1)]);
  mount(model.group, 'wheelPants', pants, standard(0xd3262e, 0.44, 0.04));
}

/** A pointed spinner of the exact declared length, from the propeller disc to the nose station. */
function spinner(length: number, radius: number): BufferGeometry {
  const rings = [0, 0.004, 0.018, 0.05, 0.12, 0.24, 0.4, 0.58, 0.74, 0.87, 0.95, 0.99, 1, 1.04, 1.05, 1.051];
  return loft(rings.length, 40, (i, a): Point => {
    const t = rings[i]!;
    const r = radius * (t > 1.04 ? 0.01 : t >= 1 ? 0.995 : Math.sqrt(1 - (1 - t) ** 1.5));
    return [(1 - t) * length, r * Math.cos(a), r * Math.sin(a)];
  });
}

/**
 * Finish the aerobatic monoplane on the shared rig: its own fuselage, continuous livery paint,
 * taildragger gear with wheel pants and a red spinner. The hinges, throws, wheels and
 * detachable pieces stay the shared rig's, so every control surface moves like the other aircraft.
 */
export function finishExtra(model: AirframeModel): AirframeModel {
  const { parts, dimensions: d } = model;
  for (const piece of [
    parts.externalHardware,
    parts.cabin,
    parts.canopy,
    parts.canopyFrame,
    parts.fuselageStripe,
    parts.panelLines,
    parts.wingTipCheckers,
    parts.wingStruts,
  ]) {
    piece.visible = false;
  }
  parts.fuselage.geometry = fuselage(d);
  paintExtra(d, 'body', parts.fuselage);
  paintExtra(d, 'wing', parts.wing, parts.aileronLeft, parts.aileronRight);
  paintExtra(d, 'tailplane', parts.tailplane, parts.elevator);
  paintExtra(d, 'fin', parts.fin, parts.rudder);
  // Separate smoked bubble with a narrow base rail on the raised turtle deck.
  const bubble = loft(37, 36, (i, angle) => {
    const t = i / 36;
    const r = Math.sin(t * Math.PI) ** .65;
    return [.098 - .61 * t, .086 + t * .017 + .126 * r * Math.cos(angle),
      .084 * r * Math.sin(angle)];
  });
  mount(model.group, 'bubble', bubble, standard(0x244662, .17, .33));
  for (const side of [-1, 1]) {
    const inlet = rod([.554, 0, side*.061], [.579, 0, side*.061], .019, .016, 24);
    mount(model.group, 'intake', inlet, standard(0x181b25, .55));
  }
  rotor(model);
  const hub = model.propeller.getObjectByName('spinner') as Mesh | undefined;
  if (hub !== undefined) {
    hub.geometry = spinner(d.noseX - d.propeller.stationX, d.propeller.radius * 0.17);
    hub.material = standard(0xd3262e, 0.3, 0.08);
  }
  mainGear(model);
  return {
    ...model,
    cockpitSeat: new Vector3(-0.18, 0.16, 0),
  };
}
