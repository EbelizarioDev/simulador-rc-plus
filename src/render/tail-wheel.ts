import type { BufferGeometry, Mesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AirframeModel } from './airframe';
import { mount, rod, standard } from './model-parts';

/** The hull's underside on the centreline at a station, read off whatever hull is mounted. */
export function undersideAt(hull: BufferGeometry, x: number): number {
  const p = hull.getAttribute('position');
  const lows = new Map<number,number>();
  for (let i = 0; i < p.count; i++) {
    const at = Math.round(p.getX(i)*1e5)/1e5;
    lows.set(at,Math.min(lows.get(at) ?? Infinity,p.getY(i)));
  }
  const line = [...lows].sort((a,b) => a[0]-b[0]);
  const next = line.findIndex(([at]) => at >= x);
  if (next < 0) return line.at(-1)![1];
  if (next === 0) return line[0]![1];
  const [x0,y0] = line[next-1]!, [x1,y1] = line[next]!;
  return y0+(y1-y0)*(x-x0)/(x1-x0);
}

/**
 * The tail wheel of a taildragger conversion: a flat spring screwed under the stern, and a fork that
 * turns with the pedal. Sized by its own tyre and set against the hull that is there.
 */
export function fitTailWheel(model: AirframeModel): void {
  const { group, steer, parts, dimensions: { gear: g } } = model;
  const r = g.thirdWheelRadius, half = g.thirdWheelWidth/2;
  const steel = standard(0xb4bbc0,.32,.68), dark = standard(0x2b2e34,.5,.3);
  const x = g.thirdStationX, axle = g.thirdAxleY;
  const crown = axle+1.14*r, plate = .09*r;

  // From two screws ahead of the wheel to the pivot above it, just clear of the skin.
  const front = x+4.6*r;
  const strap = [front,x+2.9*r].map((at) => [at,undersideAt(parts.fuselage.geometry,at)-plate*.6] as const);
  const flat = (from: readonly [number,number], to: readonly [number,number]) =>
    rod([from[0],from[1],0],[to[0],to[1],0],plate*.55,plate*.55,10).scale(1,1,6);
  const end = [x,crown+plate] as const;
  mount(group,'tail-spring',mergeGeometries([flat(strap[0]!,strap[1]!),flat(strap[1]!,end)]),steel);
  mount(group,'tail-spring-screws',mergeGeometries([.8,.15].map((t) => {
    const at = strap[1]![0]+(front-strap[1]![0])*t;
    const y = strap[1]![1]+(strap[0]![1]-strap[1]![1])*t;
    return rod([at,y,0],[at,y-plate*1.2,0],.17*r,.15*r,12);
  })),dark);

  // Everything below turns about the wheel's own station, which is the steering group's origin.
  const fork = steer.getObjectByName('tailLeg') as Mesh;
  const arm = half+.14*r;
  const pieces = [
    rod([0,crown+plate*1.7,0],[0,crown-plate,0],.24*r,.24*r,14),
    rod([0,crown,-arm],[0,crown,arm],.13*r,.13*r,10),
    // The tiller the rudder springs hook on.
    rod([.05*r,crown+plate*.2,-1.5*r],[.05*r,crown+plate*.2,1.5*r],.085*r,.085*r,8),
  ];
  for (const s of [-1,1]) {
    pieces.push(rod([0,crown,s*arm],[0,axle,s*arm],.13*r,.11*r,10),
      rod([0,axle,s*half*.9],[0,axle,s*(arm+.16*r)],.13*r,.13*r,8));
  }
  fork.geometry = mergeGeometries(pieces);
  fork.material = dark;
}
