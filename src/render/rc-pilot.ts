import {
  BoxGeometry, BufferGeometry, CircleGeometry, Color, CylinderGeometry, Float32BufferAttribute,
  Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loft, type Point } from './model-parts';
import { eyeHeight, type Spot } from './pilot-position';

const skin = 0xb67852, navy = 0x102a43, petrol = 0x007973, mint = 0x8ff0ce, red = 0xda4322;
const black = 0x11171f, denim = 0x344759, rubber = 0x222425, ash = 0xd1d2c5;

/** Coordinates in metres, facing local +Z. All parts of a rigid segment
 * share one material and one draw call, including the transmitter. */
class Segment {
  private pieces: BufferGeometry[] = [];
  private paint(hex: number, shape: BufferGeometry) {
    const size = shape.getAttribute('position').count;
    const values = new Float32Array(size*3), color = new Color(hex);
    for (let n=0;n<size;n++) color.toArray(values,n*3);
    shape.setAttribute('color',new Float32BufferAttribute(values,3));
    shape.deleteAttribute('uv');
    this.pieces.push(shape);
  }
  ball(c: number, [x,y,z]: Point, w: number, h: number, d: number) {
    this.paint(c,new SphereGeometry(1,12,8).scale(w,h,d).translate(x,y,z));
  }
  box(c: number, [x,y,z]: Point, w: number, h: number, d: number, pitch=0, roll=0) {
    this.paint(c,new BoxGeometry(w,h,d).rotateX(pitch).rotateZ(roll).translate(x,y,z));
  }
  tube(c: number, a: Point, b: Point, start: number, end=start) {
    const p = new Vector3(...a), q = new Vector3(...b), axis = q.clone().sub(p);
    const shape = new CylinderGeometry(end,start,axis.length(),10);
    shape.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0,1,0),axis.normalize()));
    const mid = p.lerp(q,.5);
    this.paint(c,shape.translate(mid.x,mid.y,mid.z));
  }
  profile(c: number, ...sections: [number,number,number,number][]) {
    this.paint(c,loft(sections.length,16,(index,angle) => {
      const [y,z,rx,rz] = sections[index]!;
      return [rx*Math.cos(angle),y,z+rz*Math.sin(angle)];
    }));
  }
  join(name: string, material: MeshStandardMaterial, pivot: Point): Mesh {
    const geometry = mergeGeometries(this.pieces).translate(-pivot[0],-pivot[1],-pivot[2]);
    const mesh = new Mesh(geometry,material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.set(...pivot);
    return mesh;
  }
}

function torso(material: MeshStandardMaterial) {
  const t = new Segment();
  t.ball(denim,[0,.9,-.018],.178,.137,.134);
  t.profile(0x232832,[.912,-.012,.18,.139],[.956,-.012,.18,.139]);
  t.box(0x658098,[0,.932,-.153],.023,.056,.007);
  t.profile(navy,[.935,0,.168,.13],[.965,0,.176,.139],[1.03,.006,.167,.131],
    [1.18,.009,.163,.122],[1.34,.019,.197,.137],[1.404,.012,.206,.116],
    [1.46,.005,.082,.082],[1.47,.005,0,0]);
  t.profile(petrol,[1.286,.015,.19,.136],[1.343,.018,.202,.144],[1.4,.014,.213,.127],
    [1.456,.013,.109,.096],[1.463,.013,.083,.079]);
  t.profile(mint,[1.279,.015,.19,.136],[1.29,.015,.193,.139]);
  t.tube(skin,[0,1.42,.011],[0,1.57,.026],.079,.066);
  t.tube(navy,[0,1.434,.009],[0,1.479,.008],.093,.087);
  // A small aeroplane on the back of the jersey.
  t.box(mint,[0,1.213,-.119],.018,.101,.01);
  t.box(mint,[0,1.18,-.117],.065,.015,.008);
  t.box(black,[0,1.049,.361],.204,.096,.16,-.26);
  t.box(0x485061,[0,1.089,.366],.185,.031,.145,-.26);
  t.box(0x88cfcd,[0,1.091,.317],.09,.009,.036,-.26);
  t.tube(black,[0,1.064,.42],[0,1.218,.466],.008,.006);
  for(const s of [-1,1]) {
    t.box(mint,[s*.044,1.229,-.119],.091,.019,.008,0,-s*.25);
    t.ball(petrol,[s*.18,1.359,.005],.082,.079,.084);
    t.tube(petrol,[s*.184,1.364,.002],[s*.231,1.204,.026],.081,.066);
    t.tube(mint,[s*.229,1.215,.024],[s*.233,1.201,.027],.068);
    t.tube(skin,[s*.233,1.205,.027],[s*.235,1.065,.057],.056,.043);
    t.ball(skin,[s*.235,1.066,.056],.049,.052,.052);
    t.tube(skin,[s*.235,1.067,.056],[s*.125,1.066,.317],.05,.033);
    t.ball(skin,[s*.111,1.065,.341],.042,.047,.064);
    // Thumbs rest on the two sticks. The front edge carries the switches.
    t.tube(black,[s*.054,1.084,.376],[s*.054,1.116,.369],.032);
    t.tube(ash,[s*.054,1.11,.369],[s*.054,1.146,.362],.006);
    t.tube(skin,[s*.113,1.092,.333],[s*.057,1.147,.363],.017,.013);
    t.tube(ash,[s*.076,1.111,.423],[s*.076,1.154,.434],.004);
    t.tube(red,[s*.069,1.47,.065],[s*.06,1.346,.159],.011);
    t.tube(red,[s*.06,1.346,.159],[0,1.081,.292],.01);
  }
  return t.join('rc-torso',material,[0,0,0]);
}

