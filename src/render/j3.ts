import { Vector3, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AirframeModel } from './airframe';
import { fuselageTopAt } from './geometry';
import { paintPanels } from './airframe-paint';
import { loft, mount, rod, standard } from './model-parts';

const YELLOW = 'paint = vec3(1.,.535,.006);';
const BODY = /* glsl */ `
${YELLOW}
// A tapered bolt with a reverse step just behind the door.
float bolt = -.014 - .081*x + .026*min(0., x+.19);
float width = .009 + .014*x;
float flash = band(y-bolt,width)*edge(x+.19) + band(y-bolt-.012,width)*edge(-x-.138);
flash = max(flash,band(y+.28*(x+.18),.007)*rangeMask(x,-.206,-.119));
paint = mix(paint,ink,clamp(flash,0.,1.)*rangeMask(x,-.56,.165));
// Windshield, tandem side glazing, rear quarter windows and split starboard door.
float sill = .013 + max(0.,-x-.115)*.7;
float pane = rangeMask(x,-.173,.12)*rangeMask(y,sill,.087);
pane *= 1.-band(x-.056+.32*(y-.05),.0035);
pane *= 1.-band(x+.04,.003);
pane *= 1.-band(x+.116-.28*(y-.03),.003);
glass = pane;
paint = mix(paint, vec3(.015,.047,.068)+.06*smoothstep(.02,.08,y),pane);
float door = max(abs(x-.005)-.048,abs(y+.013)-.023);
paint = mix(paint,ink,edge(vPaint.z-.037)*max(band(door,.0007),band(y,.001)*rangeMask(x,-.036,-.021)));
paint *= 1.-.52*band(x-.143,.0007);
`;
const FIN = /* glsl */ `
${YELLOW}
// Concentric roundel with a stylized rising sun and horizon.
vec2 p = vec2(x+.523,y-.118);
float r = length(p);
paint = mix(paint,ink,band(r-.027,.002));
paint = mix(paint,ink,edge(.021-r)*band(p.y+.006,.002));
paint = mix(paint,ink,edge(.013-r)*edge(p.y));
`;

