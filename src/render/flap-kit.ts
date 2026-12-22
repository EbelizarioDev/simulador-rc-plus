import { BoxGeometry, Vector3, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AirframeModel } from './airframe';
import { linkFlap } from './flap-motion';
import { mount, rod, standard } from './model-parts';

/** The wing the small parts were sized on. */
const REFERENCE_CHORD_M = .187;

/** The wing the kit goes on, whose panels are already cut and hinged. */
export interface FlapSeat {
  /** The hinge line at a station: the middle of the section there and half its thickness. */
  readonly hinge: (absZ: number) => { x: number; y: number; half: number };
  readonly halfAt: (x: number, absZ: number) => number;
}

/**
 * Fit the flap kit's hinges, servos and rods to a wing that left the factory without flaps.
 *
 * The panels are cut out of the drawn wing where it is built (`ranger-shapes.ts`), between `rootZ`,
 * just outside the fuselage, and the outer end the flap group declares, so whatever paints the wing
 * paints them with the colour that was there.
 */
export function fitFlapKit(model: AirframeModel, rootZ: number, { hinge, halfAt }: FlapSeat): AirframeModel {
  const { group, flaps, dimensions: d } = model;
  if (!flaps || !d.flaps) throw new Error('fitFlapKit: this aircraft declares no flaps');
  const { outerZ } = d.flaps;
  const k = d.wing.rootChord/REFERENCE_CHORD_M;

  const nylon = standard(0x4a5159,.5);
  const knuckles: BufferGeometry[] = [], plates: BufferGeometry[] = [];
  const updates: (() => void)[] = [];
  for (const side of [1,-1] as const) {
    const flap = side > 0 ? flaps.right : flaps.left;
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