function head(material: MeshStandardMaterial) {
  const h = new Segment();
  h.profile(skin,[1.504,.075,.006,.015],[1.526,.066,.059,.062],[1.58,.037,.08,.093],
    [1.654,.028,.088,.105],[1.708,.018,.082,.092],[1.754,.017,0,0]);
  h.ball(0x31251f,[0,1.665,-.02],.092,.111,.082);
  h.ball(skin,[0,1.616,.129],.017,.023,.019);
  h.box(0x6e4033,[0,1.565,.13],.041,.004,.006);
  h.box(black,[0,eyeHeight,.131],.157,.008,.009);
  for(const s of [-1,1]) {
    h.ball(skin,[s*.086,1.622,.016],.015,.026,.019);
    h.ball(0x172735,[s*.043,eyeHeight-.004,.125],.04,.027,.014);
    h.tube(black,[s*.083,1.649,.121],[s*.09,1.646,-.009],.006);
  }
  h.profile(red,[1.684,.014,.097,.123],[1.726,.013,.096,.12],[1.769,.007,.076,.088],
    [1.786,.004,.044,.055],[1.79,.004,0,0]);
  h.ball(navy,[0,1.683,.127],.098,.01,.091);
  h.ball(red,[0,1.79,.004],.012,.008,.012);
  h.box(ash,[0,1.727,.133],.052,.012,.005);
  return h.join('rc-head',material,[0,1.52,.021]);
}

function leg(material: MeshStandardMaterial,s: number) {
  const upper = new Segment(), lower = new Segment();
  const hip: Point = [s*.087,.906,0], knee: Point = [s*.108,.482,.021];
  upper.tube(denim,hip,knee,.092,.069);
  upper.ball(denim,knee,.07,.074,.07);
  upper.box(0x304252,[s*.09,.835,-.126],.098,.097,.018);
  upper.box(0x617181,[s*.09,.875,-.136],.097,.006,.004);
  lower.tube(denim,knee,[s*.13,.087,-.018],.069,.053);
  lower.ball(denim,[s*.115,.372,-.002],.07,.128,.069);
  lower.tube(0x233646,[s*.13,.117,-.015],[s*.13,.093,-.018],.055);
  lower.ball(rubber,[s*.13,.064,.047],.067,.062,.146);
  lower.ball(ash,[s*.13,.025,.046],.07,.025,.149);
  lower.box(ash,[s*.13,.106,.089],.066,.012,.04,.32);
  const thigh = upper.join('rc-thigh',material,hip);
  const calf = lower.join('rc-calf',material,knee);
  calf.position.sub(thigh.position);
  thigh.add(calf);
  return { thigh, calf, s };
}

function groundShadow() {
  const geometry = new CircleGeometry(1,20).rotateX(-Math.PI/2);
  const colors = new Float32Array(geometry.getAttribute('position').count*4);
  colors[3] = .69;
  geometry.setAttribute('color',new Float32BufferAttribute(colors,4));
  const shade = new Mesh(geometry,new MeshBasicMaterial({ vertexColors:true, transparent:true, depthWrite:false,
    polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-2 }));
  shade.name = 'rc-contact';
  return shade;
}

export class RcPilot {
  readonly group = new Group();
  private readonly material = new MeshStandardMaterial({ vertexColors:true, roughness:.89 });
  private readonly body = new Group();
  private readonly face = head(this.material);
  private readonly legs = [-1,1].map(s => leg(this.material,s));
  private readonly shadow = groundShadow();

  constructor() {
    this.group.name = 'rc-pilot';
    this.body.add(torso(this.material),this.face,...this.legs.map(l => l.thigh));
    this.group.add(this.body,this.shadow);
  }

  pose(spot: Spot, aircraft: Vector3, sun: Vector3, walk?: { heading: number; phase: number }, close=false): void {
    const dx = aircraft.x-spot.north, dz = aircraft.z-spot.east;
    const yaw = Math.atan2(dx,dz);
    this.group.position.set(spot.north,0,spot.east);
    this.body.rotation.y = walk ? Math.PI/2-walk.heading : yaw;
    this.face.rotation.x = -Math.min(.95,Math.atan2(aircraft.y-eyeHeight,Math.hypot(dx,dz))) * .72;
    this.face.rotation.y = walk ? Math.max(-.57,Math.min(.57,Math.sin(yaw-this.body.rotation.y))) : 0;
    const phase = walk?.phase ?? 0;
    this.body.position.y = walk ? -.022+.018*Math.cos(2*phase) : 0;
    for(const {thigh,calf,s} of this.legs) {
      const step = s*Math.sin(phase);
      const knee = walk ? Math.max(0,s*Math.cos(phase))*.65 : 0;
      thigh.rotation.x = -.38*step - .42*knee;
      calf.rotation.x = knee;
    }
    const x = -sun.x/sun.y, z = -sun.z/sun.y;
    this.shadow.position.set(close ? 0 : .64*x,.011,close ? 0 : .64*z);
    this.shadow.scale.set(.5,1,close ? .38 : .6+Math.hypot(x,z));
    this.shadow.rotation.y = Math.atan2(x,z);
  }
}