export function finishJ3(model: AirframeModel): AirframeModel {
  const { parts: p, dimensions: d, group } = model;
  for (const mesh of [p.cabin,p.canopy,p.canopyFrame,p.panelLines,p.externalHardware,
    p.fuselageStripe,p.wingTipCheckers,p.wingStruts,p.propellerTips]) mesh.visible = false;
  const front = d.propeller.stationX - .014;
  // Keep both tail surfaces seated on the taper, including the curved fin root.
  const taper = Array.from({ length: 19 }, (_, i) => {
    const t = i / 18;
    const x = -.2 + t * (d.tailX + .2);
    // The stringered deck runs almost level from the wing to the fin.
    const deck = Math.max(fuselageTopAt(d,x)+.002, .083 - .1*(-.2-x));
    return [x, .038 - .036*t, deck, -.035 + .047*t] as const;
  });
  const sections = [
    [front,.001,0,-.001],[front,.03,.023,-.027],[.2,.041,.03,-.041],
    [.145,.046,.034,-.05],[.125,.048,.035,-.054],[.054,.052,d.cabin.roofY,-.059],
    [-.05,.052,d.cabin.roofY,-.054],[-.131,.045,d.cabin.roofY,-.045],
    ...taper,[d.tailX,.0001,.036,.035],
  ] as const;
  p.fuselage.geometry = loft(sections.length,36,(i,a) => {
    const [x,w,h,l] = sections[i]!;
    const power = (v:number) => Math.sign(v)*Math.abs(v)**(i<4 ? .74 : .36);
    return [x,(h+l)/2+(h-l)/2*power(Math.cos(a)),w*power(Math.sin(a))];
  });
  paintPanels(d,'cabin',BODY,p.fuselage);
  paintPanels(d,'fabric',YELLOW + `
    paint *= 1.-.45*band(x+${(-d.elevator.hingeX).toFixed(4)},.0008);
  `,p.tailplane,p.elevator);
  paintPanels(d,'wing',YELLOW + /* glsl */ `
    float rib = abs(fract((z-.061)/.041)-.5);
    paint *= 1.-.07*band(rib,.043)*rangeMask(z,.055,.58);
    paint *= 1.-.55*band(x+.0864,.0008)*rangeMask(z,.39,.565);
    paint *= 1.-.48*max(band(z-.39,.0007),band(z-.565,.0007))*edge(-x-.0864);
  `,p.wing,p.aileronLeft,p.aileronRight);
  for (const lamp of [p.navLightLeft,p.navLightRight]) lamp.position.x = -.035;
  paintPanels(d,'sun',FIN,p.fin,p.rudder);
  const dark = standard(0x222027,.43,.26);
  const yellow = standard(0xffc30e,.5);
  const braces: BufferGeometry[] = [], cylinders: BufferGeometry[] = [], fins: BufferGeometry[] = [];
  for (const s of [-1,1]) {
    for (const x of [.026,-.108]) {
      braces.push(rod([.018,-.041,s*.049],[x,.096,s*.405],.0028));
      braces.push(rod([x,.096,s*.236],[x*.58,.03,s*.236],.0014));
    }
    for (const x of [.17,.2]) {
      cylinders.push(rod([x,0,s*.03],[x,0,s*.054],.0095));
      for (let i=0;i<7;i++) {
        const z = .036+i*.003;
        fins.push(rod([x,0,s*z],[x,0,s*(z+.0013)],.0122));
      }
      // Finned head, then the pair of small rocker covers.
      fins.push(rod([x,0,s*.055],[x,0,s*.059],.0108,.0092));
      for (const y of [-.0048,.0048]) fins.push(rod([x,y,s*.058],[x,y,s*.063],.0038,.0032));
      cylinders.push(rod([x,0,s*.063],[x-.025,-.04,s*.04],.003));
    }
  }
  mount(group,'liftStruts',mergeGeometries(braces),yellow);
  mount(group,'cylinders',mergeGeometries(cylinders),dark);
  mount(group,'coolingFins',mergeGeometries(fins),standard(0x989592,.44,.6));
  // Two tubes per side meet at the axle; the bungee struts cross to a cabane under the belly.
  const g = d.gear, legs: BufferGeometry[] = [], bungees: BufferGeometry[] = [];
  const cabane = [.036,-.083,0] as const;
  for (const s of [-1,1]) {
    const axle = [g.mainStationX,g.axleY,s*(g.halfTrack-.012)] as const;
    for (const x of [.073,-.006]) {
      legs.push(rod([x,-.052,s*.045],[...axle],.0036));
      legs.push(rod([x*.5+.018,-.054,s*.03],[...cabane],.0018));
    }
    legs.push(rod([...axle],[g.mainStationX,g.axleY,s*g.halfTrack],.0034));
    const at = (t: number): [number,number,number] => [cabane[0]+(axle[0]-cabane[0])*t,
      cabane[1]+(axle[1]+.004-cabane[1])*t,axle[2]*t];
    legs.push(rod(at(0),at(.95),.0018));
    bungees.push(rod(at(.2),at(.52),.0058));
  }
  p.mainGear.geometry = mergeGeometries(legs);
  mount(group,'bungees',mergeGeometries(bungees),dark);
  // Leaf spring from the raised stern down to the unchanged tail-wheel axle.
  mount(group,'tailSpring',rod([-.468,.004,0],[g.thirdStationX+.004,g.thirdAxleY+.012,0],.0024),dark);
  // The stabiliser sits a third of the way down the stern, not along its keel.
  p.tailplane.position.y += .03;
  model.surfaces.elevator.position.y += .03;
  p.mainGear.material = yellow;
  for (const hub of Object.values(model.wheelHubs)) hub.material = yellow;
  // The shared two-blade rotor has a bare hub. Only a short hex nut sits ahead of it.
  mount(model.propeller,'propNut',rod([0,0,0],[d.noseX-d.propeller.stationX,0,0],.009,.009,6),dark);
  return { ...model, cockpitSeat: new Vector3(-.075,.062,0) };
}
