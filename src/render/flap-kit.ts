import { BoxGeometry, Vector3, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AirframeModel } from './airframe';
import { local } from './cub-wing';
import { linkFlap } from './flap-motion';
import { closedLoft, panelPlanformAt, wingGeometry, wingSkinAt } from './geometry';
import { mount, rod, standard } from './model-parts';

/** The wing the small parts were sized on. */
const REFERENCE_CHORD_M = .187;

/** A wing whose panels are already cut and hinged: the kit then only adds its fittings. */
export interface FlapSeat {
  /** The hinge line at a station: the middle of the section there and half its thickness. */
  readonly hinge: (absZ: number) => { x: number; y: number; half: number; leadingX: number; chord: number };
  readonly halfAt: (x: number, absZ: number) => number;
}

/**
 * Fit the flap kit to a wing that left the factory without flaps.
 *
 * Everything is placed from the airframe's dimensions: the wing's planform and section, and the chord
 * and span the flap group declares. The trailing edge is cut out between `rootZ`, just outside the
 * fuselage, and the declared outer end, and the same section goes back in as a separate panel with a
 * round nose on the hinge line. The panels are the model's own flap meshes, so whatever paints the
 * wing paints them with the colour that was there.
 */
export function fitFlapKit(model: AirframeModel, rootZ: number, seat?: FlapSeat): AirframeModel {
  const { group, parts, flaps, dimensions: d } = model;
  if (!flaps || !d.flaps) throw new Error('fitFlapKit: this aircraft declares no flaps');
  const { wing } = d;
  const { outerZ } = d.flaps;
  const hinge = seat?.hinge ?? ((z: number) => {
    const { leadingX, chord } = panelPlanformAt(wing,z);
    const x = d.flaps!.hingeX;
    const { middle, half } = wingSkinAt(wing,(leadingX-x)/chord,z);
    return { x, y: middle, half, leadingX, chord };
  });
  const halfAt = seat?.halfAt ?? ((x: number, z: number) => {
    const { leadingX, chord } = panelPlanformAt(wing,z);
    return wingSkinAt(wing,(leadingX-x)/chord,z).half;
  });
  const k = wing.rootChord/REFERENCE_CHORD_M;
  const gap = .0007*k, slit = .0009*k;
  if (!seat) parts.wing.geometry = wingGeometry(d,{ innerZ: rootZ, outerZ, keep: (z) => {
    const { x, half, leadingX, chord } = hinge(z);
    return (leadingX-x-half-gap)/chord;
  } });

  const panel = (side: 1 | -1): BufferGeometry => closedLoft([0,.25,.5,.75,1].map((t) => {
    const z = rootZ+slit+(outerZ-rootZ-2*slit)*t;
    const { x, y, half, leadingX, chord } = hinge(z);
    const from = (leadingX-x)/chord;
    const at = (u: number, up: 1 | -1) =>
      new Vector3(leadingX-u*chord,y+up*(u<1 ? Math.max(.0004*k,wingSkinAt(wing,u,z).half) : .0006*k),side*z);
    const nose = Array.from({ length: 9 },(_,i) => {
      const a = Math.PI*(.5-i/8);
      return new Vector3(x+half*Math.cos(a),y+half*Math.sin(a),side*z);
    });
    const aft = [.3,.6,.85,1].map((f) => from+(1-from)*f);
    return [...nose, ...aft.map((u) => at(u,-1)), ...aft.reverse().map((u) => at(u,1))];
  }));

  const nylon = standard(0x4a5159,.5);
  const knuckles: BufferGeometry[] = [], plates: BufferGeometry[] = [];
  const updates: (() => void)[] = [];
  for (const side of [1,-1] as const) {
    const flap = side > 0 ? flaps.right : flaps.left;
    if (!seat) local(flap,panel(side));
    for (const t of [.1,.5,.9]) {
      const z = rootZ+(outerZ-rootZ)*t;
      const { x, y, half } = hinge(z);
      const wide = .0028*k;
      knuckles.push(rod([x,y,side*z-wide],[x,y,side*z+wide],half+.0006*k,half+.0006*k,20));
      // The fixed leaf lies on both skins of the wing.
      const leaf = .012*k, middle = x+half+leaf*.42;
      const skin = halfAt(middle,z);
      for (const up of [1,-1]) {
        knuckles.push(new BoxGeometry(leaf,.0008*k,2*wide).translate(middle,y+up*(skin+.0002*k),side*z));
      }
    }
    const z = rootZ+(outerZ-rootZ)*.3;
    const at = hinge(z);
    const servoX = at.x+.05*k;
    const under = halfAt(servoX,z);
    plates.push(new BoxGeometry(.026*k,.0012*k,.014*k).translate(servoX+.004*k,at.y-under-.0002*k,side*z));
    updates.push(linkFlap(group,{
      flap, scale: k, arm: under+.0095*k,
      hinge: new Vector3(at.x,at.y,side*z), servo: new Vector3(servoX,at.y,side*z),
    }));
  }
  mount(group,'flap-hinges',mergeGeometries(knuckles),nylon);
  mount(group,'flap-servo-covers',mergeGeometries(plates),standard(0x31363d,.6));
  const follow = () => { for (const update of updates) update(); };
  follow();
  return {
    ...model,
    update(state,dt,controls) {
      model.update(state,dt,controls);
      follow();
    },
  };
}
