import {
  BoxGeometry, CircleGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial,
  Quaternion, ShaderMaterial, SphereGeometry, TorusGeometry, Vector3,
  type BufferGeometry, type PerspectiveCamera,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Readings } from '../app/readings';

type Indicators = Pick<Readings, 'bank' | 'pitch' | 'airspeed' | 'altitude' | 'stallSpeedMs'>;

/** RC models have foam where an eye and instruments would sit. This optional virtual
 * interior is drawn only from the seat, in its own small coordinate system. The
 * camera still uses the model's actual attitude and station, including in a replay. */
const vertexShader = /* glsl */ `
  varying vec2 point;
  void main() {
    point = uv * 2. - 1.;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;
const fragmentShader = /* glsl */ `
  varying vec2 point;
  uniform float lamp;
  uniform float bank, pitch, reading, kind, lowSpeed, speedLimit;
  const float pi = 3.14159265;
  float inside(float d) {
    float aa = max(fwidth(d) * .59, .001);
    return 1. - smoothstep(-aa, aa, d);
  }
  float rect(vec2 p, vec2 halfSize) {
    return inside(max(abs(p.x) - halfSize.x, abs(p.y) - halfSize.y));
  }
  float ticks(float a, float n, float width) {
    return inside(abs(fract(a * n + .5) - .5) - width);
  }
  // A small segmented readout. Values are decimal metres and km/h rounded to whole units.
  float digit(vec2 p, float number) {
    int i = int(mod(floor(number),10.));
    int mask = i == 0 ? 119 : i == 1 ? 36 : i == 2 ? 93 : i == 3 ? 109 : i == 4 ? 46
      : i == 5 ? 107 : i == 6 ? 123 : i == 7 ? 37 : i == 8 ? 127 : 111;
    float h = rect(p - vec2(0.,clamp(round(p.y),-1.,1.)),vec2(.40,.105));
    float v = rect(abs(p) - .5, vec2(.106,.39));
    int row = p.y > .5 ? 1 : p.y < -.5 ? 64 : 8;
    int col = p.y > 0. ? (p.x < 0. ? 2 : 4) : (p.x < 0. ? 16 : 32);
    return max((row & mask) != 0 ? h : .0, (col & mask) != 0 ? v : .0);
  }
  float stroke(vec2 p, vec2 from, vec2 to) {
    vec2 line = to - from;
    return inside(length(p - from - line * clamp(dot(p - from,line) / dot(line,line),0.,1.)) - .075);
  }
  float units(vec2 p) {
    vec2 q = vec2(abs(p.x),p.y);
    float m = max(rect(q - vec2(.43,0.),vec2(.07,.52)),stroke(q,vec2(.42,.48),vec2(0.,-.12)));
    if (kind == 2.) return m;
    float k = max(rect(p - vec2(-1.46,0.),vec2(.07,.53)),
      stroke(vec2(p.x,abs(p.y)),vec2(-1.46,0.),vec2(-.87,.49)));
    float h = max(rect(vec2(abs(p.x-1.77),p.y) - vec2(.33,0.),vec2(.07,.53)),
      rect(p - vec2(1.77,0.),vec2(.34,.07)));
    return max(max(k,m),max(h,stroke(p,vec2(.71,-.54),vec2(1.12,.54))));
  }
  void main() {
    vec2 p = point;
    float r = length(p);
    vec3 color = vec3(.009,.015,.022);
    vec3 white = vec3(.86,.93,.96);
    vec3 marker = vec3(1., .56, .08);
    float angle = atan(p.x, p.y);
    if (kind == 0.) {
      vec2 plane = vec2(p.x * cos(bank) + p.y * sin(bank), p.y * cos(bank) - p.x * sin(bank));
      float h = plane.y + pitch * 1.65;
      float horizon = inside(-h);
      vec3 face = mix(vec3(.42,.19,.08),vec3(.055,.32,.68),horizon);
      float ladder = rect(vec2(plane.x, mod(h + .14399,.28798) - .14399),vec2(.27,.012))
        * step(.075,abs(plane.x)) * step(abs(h),.6);
      face = mix(face, white, max(ladder, inside(abs(h) - .018)));
      color = mix(color, face, inside(r - .81));
      color = mix(color,white,ticks(angle / (2. * pi),36.,.087) * step(.85,r) * step(0.,p.y));
      float pointer = inside(abs(plane.x) - (plane.y - .7) * .44) * step(.69,plane.y);
      float symbol = max(rect(vec2(abs(p.x) - .47, p.y),vec2(.22,.038)),inside(r - .059));
      color = mix(color, marker, max(pointer, symbol));
    } else {
      float extent = kind == 1. ? speedLimit : 100.;
      float arc = angle / (pi * 1.54) + .5;
      float steps = extent / 10.;
      float valid = step(.0,arc) * step(arc,1.);
      float marks = max(ticks(arc, steps, .032) * step(.73,r),
        ticks(arc, 5. * steps, .09) * step(.84,r));
      if (kind == 1. && arc * extent < lowSpeed && r > .66 && r < .70 && valid > .5)
        color = vec3(.97,.39,.03);
      color = mix(color,white, marks * valid * step(r,.95));
      float a = (clamp(reading / extent, .0, 1.) - .5) * pi * 1.54;
      color = mix(color,white,units((p-vec2(kind == 1. ? -.04 : 0.,.34))/.16));
      vec2 needle = vec2(p.x * cos(a) - p.y * sin(a), p.y * cos(a) + p.x * sin(a));
      color = mix(color, vec3(1.,.106,.024), rect(needle - vec2(0.,.3),vec2(.028,.48)));
      color = mix(color,white,inside(r-.084));
      vec2 lcd = p - vec2(0.,-.42);
      color = mix(color,vec3(.005,.03,.036),rect(lcd,vec2(.4,.199)));
      float value = min(999., floor(reading + .5));
      vec2 pt = lcd / .137;
      pt.x += value < 10. ? 1.62 : value < 100. ? .81 : 0.;
      float text = digit(pt - vec2(1.62,0.),value);
      if (value >= 10.) text += digit(pt,value / 10.);
      if (value >= 100.) text += digit(pt + vec2(1.62,0.),value / 100.);
      color = mix(color, vec3(.43,1.,.80), clamp(text,0.,1.));
    }
    color *= 1. - .65 * smoothstep(.85,1.,r);
    color += vec3(.042,.061,.071) * smoothstep(.18,.94,p.y - .22 * p.x);
    gl_FragColor = vec4(color * lamp,1.);
    #include <colorspace_fragment>
  }
