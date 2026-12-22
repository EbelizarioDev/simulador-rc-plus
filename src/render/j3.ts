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
    return [x, .038 - .036*t, fuselageTopAt(d,x)+.002, -.035 + .032*t] as const;
  });
  const sections = [
    [front,.001,0,-.001],[front,.03,.023,-.027],[.2,.041,.03,-.041],
    [.145,.046,.034,-.05],[.125,.048,.035,-.054],[.054,.052,d.cabin.roofY,-.055],
    [-.05,.052,d.cabin.roofY,-.054],[-.131,.045,d.cabin.roofY,-.045],
    ...taper,[d.tailX,.0001,.027,.026],
  ] as const;
  p.fuselage.geometry = loft(sections.length,36,(i,a) => {
    const [x,w,h,l] = sections[i]!;
    const power = (v:number) => Math.sign(v)*Math.abs(v)**(i<4 ? .74 : .36);
    return [x,(h+l)/2+(h-l)/2*power(Math.cos(a)),w*power(Math.sin(a))];
  });
  paintPanels(d,'cabin',BODY,p.fuselage);
  paintPanels(d,'fabric',YELLOW,p.tailplane,p.elevator);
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
    for (const x of [.167,.2]) {
      cylinders.push(rod([x,0,s*.032],[x,0,s*.069],.012));
      for (let i=0;i<6;i++) {
        const z = .047+i*.0035;
        fins.push(rod([x,0,s*z],[x,0,s*(z+.0014)],.014));
      }
      cylinders.push(rod([x,0,s*.063],[x-.025,-.04,s*.04],.003));
    }
  }
  mount(group,'liftStruts',mergeGeometries(braces),yellow);
  mount(group,'cylinders',mergeGeometries(cylinders),dark);
  mount(group,'coolingFins',mergeGeometries(fins),standard(0x989592,.44,.6));
  p.mainGear.material = yellow;
  for (const hub of Object.values(model.wheelHubs)) hub.material = yellow;
  // The shared two-blade rotor has a bare hub. Only a short hex nut sits ahead of it.
  mount(model.propeller,'propNut',rod([0,0,0],[d.noseX-d.propeller.stationX,0,0],.009,.009,6),dark);
  return { ...model, cockpitSeat: new Vector3(-.075,.062,0) };
}
