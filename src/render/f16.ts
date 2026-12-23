import { Color, DoubleSide, Group, Mesh, MeshPhysicalMaterial, SphereGeometry, Vector3 } from 'three';
import type { AirframeModel } from './airframe';
import type { PaintChoice } from './extra-skin';
import { canopy, fanRotor, gear, intakeDuct, nozzle, noseLeg, office, shapeF16, stores } from './f16-shapes';
import { F16_TRIM, paintF16 } from './f16-skin';
import { loft, mount, rod, standard, turn } from './model-parts';

/**
 * Finish the F-16 on the shared rig: its own blended hull, chin intake, cropped delta, stabilators, tall fin
 * and nozzle, with a fan inside where the others carry a propeller. The rig keeps the throws, the wheels and
 * the detachable pieces.
 */
export function finishF16(model: AirframeModel): AirframeModel {
  const { parts, dimensions: d, group } = model;
  for (const piece of [parts.externalHardware, parts.cabin, parts.canopy, parts.canopyFrame, parts.fuselageStripe,
    parts.panelLines, parts.wingTipCheckers, parts.wingStruts, parts.propellerTips]) piece.visible = false;
  const kit = shapeF16(model), { at, k } = kit;
  const choice: PaintChoice = { value: 0 };
  paintF16(d, choice, 'body', parts.fuselage);
  paintF16(d, choice, 'wing', parts.wing, parts.aileronLeft, parts.aileronRight);
  paintF16(d, choice, 'tail', parts.tailplane, parts.elevator);
  paintF16(d, choice, 'fin', parts.fin, parts.rudder);

  const trim = { pitot: standard(F16_TRIM.pitot[0], .5, .2), struts: standard(F16_TRIM.struts[0], .38, .35),
    doors: standard(F16_TRIM.doors[0], .6), frame: standard(F16_TRIM.frame[0], .55) };
  mount(group, 'pitot', rod(at(0, -20.6, 0), at(37, -20.8, 0), .8 * k, 1.5 * k, 10), trim.pitot);
  const black = standard(0x0a0c0f, .95);
  black.side = DoubleSide;
  mount(group, 'intakeDuct', intakeDuct(kit), black).castShadow = false;
  const metal = mount(group, 'nozzle', nozzle(kit), trim.struts);
  const steel = paintF16(d, choice, 'nozzle', metal);
  steel.side = DoubleSide;

  const { glass, frame } = canopy(kit);
  mount(group, 'canopyRail', frame, trim.frame);
  const tinted = new MeshPhysicalMaterial({ color: 0x55616b, roughness: .05, metalness: 0, transparent: true, opacity: .34,
    side: DoubleSide, depthWrite: false, clearcoat: 1, clearcoatRoughness: .04 });
  const bubble = mount(group, 'bubble', glass, tinted);
  bubble.castShadow = false;
  bubble.renderOrder = 2;
  for (const [name, geometry, colour] of office(kit)) mount(group, name, geometry, standard(colour, name === 'visor' ? .15 : .7));

  fitFan(model);
  const { struts, doors } = gear(d, kit);
  parts.mainGear.geometry = struts;
  parts.mainGear.material = trim.struts;
  mount(group, 'gearDoors', doors, trim.doors);
  const leg = model.steer.getObjectByName('noseLeg') as Mesh;
  leg.geometry = noseLeg(d, kit);
  leg.material = trim.struts;
  for (const [tyre, hub, radius, half] of [
    [model.wheels.mainLeft, model.wheelHubs.mainLeft, d.gear.wheelRadius, d.gear.wheelWidth / 2],
    [model.wheels.mainRight, model.wheelHubs.mainRight, d.gear.wheelRadius, d.gear.wheelWidth / 2],
    [model.thirdWheel, model.thirdWheelHub, d.gear.thirdWheelRadius, d.gear.thirdWheelWidth / 2],
  ] as const) {
    tyre.geometry = turn([[.6, -.7], [.72, -.92], [.88, -.9], [.97, -.6], [1, -.2], [1, .2], [.97, .6], [.88, .9], [.72, .92], [.6, .7]], radius, half);
    hub.geometry = turn([[.06, -.72], [.2, -.72], [.24, -.5], [.52, -.46], [.6, -.74], [.63, -.7], [.63, .7], [.6, .74], [.52, .46], [.24, .5], [.2, .72], [.06, .72]], radius, half);
  }

  const lights = [[parts.navLightLeft, 722, 9, -335], [parts.navLightRight, 722, 9, 335], [parts.navLightTail, 1087, 262.5, 0]] as const;
  for (const [lens, s, h, z] of lights) lens.position.set(...at(s, h, z));
  const landing = mount(group, 'landing-light', new SphereGeometry(3.4 * k, 14, 10), standard(0xeef2f4, .15));
  (landing.material as ReturnType<typeof standard>).emissive = new Color(0xfff2d0);
  (landing.material as ReturnType<typeof standard>).emissiveIntensity = .25;
  landing.position.set(...at(357, -92, 0));

  const load = new Group();
  load.name = 'stores';
  // Between the pylons at 236 and 296 mm. The outer one is on the tip break.
  load.userData.pylonBreak = 266 * k;
  const { grey, pale, dark } = stores(model, kit);
  mount(load, 'tanks', grey, standard(0x737f88, .62));
  mount(load, 'missiles', pale, standard(0xd9dcde, .5));
  mount(load, 'missileFins', dark, standard(0x343a41, .6));
  group.add(load);
  let damage: Parameters<AirframeModel['setDamage']>[0];
  function setStores(fitted: boolean): void {
    if (load.visible === fitted) return;
    model.pieces.dispose();
    load.visible = fitted;
    model.setDamage(damage);
  }

  return {
    ...model,
    cockpitSeat: new Vector3(...at(283, 61, 0)),
    setClassicPaint(enabled) {
      setStores(!enabled);
      choice.value = enabled ? 1 : 0;
      for (const name of Object.keys(F16_TRIM) as (keyof typeof F16_TRIM)[]) trim[name].color.setHex(F16_TRIM[name][choice.value]!);
    },
    setStores,
    setDamage(next) {
      damage = next;
      model.setDamage(next);
    },
  };
}

/** The rotor deep in the tail pipe, with its stator and tail cone. It turns, blurs and stops with the rig's own propeller. */
function fitFan(model: AirframeModel): void {
  const { propeller, parts, dimensions: { propeller: p } } = model;
  const { blades, hub } = fanRotor({ prop: p });
  propeller.position.set(p.stationX, .005, 0);
  parts.propellerDisc.position.copy(propeller.position);
  const rotor = propeller.getObjectByName('propellerBlades') as Mesh;
  rotor.geometry = blades;
  const dark = rotor.material as ReturnType<typeof standard>;
  dark.color.setHex(0x3a3f45);
  dark.side = DoubleSide;
  mount(propeller, 'fanHub', hub, standard(0xb9bec3, .3, .6)).castShadow = false;
  const r = p.radius, middle = propeller.position;
  // Ahead of the rotor there is only the dark of the duct.
  const wall = loft(2, 40, (i, a) => [middle.x + .008, middle.y + (i ? 1.06 : .02) * r * Math.cos(a), (i ? 1.06 : .02) * r * Math.sin(a)]);
  const shade = standard(0x08090b, 1);
  shade.side = DoubleSide;
  mount(model.group, 'fanWall', wall, shade).castShadow = false;
}
