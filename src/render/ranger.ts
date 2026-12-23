import { Vector3 } from 'three';
import type { Aircraft } from '../core/aircraft';
import { buildRig, type AirframeModel } from './airframe';
import { finishOtter } from './otter';
import { finishCub } from './cub';
import { finishCubV2 } from './super-cub-v2';
import { finishJ3 } from './j3';
import { finishT28 } from './trojan';
import { finishExtra } from './extra';
import { finishF16 } from './f16';
import { finishMustang } from './mustang';
import {
  RANGER_1220_DRAWING, RANGER_1800_DRAWING, RANGER_850_DRAWING, type RangerDrawing, type RangerSize,
} from './ranger-drawings';
import { paintDrawnRanger } from './ranger-livery';
import { fitSpinner, shapeRanger } from './ranger-shapes';
import { rotor } from './model-parts';
import { mountNitroMuffler } from './nitro-muffler';

const DRAWINGS: Readonly<Record<RangerSize, RangerDrawing>> = {
  ranger: RANGER_1220_DRAWING, ranger850: RANGER_850_DRAWING, ranger1800: RANGER_1800_DRAWING,
};

/** Build on the common flight rig. Every Ranger is drawn from its own manual, and tools/fit can
 * still reproduce the original reference model with buildAirframe. */
export function buildFlightModel(aircraft: Aircraft): AirframeModel {
  const model = buildRig(aircraft);
  const { parts: p, dimensions: { profile, wing } } = model;
  if (aircraft.powerplant?.kind === 'nitro' && profile.textureStem !== 'trojan') mountNitroMuffler(model);
  if (profile.textureStem === 'twinOtter') return finishOtter(model);
  if (profile.textureStem === 'cub') return finishCub(model);
  if (profile.textureStem === 'cubV2') return finishCubV2(model);
  if (profile.textureStem === 'j3') return finishJ3(model);
  if (profile.textureStem === 'trojan') return finishT28(model);
  if (profile.textureStem === 'extra') return finishExtra(model);
  if (profile.textureStem === 'f16') return finishF16(model);
  if (profile.textureStem === 'mustang') return finishMustang(model, aircraft);
  // These details are integrated in the shell and its paint.
  for (const piece of [p.cabin,p.canopy,p.canopyFrame,p.wingTipCheckers,p.panelLines,p.fuselageStripe,p.externalHardware]) {
    piece.visible = false;
  }
  const size = profile.textureStem, drawing = DRAWINGS[size];
  const shape = shapeRanger(model,drawing,size);
  rotor(model);
  fitSpinner(model,drawing);
  paintDrawnRanger(model,shape,size);
  // Behind the front pillar, with the eye level with the side windows.
  return { ...shape.model, cockpitSeat: new Vector3(wing.leadingEdgeX-.3*wing.rootChord,.62*wing.midPlaneY,0) };
}
