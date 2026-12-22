import { Mesh, Vector3, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AirframeModel } from './airframe';
import { paintPanels } from './airframe-paint';
import { loft, mount, rod, rotor, standard, TAU } from './model-parts';

const ORANGE = 'vec3 orange = vec3(1.,.107,.012);';
const BODY = /* glsl */ `
${ORANGE}
paint = mix(white,orange,max(edge(x-.206),rangeMask(x,-.582,-.48)));
paint = mix(paint,ink,rangeMask(x,.061,.304)*edge(y-.064)*edge(.052-z));
paint = mix(paint,ink,band(x+.459,.006));
paint *= 1.-.42*band(x-.225,.001);
paint *= 1.-.22*band(y+.04,.00065);
`;
const WING = /* glsl */ `
${ORANGE}
paint = mix(white,orange,edge(z-.449));
paint = mix(paint,ink,band(z-.427,.006));
paint = mix(paint,ink,rangeMask(z,.076,.144)*rangeMask(x,-.164,.026));
float hinge = mix(-.06774,-.07407,edge(z-.407));
paint *= 1.-.42*band(x-hinge,.00085)*rangeMask(z,.115,.648);
paint *= 1.-.46*max(band(z-.42,.0008),band(z-.392,.0008))*edge(hinge-x);
`;

export function finishT28(model: AirframeModel): AirframeModel {
  const { group, dimensions: d, parts: p, flaps } = model;
  if (!flaps) throw new Error('Missing T-28 flaps');
  for (const mesh of [p.cabin,p.canopy,p.canopyFrame,p.fuselageStripe,p.externalHardware,
    p.panelLines,p.wingStruts,p.wingTipCheckers]) mesh.visible = false;
  // A recessed face and rolled lip ahead of the radial engine.
  const sections = [
    [.318,.001,0],[.318,.073,0],[.339,.076,0],[.342,.083,0],[.337,.093,0],
    [.318,.099,0],[.235,.102,0],[.216,.102,0],[.204,.094,0],[.111,.094,-.002],
    [.04,.093,-.003],[-.121,.088,.001],[-.265,.076,.004],[-.399,.06,.009],
    [-.582,.038,.012],[-.7,.023,.006],[d.tailX,.012,0],[d.tailX,.001,0],
  ] as const;
  p.fuselage.geometry = loft(sections.length,44,(i,a) => {
    const [x,r,y] = sections[i]!;
    return [x,y+r*Math.cos(a),r*Math.sin(a)*(i>8 ? .94 : 1)];
  });
  paintPanels(d,'body',BODY,p.fuselage);
  paintPanels(d,'wing',WING,p.wing,p.aileronLeft,p.aileronRight,flaps.left,flaps.right);
  paintPanels(d,'tail',ORANGE+`
    paint = mix(white,orange,max(edge(z-.139),edge(y-.064)));
    paint = mix(paint,ink,band(y-.173,.007));
  `,p.fin,p.rudder,p.tailplane,p.elevator);
  const dark = standard(0x212631,.42,.24);
  const metal = standard(0x959da3,.32,.52);
  mount(group,'radial',rod([.314,0,0],[.327,0,0],.076,.076,44),dark);
  const heads: BufferGeometry[] = [];
  for (let n=0;n<9;n++) {
    heads.push(rod([.326,.031,0],[.326,.07,0],.007,.011,8).rotateX(n*TAU/9));
  }
  mount(group,'rockerCovers',mergeGeometries(heads),metal);
  // Tandem greenhouse. Frames follow the shell even where the rear deck narrows.
  const canopy = loft(47,36,(i,a) => {
    const t = i/46;
    const r = Math.sin(Math.PI*t)**.56;
    return [.133-.485*t,.064+.012*t+.12*r*Math.cos(a),.071*r*Math.sin(a)];
  });
  const glass = mount(group,'tandem',canopy,dark);
  paintPanels(d,'glazing',`
    glass = edge(y-.091)*(1.-max(band(x-.056+.29*(y-.102),.005),
      max(band(x+.103,.005),band(x+.269-.22*(y-.1),.004))));
    paint = mix(white,vec3(.019,.043,.065)+.08*smoothstep(.09,.18,y),glass);
  `,glass);
  const legs: BufferGeometry[] = [];
  const g = d.gear;
  for (const s of [-1,1]) {
    const z = s*(g.halfTrack-.014);
    legs.push(rod([-.05,-.024,z],[g.mainStationX,g.axleY,z],.007,.0045));
    legs.push(rod([g.mainStationX,g.axleY,z],[g.mainStationX,g.axleY,s*g.halfTrack],.005));
  }
  p.mainGear.geometry = mergeGeometries(legs);
  p.mainGear.material = metal;
  // The nose fork follows the steering group, with both arms outside the tyre.
  const fork = model.steer.getObjectByName('noseLeg') as Mesh;
  const crown = g.thirdAxleY + 1.17 * g.thirdWheelRadius;
  const half = g.thirdWheelWidth / 2 + .003;
  const arms = [rod([-.021,-.065,0],[0,crown,0],.007,.005)];
  for (const side of [-1,1]) {
    arms.push(rod([0,crown,0],[0,crown,side*half],.004));
    arms.push(rod([0,crown,side*half],[0,g.thirdAxleY,side*half],.0035));
  }
  arms.push(rod([0,g.thirdAxleY,-half],[0,g.thirdAxleY,half],.004));
  fork.geometry = mergeGeometries(arms);
  fork.material = metal;
  for (const light of [p.navLightLeft,p.navLightRight]) light.position.x = .003;
  rotor(model);
  const spinner = model.propeller.getObjectByName('spinner') as Mesh;
  spinner.geometry.scale((d.noseX-d.propeller.stationX)/(2*d.propeller.hubLength),1,1);
  spinner.material = metal;
  return { ...model, cockpitSeat: new Vector3(-.043,.128,0) };
}
