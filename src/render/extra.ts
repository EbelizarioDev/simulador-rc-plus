import { Vector3, type Mesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import type { AirframeModel } from './airframe';
import { extraSpinner, shapeExtra, springGear, wheelPant } from './extra-shapes';
import { EXTRA_TRIM, paintExtra, trimExtra, type PaintChoice } from './extra-skin';
import { mount, rotor, standard } from './model-parts';
import { fitTailWheel } from './tail-wheel';

/**
 * Finish the Extra 300 on the shared rig: its own hull with the canopy in one skin, mid wing, tall square
 * tail, sprung gear in pants, tail wheel, and two liveries. The rig keeps the throws, the wheels and the
 * detachable pieces, so every control surface moves and breaks like the other aircraft's.
 */
export function finishExtra(model: AirframeModel): AirframeModel {
  const { parts, dimensions: d, group } = model;
  for (const piece of [parts.externalHardware, parts.cabin, parts.canopy, parts.canopyFrame,
    parts.fuselageStripe, parts.panelLines, parts.wingTipCheckers, parts.wingStruts]) {
    piece.visible = false;
  }
  const { at } = shapeExtra(model);
  const choice: PaintChoice = { value: 0 };
  paintExtra(d, at, choice, 'body', parts.fuselage);
  paintExtra(d, at, choice, 'wing', parts.wing, parts.aileronLeft, parts.aileronRight);
  paintExtra(d, at, choice, 'tailplane', parts.tailplane, parts.elevator);
  paintExtra(d, at, choice, 'fin', parts.fin, parts.rudder);

  rotor(model);
  const trim = {
    spinner: standard(EXTRA_TRIM.spinner[0], .3, .08),
    pants: standard(EXTRA_TRIM.pants[0], .4, .04),
    legs: standard(EXTRA_TRIM.legs[0], .42, .06),
  };
  const hub = model.propeller.getObjectByName('spinner') as Mesh;
  hub.geometry = extraSpinner(d, at);
  hub.material = trim.spinner;
  parts.mainGear.geometry = springGear(d, at);
  parts.mainGear.material = trim.legs;
  mount(group, 'wheelPants', mergeGeometries([wheelPant(d, -1), wheelPant(d, 1)]), trim.pants);
  fitTailWheel(model);
  return {
    ...model,
    cockpitSeat: new Vector3(at.x(690), at.y(322), 0),
    setClassicPaint(enabled) {
      choice.value = enabled ? 1 : 0;
      trimExtra(choice, trim);
    },
  };
}
