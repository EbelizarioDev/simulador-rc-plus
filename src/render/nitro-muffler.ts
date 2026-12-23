import { QuadraticBezierCurve3, TubeGeometry, Vector3 } from 'three';
import type { AirframeModel } from './airframe';
import type { AirframeDimensions } from './geometry';
import { mount, rod, standard, turn } from './model-parts';

/**
 * The drawn 1220 is slimmer in front than the flight data's fuselage and its cowl starts
 * further behind the propeller, so its engine sits aft of where the others have it.
 */
const engineBay = ({ profile, length, fuselageWidth }: AirframeDimensions) =>
  profile.textureStem === 'ranger' ? { aft: .25 * length, side: .39 * fuselageWidth } : { aft: .18 * length, side: fuselageWidth / 2 };

/** Aft end of the pipe in model axes (+x forward, +z starboard), also the smoke origin. */
export function mufflerOutlet(d: AirframeDimensions): Vector3 {
  const bay = engineBay(d);
  return new Vector3(
    d.propeller.stationX - bay.aft,
    -.18 * d.fuselageHeight,
    -bay.side - .025 * d.length,
  );
}

export function mountNitroMuffler({ group, dimensions: d }: AirframeModel): void {
  const { x, y, z } = mufflerOutlet(d);
  const r = .016 * d.length;
  const silver = standard(0xb9bbbd, .52, .43);
  // Revolve from the aft neck to the rounded front cap, with a raised joint around the casing.
  const casing = turn([
    [0, 0], [.36, 0], [.53, .025], [.89, .12], [.99, .16], [1, .2],
    [1, .68], [1.055, .69], [1.055, .715], [1, .725], [1, .86],
    [.97, .9], [.85, .94], [.6, .98], [.35, .995], [0, 1],
  ], r, 8 * r).rotateY(Math.PI / 2).translate(x + 1.2 * r, y, z);
  mount(group, 'nitroMuffler', casing, silver);
  mount(group, 'mufflerOutlet', rod([x, y, z], [x + 1.3 * r, y, z], .32 * r), standard(0x383838, .64));

  const elbow = new QuadraticBezierCurve3(
    new Vector3(x + 8.8 * r, y + .65 * r, -d.fuselageWidth * .2),
    new Vector3(x + 8.8 * r, y + .65 * r, z),
    new Vector3(x + 7.4 * r, y, z),
  );
  mount(group, 'mufflerManifold', new TubeGeometry(elbow, 12, .42 * r, 12), silver);
}
