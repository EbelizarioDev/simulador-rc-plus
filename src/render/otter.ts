import { BoxGeometry, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { AirframeModel, LiveryChoice } from './airframe';
import { mount, rotor, standard } from './model-parts';

const liveries: readonly LiveryChoice[] = [
  { name: 'Caribe', swatch: ['#175397','#ffffff'], cowl: 0x175397 },
  { name: 'Polar', swatch: ['#ce2331','#ffffff'], cowl: 0xce2331 },
];

export function finishOtter(model: AirframeModel): AirframeModel {
  const { group, parts: p, propeller, dimensions: d } = model;
  const white = standard(0xf9fafb,.42), accent = standard(liveries[0]!.cowl,.4), glass = standard(0x203344,.2);
  for (const mesh of [p.cabin,p.canopy,p.canopyFrame,p.panelLines,p.fuselageStripe,p.externalHardware,p.wingTipCheckers]) mesh.visible = false;
  p.fuselage.geometry = new RoundedBoxGeometry(1.39,.16,.16,6,.054).translate(-.15,0,0);
  p.fuselage.material = white;
  for (const mesh of [p.wing,p.tailplane,...Object.values(model.surfaces)]) mesh.material = white;
  p.fin.material = accent;
  mount(group,'windshield',new RoundedBoxGeometry(.11,.066,.156,4,.025),glass).position.set(.332,.045,0);
  for (const side of [-1,1]) {
    mount(group,'stripe',new BoxGeometry(1.27,.025,.161),accent).position.set(-.15,-.021,0);
    for (let i=0;i<10;i++) mount(group,'window',new RoundedBoxGeometry(.046,.044,.006,3,.003),glass)
      .position.set(.253-i*.068,.022,side*.079);
  }
  rotor(model);
  const right = propeller.clone();
  right.name = 'rightPropeller';
  const disc = p.propellerDisc.clone();
  group.add(right,disc);
  const assemblies = [propeller,right], discs = [p.propellerDisc,disc];
  d.engines!.forEach(({y,z},i) => {
    const x = d.propeller.stationX;
    assemblies[i]!.position.set(x,y,z);
    discs[i]!.position.set(x,y,z);
    mount(group,'nacelle',new RoundedBoxGeometry(.279,.097,.096,6,.042),accent).position.set(x-.149,y+.012,z);
    mount(group,'intake',new RoundedBoxGeometry(.02,.018,.047,3,.009),glass).position.set(x-.025,y-.025,z);
  });
  const blades = right.getObjectByName('propellerBlades') as Mesh;
  blades.material = (blades.material as MeshStandardMaterial).clone();
  let worn = 0;
  return { ...model, liveries, cockpitSeat: new Vector3(.29,.046,0),
    livery: () => liveries[worn]!,
    setLivery(index) {
      worn = liveries[index] ? index : 0;
      accent.color.setHex(liveries[worn]!.cowl);
    },
    setDamage(damage) {
      model.setDamage(damage);
      d.engines!.forEach(({part},i) => {
        assemblies[i]!.visible = discs[i]!.visible = !damage?.lost?.includes(part);
      });
    },
    update(state,dt,controls) {
      const share = state.leftShare ?? .5;
      const left = share > .01, live = share < .99;
      const previous = propeller.rotation.x;
      model.update(state,dt,left ? controls : { ...controls, throttle: 0 });
      if (live) right.rotation.x -= 2*Math.PI*163*controls.throttle*dt;
      if (!left) propeller.rotation.x = previous;
      const blur = live && controls.throttle > .16;
      (blades.material as MeshStandardMaterial).visible = !blur;
      disc.visible = right.visible && blur;
    },
  };
}
