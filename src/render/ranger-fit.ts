import type { Vector3 } from 'three';
import { RANGER_PROFILE, panelPlanformAt, type AirframeDimensions } from './geometry';

// The 1220 the shapes and the paint in ranger.ts and ranger-skin.ts were drawn on.
const DRAWN = {
  length: .947, leadingEdge: .055, tail: -.6079, wingY: .09724691967540978,
  hullWidth: .13542, span: 1.22, wingChord: .18666, tailSpan: .42, tailChord: .10714285714285714,
  finArea: .022, wheel: .028, propRadius: .127,
} as const;

type Project = (point: Vector3) => void;

/**
 * Carry the 1220's drawing onto another size of the same model.
 *
 * Each part follows its own dimension: the hull its length, cabin width and wing height, the fin
 * its area, the panels their span and chord, and the small parts the wheel or the propeller they
 * belong to. On the 1220 every ratio is exactly one and no coordinate is touched.
 */
export interface RangerFit {
  readonly drawn: boolean;
  /** Station along the fuselage, measured from the wing's leading edge. */
  readonly long: (x: number) => number;
  readonly length: number;
  readonly height: number;
  readonly width: number;
  readonly span: number;
  readonly fin: number;
  readonly wheel: number;
  readonly noseWheel: number;
  readonly prop: number;
  /** From this size back to the 1220's coordinates, where the paint is declared. */
  readonly paint?: Readonly<Record<'body' | 'wing' | 'tail' | 'fin', Project>>;
}

export function rangerFit(d: AirframeDimensions): RangerFit {
  if (d.profile === RANGER_PROFILE) {
    return { drawn: true, long: (x) => x, length: 1, height: 1, width: 1, span: 1, fin: 1,
      wheel: 1, noseWheel: 1, prop: 1 };
  }
  const { wing, tailplane } = d;
  const length = d.length / DRAWN.length;
  const height = wing.midPlaneY / DRAWN.wingY;
  const width = d.fuselageWidth / DRAWN.hullWidth;
  const span = wing.span / DRAWN.span;
  const fin = Math.sqrt(d.fin.area / DRAWN.finArea);
  const tailChord = tailplane.rootChord / DRAWN.tailChord;
  return {
    drawn: false,
    long: (x) => wing.leadingEdgeX + (x - DRAWN.leadingEdge) * length,
    length, height, width, span, fin,
    wheel: d.gear.wheelRadius / DRAWN.wheel,
    noseWheel: d.gear.thirdWheelRadius / DRAWN.wheel,
    prop: d.propeller.radius / DRAWN.propRadius,
    paint: {
      body: (p) => {
        p.set(DRAWN.leadingEdge + (p.x - wing.leadingEdgeX) / length, p.y / height, p.z / width);
      },
      wing: (p) => {
        const { leadingX, chord } = panelPlanformAt(wing, Math.abs(p.z));
        p.set(DRAWN.leadingEdge - (leadingX - p.x) / chord * DRAWN.wingChord,
          DRAWN.wingY + p.y - wing.midPlaneY, p.z / span);
      },
      tail: (p) => {
        p.set(DRAWN.tail + (p.x - d.tailX) / tailChord, p.y, p.z / (tailplane.span / DRAWN.tailSpan));
      },
      fin: (p) => { p.set(DRAWN.tail + (p.x - d.tailX) / fin, p.y / fin, p.z); },
    },
  };
}
