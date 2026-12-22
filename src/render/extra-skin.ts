import type { Mesh } from 'three';
import type { AirframeDimensions } from './geometry';
import { paintPanels } from './airframe-paint';

const BODY = /* glsl */ `
paint = white;
float belt = .015 - .024*x - .039*sin(4.*x + .3);
paint = mix(paint, blue, edge(belt - y - .023));
paint = mix(paint, red, band(y - belt, .014));
paint = mix(paint, blue, band(y - belt - .023, .003));
paint = mix(paint, red, edge(x - propX + .12));
paint *= 1. - .42*band(x - propX + .155, .001);
paint = mix(paint, ink, edge(y - .093)*rangeMask(x, .06, .409));
`;

const WING = /* glsl */ `
float r = abs(z);
float ray = (x + .29) / (.08 + r);
float top = edge(y - wingY);
paint = mix(white, blue, edge(.074-ray));
paint = mix(paint, red, band(ray - .153,.046));
paint = mix(paint, blue, band(ray - .283,.046));
paint = mix(paint, red, band(ray - .445,.065));
paint = mix(paint, blue, band(ray - .683,.094));
paint = mix(paint, red, edge(ray - .91));
paint = mix(mix(white,blue,edge(r-.69)),paint,top);
paint = mix(paint, white, edge(r-.91));
paint = mix(paint, red, edge(r-.933));
paint = mix(paint, blue, edge(r-.98));
`;

const TAILPLANE = /* glsl */ `
float ray = (x + 1.17)/(.055 + abs(z));
paint = mix(white,blue,band(ray-.19,.10));
paint = mix(paint,red,band(ray-.54,.15));
paint = mix(paint,blue,edge(abs(z)-.34));
`;

const FIN_BODY = /* glsl */ `
float ray = (x + 1.17)/(.07 + y);
paint = mix(white,blue,band(ray-.095,.06));
paint = mix(paint,red,band(ray-.30,.09));
paint = mix(paint,blue,band(ray-.65,.12));
paint = mix(paint,red,edge(y-.39));
`;

const DYES = { body: BODY, wing: WING, tailplane: TAILPLANE, fin: FIN_BODY } as const;

export type ExtraPaintFamily = keyof typeof DYES;

/** The aerobatic monoplane's continuous paint: white with red/blue sunburst and trim. */
export function paintExtra(
  dimensions: AirframeDimensions,
  family: ExtraPaintFamily,
  ...meshes: Mesh[]
): void {
  paintPanels(dimensions, family, DYES[family], ...meshes);
}