`;

function bar(a: Vector3, b: Vector3, radius: number): BufferGeometry {
  const axis = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), b.clone().sub(a).normalize());
  const mid = a.clone().lerp(b, .5);
  return new CylinderGeometry(radius, radius, a.distanceTo(b), 12).applyQuaternion(axis)
    .translate(mid.x, mid.y, mid.z);
}

function finish(color: number, metalness = .12) {
  return new MeshStandardMaterial({ color, metalness, roughness: .55 });
}

export class Cockpit {
  readonly group = new Group();
  private readonly cowl = finish(0xb91828);
  /** The dials are drawn without the scene's light, so at night they keep a dim one of their own. */
  private readonly lamp = { value: 1 };
  private readonly dials = [0, 1, 2].map(kind => ({
    kind: { value: kind }, bank: { value: 0 }, pitch: { value: 0 },
    reading: { value: 0 }, lowSpeed: { value: 0 }, speedLimit: { value: 120 }, lamp: this.lamp,
  }));
  private readonly braces = new Group();
  private readonly gauges = new Group();

  constructor() {
    const shell = finish(0x222935);
    const rim = finish(0x646c75, .65);
    const black = finish(0x0c1117);
    this.group.name = 'virtualCockpit';
    this.group.visible = false;
    this.group.scale.setScalar(.1);
    const hood = new Mesh(new SphereGeometry(1, 56, 24), this.cowl);
    hood.scale.set(.72, .47, 1.41);
    hood.position.set(0, -.94, -2.34);
    const dash = new Mesh(new BoxGeometry(6, .7, .19), shell);
    dash.position.set(0, -.657, -1.15);
    const lip = new Mesh(bar(new Vector3(-3, -.31, -1.08), new Vector3(3, -.31, -1.08), .025), black);
    this.group.add(hood, dash, lip, this.braces, this.gauges);
    const supports: BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      supports.push(bar(new Vector3(side * .41, -.38, -1.1), new Vector3(side * .61, .59, -1.1), .025));
      supports.push(bar(new Vector3(side * .41, -.34, -1.09), new Vector3(side * .44, -.203, -1.09), .038));
    }
    this.braces.add(new Mesh(mergeGeometries(supports), shell));
    const rims: BufferGeometry[] = [], buttons: BufferGeometry[] = [];
    for (const [i, x] of [0, -.239, .239].entries()) {
      const radius = i === 0 ? .096 : .086;
      const face = new Mesh(new CircleGeometry(radius, 56), new ShaderMaterial({
        uniforms: this.dials[i]!, vertexShader, fragmentShader, toneMapped: false,
      }));
      face.position.set(x, -.426, -1.026);
      this.gauges.add(face);
      rims.push(new TorusGeometry(radius, .009, 8, 56).translate(x, -.426, -1.024));
      for (const s of [-1, 1]) {
        buttons.push(new SphereGeometry(.005, 6, 4).translate(x + s * .1, -.35, -1.036));
      }
    }
    this.gauges.add(new Mesh(mergeGeometries(rims), rim), new Mesh(mergeGeometries(buttons), rim));
  }

  set night(on: boolean) { this.lamp.value = on ? .3 : 1; }

  place(camera: PerspectiveCamera, r: Indicators, cub: boolean, showGauges: boolean, classic = false, cowl?: number, jet = false): void {
    this.group.visible = true;
    this.group.position.copy(camera.position);
    this.group.quaternion.copy(camera.quaternion);
    this.braces.visible = !jet;
    this.braces.scale.x = camera.aspect;
    this.dials[1]!.speedLimit.value = jet ? 160 : 120;
    this.gauges.visible = showGauges;
    this.gauges.scale.x = this.gauges.scale.y = Math.min(1, camera.aspect / .93);
    this.gauges.position.y = -.426 * (1 - this.gauges.scale.y);
    this.cowl.color.setHex(jet ? (classic ? 0xe9ebee : 0x8f9aa3) : cowl !== undefined ? cowl : cub ? (classic ? 0xf7b618 : 0xeceef0) : classic ? 0x1636a8 : 0xbb1120);
    this.dials[0]!.bank.value = r.bank;
    this.dials[0]!.pitch.value = r.pitch;
    this.dials[1]!.reading.value = r.airspeed * 3.6;
    this.dials[1]!.lowSpeed.value = r.stallSpeedMs * 3.6;
    this.dials[2]!.reading.value = Math.max(0, r.altitude);
  }
}
