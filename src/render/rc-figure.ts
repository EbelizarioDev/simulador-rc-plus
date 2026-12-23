/**
 * The shape of an RC pilot in any of the looks of `multiplayer/looks.mjs`: vertex-coloured
 * geometry only, in metres, facing local +Z with the soles at zero. `rc-pilot.ts` hangs it on
 * joints for the pilot of this page; `crew.ts` melts it down for the others in a room.
 */
import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Quaternion, SphereGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { isLook, unpackLook } from '../../multiplayer/looks.mjs';
import { loft, type Point } from './model-parts';
import { eyeHeight } from './pilot-position';

/** In the order of `looks.mjs`. */
export const SKIN_TONES = [0xb67852, 0xecc3a5, 0xd9a27b, 0x935c3c, 0x6b412b, 0x452b20] as const;
export const HAIR_COLOURS = [0x31251f, 0x100e0f, 0x6a452a, 0xc49b58, 0x99441f, 0xb4b2ad] as const;
const SHORT = 0, CURLY = 1, BOB = 2, LONG = 3, PONYTAIL = 4, BUN = 5, BALD = 6;

const navy = 0x102a43, petrol = 0x007973, mint = 0x8ff0ce, red = 0xda4322;
const black = 0x11171f, denim = 0x344759, rubber = 0x222425, ash = 0xd1d2c5;

/** Height, middle and half width and depth of a slice. */
type Ring = readonly [y: number, z: number, rx: number, rz: number];

interface Mane {
  /** How far from the crown the hair reaches over the brow, the ears and the neck, radians. */
  readonly front: number; readonly side: number; readonly nape: number;
  readonly thick: number; readonly lift: number; readonly drop?: number;
  /** Half the opening for the face, radians, and how much lower the hairline is on one side. */
  readonly open?: number; readonly sweep?: number;
}
const SIDES = 14, ROUND = 22;
const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1,Math.max(0,(x-from)/(to-from)));
  return t*t*(3-2*t);
};

/** The pieces that move together, painted and put in place. */
export class Segment {
  private readonly pieces: BufferGeometry[] = [];
  private paint(hex: number, shape: BufferGeometry, tone?: (vertex: number) => number): void {
    const size = shape.getAttribute('position').count;
    const values = new Float32Array(size*3), color = new Color(hex);
    for (let n=0;n<size;n++) {
      const by = tone?.(n) ?? 1;
      values.set([color.r*by,color.g*by,color.b*by],n*3);
    }
    shape.setAttribute('color',new Float32BufferAttribute(values,3));
    shape.deleteAttribute('uv');
    this.pieces.push(shape);
  }
  ball(c: number, [x,y,z]: Point, w: number, h: number, d: number, detail=12): void {
    this.paint(c,new SphereGeometry(1,detail,Math.ceil(detail*.67)).scale(w,h,d).translate(x,y,z));
  }
  box(c: number, [x,y,z]: Point, w: number, h: number, d: number, pitch=0, roll=0): void {
    this.paint(c,new BoxGeometry(w,h,d).rotateX(pitch).rotateZ(roll).translate(x,y,z));
  }
  tube(c: number, a: Point, b: Point, start: number, end=start): void {
    const p = new Vector3(...a), q = new Vector3(...b), axis = q.clone().sub(p);
    const shape = new CylinderGeometry(end,start,axis.length(),12);
    shape.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0,1,0),axis.normalize()));
    const mid = p.lerp(q,.5);
    this.paint(c,shape.translate(mid.x,mid.y,mid.z));
  }
  profile(c: number, ...rings: Ring[]): void { this.strands(c,rings); }
  strands(c: number, rings: readonly Ring[], tone?: (vertex: number) => number): void {
    this.paint(c,loft(rings.length,ROUND,(index,angle) => {
      const [y,z,rx,rz] = rings[index]!;
      return [rx*Math.cos(angle),y,z+rz*Math.sin(angle)];
    }),tone);
  }
  /** A round limb along a bent path, one skin from end to end. */
  limb(c: number, path: readonly Point[], radii: readonly number[], tone?: (vertex: number) => number): void {
    const points = path.map(p => new Vector3(...p)), n = points.length;
    // The ends close on themselves.
    const at = (i: number) => Math.min(n-1,Math.max(0,i-1));
    const along = points.map((_,i) => points[Math.min(n-1,i+1)]!.clone().sub(points[Math.max(0,i-1)]!).normalize());
    const u = new Vector3(1,0,0), v = new Vector3(), axes = along.map((t) => {
      u.addScaledVector(t,-u.dot(t)).normalize();
      return [u.clone(),v.crossVectors(u,t).clone()] as const;
    });
    this.paint(c,loft(n+2,SIDES,(row,angle) => {
      const i = at(row), radius = row === 0 || row === n+1 ? 0 : radii[i]!, [a,b] = axes[i]!;
      const p = points[i]!.clone().addScaledVector(a,radius*Math.cos(angle)).addScaledVector(b,radius*Math.sin(angle));
      return [p.x,p.y,p.z];
    }),tone);
  }
  /** A flat band laid on a surface that says how far forward it is at each height and side; on the back with `off` below zero. */
  ribbon(c: number, path: readonly (readonly [x: number, y: number])[], width: number | readonly [from: number, to: number],
    surface: (y: number, x: number) => number, off: number): void {
    const steps: [number,number][] = [];
    for (const [i,[x,y]] of path.entries()) {
      const next = path[i+1];
      if (!next) { steps.push([x,y]); break; }
      const n = Math.max(1,Math.ceil(Math.hypot(next[0]-x,next[1]-y)/.012));
      for (let k=0;k<n;k++) steps.push([x+(next[0]-x)*k/n,y+(next[1]-y)*k/n]);
    }
    const position: number[] = [], index: number[] = [];
    for (const [i,[x,y]] of steps.entries()) {
      const [ax,ay] = steps[Math.max(0,i-1)]!, [bx,by] = steps[Math.min(steps.length-1,i+1)]!;
      const wide = typeof width === 'number' ? width : width[0]+(width[1]-width[0])*i/(steps.length-1);
      const l = Math.hypot(bx-ax,by-ay), nx = (by-ay)/l*wide/2, ny = -(bx-ax)/l*wide/2;
      for (const side of [-1,0,1]) {
        const px = x+side*nx, py = y+side*ny;
        position.push(px,py,surface(py,px)+off);
      }
      const k = i*3;
      if (i) for (const j of [0,1]) index.push(k-3+j,k-2+j,k+1+j,k-3+j,k+1+j,k+j);
    }
    const shape = new BufferGeometry();
    shape.setAttribute('position',new Float32BufferAttribute(position,3));
    shape.setIndex(off < 0 ? index.map((_,i) => index[i-i%3+2-i%3]!) : index);
    shape.computeVertexNormals();
    this.paint(c,shape);
  }
  /**
   * A head of hair in one piece: over the crown down to a line that is high above the face and low
   * behind it, and from there hanging straight for `drop` metres round the sides and the back.
   */
  mane(c: number, { front, side, nape, thick, lift, drop=0, open=.95, sweep=0 }: Mane): void {
    const cols = 40, dome = 9, hang = drop ? 6 : 0, rows = 1+hang+dome;
    const strand = Array.from({ length:cols },(_,j) => .8+.42*Math.abs(Math.sin(j*12.9898)*43758.5453%1));
    const shape = loft(rows,cols,(row,angle) => {
      const x = Math.cos(angle), z = Math.sin(angle), away = Math.acos(Math.max(-1,Math.min(1,z)));
      const f = smooth(open-.22,open+.24,away);
      const limit = front+sweep*x*(1-f)+(side-front)*f+(nape-side)*smooth(1.6,2.7,away);
      // From the bottom up: a fold back under the hair, what hangs, and the dome.
      const inside = row === 0, low = Math.max(0,1+hang-row)/(hang || 1), t = Math.min(1,(rows-1-row)/(dome-1));
      const theta = limit*Math.max(0,t), s = hang ? low*f : 0;
      const over = thick*(.45+.55*f)*(1+.16*Math.sin(angle*13)), out = inside ? .66 : 1+.1*Math.sin(s*2.6)-.05*s*s;
      const up = .108+thick*.7+lift*(1-f)*Math.sin(Math.PI*Math.min(1,theta/limit)*.8);
      return [(.088+over)*Math.sin(theta)*x*out,1.654+up*Math.cos(theta)-drop*s,.0235+(.103+over)*Math.sin(theta)*z*out-.012*s];
    });
    this.paint(c,shape,n => strand[n%cols]!*(.93+.14*Math.floor(n/cols)/rows));
  }
  merge(): BufferGeometry {
    const whole = mergeGeometries(this.pieces);
    for (const piece of this.pieces) piece.dispose();
    return whole;
  }
}

/** The proportions of a body. Both are 1.80 m tall and see from the same height. */
interface Body {
  readonly trunk: readonly Ring[];
  readonly hips: readonly [number,number,number];
  readonly shoulder: number; readonly elbow: number; readonly arm: number;
  readonly neck: readonly [number,number];
  readonly hip: number; readonly knee: number; readonly ankle: number; readonly leg: number;
  readonly foot: number;
  readonly skull: readonly Ring[];
}
/** The round top of a skull. */
const crown = (rx: number, rz: number): Ring[] => ([[1.682,.027,.964],[1.706,.025,.871],[1.726,.023,.734],[1.742,.022,.557],[1.753,.021,.35],[1.759,.021,0]] as const)
  .map(([y,z,r]) => [y,z,rx*r,rz*r]);
const MAN: Body = {
  trunk: [[.935,0,.168,.13],[.965,0,.176,.139],[1.03,.006,.167,.131],[1.18,.009,.163,.122],[1.34,.019,.197,.137],
    [1.404,.012,.206,.116],[1.46,.005,.082,.082],[1.47,.005,0,0]],
  hips: [.178,.137,.134],
  shoulder: .182, elbow: .233, arm: 1, neck: [.079,.066],
  hip: .087, knee: .108, ankle: .13, leg: 1, foot: 1,
  skull: [[1.504,.075,.006,.015],[1.526,.066,.059,.062],[1.58,.037,.08,.093],[1.62,.031,.086,.102],[1.654,.028,.088,.105],...crown(.088,.105)],
};
const WOMAN: Body = {
  trunk: [[.935,-.002,.174,.134],[.965,-.002,.177,.139],[1.03,.003,.158,.124],[1.125,.007,.136,.106],[1.2,.012,.144,.114],
    [1.265,.025,.156,.137],[1.32,.024,.163,.136],[1.385,.012,.17,.106],[1.43,.006,.125,.084],[1.46,.005,.068,.07],[1.47,.005,0,0]],
  hips: [.182,.14,.142],
  shoulder: .156, elbow: .203, arm: .82, neck: [.064,.056],
  hip: .086, knee: .098, ankle: .112, leg: .88, foot: .88,
  skull: [[1.506,.08,.008,.013],[1.527,.07,.047,.051],[1.576,.041,.071,.088],[1.615,.032,.0805,.098],[1.65,.028,.084,.102],...crown(.084,.102)],
};

interface Outfit {
  readonly top: number;
  /** The sleeve, down to the wrist when it is long. */
  readonly sleeve: number; readonly long?: boolean; readonly cuff: number;
  /** How much the garment stands off the body, metres. */
  readonly bulk?: number;
  readonly legs: number; readonly belt: number; readonly shorts?: boolean;
  readonly shoe: number; readonly sole: number; readonly boots?: boolean;
  readonly hat?: 'cap' | 'straw' | 'beanie';
  /** The garment hangs over it. */
  readonly hidesBelt?: boolean;
  readonly glasses?: 'visor' | 'aviator';
  /** What is sewn on: pockets, zips, stripes, collars. */
  dress(t: Segment, layer: (colour: number, from: number, to: number, grow: number) => void, body: Body, front: (y: number, x: number) => number): void;
  readonly seam?: number;
}

/** In the order of `looks.mjs`. No makers' marks on any of them. */
const OUTFITS: readonly Outfit[] = [
  { // Club: the jersey, the cap and the dark glasses the figure always wore.
    top: navy, sleeve: petrol, cuff: mint, legs: denim, belt: 0x232832, shoe: rubber, sole: ash, hat: 'cap', glasses: 'visor',
    dress(t, layer, body, front) {
      const back = (y: number) => 2*ringAt(body.trunk,y,0)[1]-front(y,0);
      layer(petrol,1.286,1.462,.004);
      layer(mint,1.279,1.291,.006);
      t.tube(navy,[0,1.434,.009],[0,1.479,.008],body.neck[0]*1.17,body.neck[0]*1.1);
      // A small aeroplane on the back of the jersey.
      const z = back(1.21)-.001;
      t.box(mint,[0,1.213,z],.018,.101,.01);
      t.box(mint,[0,1.18,z+.002],.065,.015,.008);
      for (const s of [-1,1]) t.box(mint,[s*.044,1.229,z],.091,.019,.008,0,-s*.25);
    },
  },
  { // Work vest: grey shirt, orange high-visibility vest, cargo trousers and boots.
    top: 0x5b6670, sleeve: 0x5b6670, cuff: 0x4b555e, legs: 0x8b7a5a, belt: 0x3a2b20, shoe: 0x5a3d28, sole: 0x2b2420, boots: true, seam: 0x75664a,
    dress(t, layer, body, front) {
      const orange = 0xf2660f, reflect = 0xe9edd8, lime = 0xd3e635;
      layer(orange,.955,1.452,.013);
      for (const y of [1.035,1.155]) {
        layer(lime,y-.03,y+.03,.0155);
        layer(reflect,y-.017,y+.017,.0175);
      }
      // Open at the neck over the shirt, with its zip and two bands over the shoulders.
      t.ribbon(0x5b6670,[[0,1.335],[0,1.43]],[.004,.1],front,.017);
      t.ribbon(0x3b3f42,[[0,.97],[0,1.34]],.01,front,.0215);
      for (const s of [-1,1]) {
        const x = s*body.shoulder*.58;
        t.ribbon(lime,[[x,1.18],[x,1.405]],.046,front,.0175);
        t.ribbon(reflect,[[x,1.18],[x,1.405]],.028,front,.0195);
      }
      t.tube(0x5b6670,[0,1.434,.009],[0,1.477,.008],body.neck[0]*1.15,body.neck[0]*1.1);
    },
  },
  { // Flying jacket: brown leather, sheepskin collar, knitted cuffs and waist.
    top: 0x5b3520, sleeve: 0x623a24, long: true, cuff: 0x2e1c14, bulk: .012, legs: 0x3c4136, belt: 0x2e1c14,
    shoe: 0x241a15, sole: 0x15110f, boots: true, glasses: 'aviator', seam: 0x31362c,
    dress(t, layer, body, front) {
      const fleece = 0xd9c7a0;
      layer(0x2e1c14,.93,.985,.02);
      t.ribbon(0xb9a274,[[0,.99],[0,1.41]],.009,front,.006);
      for (const s of [-1,1]) {
        const x = s*body.shoulder*.56;
        t.ribbon(0x3d2114,[[x*1.18,1.04],[x*.8,1.1]],.014,front,.005);
        t.ribbon(0x4a2a19,[[x*.95,1.235],[x*.951,1.29]],.075,front,.005);
        t.ribbon(0x3d2114,[[x*.95,1.283],[x*.951,1.298]],.079,front,.007);
        t.ribbon(fleece,[[s*.022,1.35],[s*.045,1.39],[s*body.neck[0]*.95,1.435]],.05,front,.012);
      }
      t.ribbon(0xc9a24a,[[body.shoulder*.38,1.33],[body.shoulder*.72,1.33]],.012,front,.006);
      t.profile(fleece,[1.43,-.002,body.neck[0]*1.5,body.neck[0]*1.45],[1.465,-.004,body.neck[0]*1.62,body.neck[0]*1.5],
        [1.495,-.004,body.neck[0]*1.45,body.neck[0]*1.38],[1.5,-.002,body.neck[0]*1.05,body.neck[0]*1.05]);
    },
  },
  { // Tracksuit: royal blue with white stripes, and running shoes.
    top: 0x1f4fb0, sleeve: 0x1f4fb0, long: true, cuff: 0xf1f3f5, bulk: .004, legs: 0x1b2333, belt: 0x1b2333,
    shoe: 0xf1f3f5, sole: 0xe2533c, seam: 0xf1f3f5,
    dress(t, layer, body, front) {
      const white = 0xf1f3f5;
      layer(white,1.225,1.262,.0065);
      layer(0xe2533c,1.205,1.225,.0065);
      layer(0x183f8f,.935,.985,.009);
      t.ribbon(white,[[0,1.27],[0,1.44]],.008,front,.005);
      t.tube(0x183f8f,[0,1.43,.008],[0,1.49,.008],body.neck[0]*1.22,body.neck[0]*1.14);
    },
  },
  { // Summer: a loose open-necked shirt, shorts, canvas shoes and a straw hat.
    top: 0xf0b83c, sleeve: 0xf0b83c, cuff: 0xf7ecd2, bulk: .008, legs: 0xc9b38a, belt: 0xc9b38a, shorts: true, hidesBelt: true,
    shoe: 0x2b6f86, sole: 0xf3efe2, hat: 'straw', seam: 0xb39c72,
    dress(t, layer, body, front) {
      t.profile(0xf0b83c,[.875,-.004,body.hips[0]+.018,body.hips[2]+.018],[.92,-.004,body.hips[0]+.02,body.hips[2]+.02],[.985,-.001,body.trunk[1]![2]+.012,body.trunk[1]![3]+.012]);
      const back = (y: number, x: number) => 2*ringAt(body.trunk,y,0)[1]-front(y,x);
      // Palm leaves here and there.
      for (const [x,y,r] of [[-.075,1.31,.5],[.08,1.21,-.6],[-.06,1.11,-.4],[.07,1.02,.6],[.1,1.33,.2],[-.11,1.2,.3]] as const) {
        t.ribbon(0x1d7f77,[[x-.03*Math.cos(r),y-.03*Math.sin(r)],[x+.03*Math.cos(r),y+.03*Math.sin(r)]],.013,front,.004);
        t.ribbon(0x1d7f77,[[x-.02*Math.sin(r),y-.024],[x+.02*Math.sin(r)+.002,y+.026]],.011,front,.0048);
        t.ribbon(0xe8573f,[[x-.018,y-.012],[x+.018,y-.004]],.009,front,.0056);
        t.ribbon(0x1d7f77,[[-x-.03*Math.cos(r),y-.03*Math.sin(r)],[-x+.03*Math.cos(r),y+.03*Math.sin(r)]],.013,back,-.004);
        t.ribbon(0x1d7f77,[[-x-.02*Math.sin(r),y-.024],[-x+.02*Math.sin(r)+.002,y+.026]],.011,back,-.0048);
        t.ribbon(0xe8573f,[[-x-.018,y-.012],[-x+.018,y-.004]],.009,back,-.0056);
      }
      t.ribbon(0xf7ecd2,[[0,.95],[0,1.36]],.006,front,.0022);
      for (const s of [-1,1]) t.ribbon(0xf7ecd2,[[s*.03,1.375],[s*.052,1.44]],.036,front,.005);
    },
  },
  { // Winter: a padded green parka, a scarf and a woollen hat.
    top: 0x3f5a3c, sleeve: 0x3f5a3c, long: true, cuff: 0x26331f, bulk: .02, legs: 0x2b2f38, belt: 0x33492f,
    shoe: 0x6a4a30, sole: 0x2b2420, boots: true, hidesBelt: true, hat: 'beanie', seam: 0x20232a,
    dress(t, layer, body, front) {
      const scarf = 0xc23b2e, seam = 0x33492f;
      t.profile(0x3f5a3c,[.8,-.004,body.hips[0]+.02,body.hips[2]+.024],[.86,-.004,body.hips[0]+.026,body.hips[2]+.03],[.94,-.002,body.trunk[0]![2]+.03,body.trunk[0]![3]+.03],[1.0,.001,body.trunk[1]![2]+.018,body.trunk[1]![3]+.018]);
      t.profile(seam,[.797,-.004,body.hips[0]+.021,body.hips[2]+.025],[.812,-.004,body.hips[0]+.023,body.hips[2]+.027]);
      // Quilted: the padding swells between the seams.
      for (const y of [1.02,1.12,1.22,1.32]) {
        layer(0x3f5a3c,y+.012,y+.088,.004);
        layer(seam,y-.004,y+.004,.0015);
      }
      t.ribbon(0x26331f,[[0,.98],[0,1.4]],.022,front,.0065);
      const n = body.neck[0];
      t.profile(scarf,[1.42,.004,n*1.2,n*1.2],[1.435,.004,n*1.6,n*1.6],[1.465,.006,n*1.7,n*1.7],[1.495,.01,n*1.45,n*1.5],[1.505,.01,n*1.1,n*1.1]);
      t.ribbon(scarf,[[-.03,1.43],[-.042,1.36],[-.046,1.25]],.058,front,.0115);
      t.ribbon(0xf0dfc0,[[-.0455,1.275],[-.046,1.262]],.058,front,.0125);
    },
  },
];

const shade = (hex: number, by: number) => new Color(hex).multiplyScalar(by).getHex();
const blend = (hex: number, other: number, t: number) => new Color(hex).lerp(new Color(other),t).getHex();

/** The slice of the body at a height. */
function ringAt(rings: readonly Ring[], y: number, grow: number): Ring {
  const above = Math.max(1,rings.findIndex(([top]) => top >= y));
  const a = rings[above-1]!, b = rings[above]!;
  const t = Math.min(1,Math.max(0,(y-a[0])/(b[0]-a[0])));
  const mix = (i: 1|2|3) => a[i]+(b[i]-a[i])*t;
  return [y,mix(1),mix(2)+grow,mix(3)+grow];
}

interface Choice { readonly woman: boolean; readonly skin: number; readonly hair: number; readonly tint: number; readonly outfit: Outfit; readonly body: Body }

function trunk({ skin, hair, tint, outfit, body }: Choice): Segment {
  const t = new Segment(), bulk = outfit.bulk ?? 0;
  t.ball(outfit.legs,[0,.9,-.018],...body.hips);
  t.profile(outfit.belt,[.912,-.012,body.hips[0]+.002,body.hips[2]+.005],[.956,-.012,body.hips[0]+.002,body.hips[2]+.005]);
  if (!outfit.hidesBelt) t.box(0x658098,[0,.932,-.018-body.hips[2]],.023,.056,.007);
  // The back pockets of the trousers, on the hips.
  if (outfit !== OUTFITS[5]) for (const s of [-1,1]) {
    const pocket = outfit.seam === 0xf1f3f5 ? shade(outfit.legs,.75) : outfit.seam ?? 0x304252;
    t.ribbon(pocket,[[s*.082,.812],[s*.082,.892]],.082,(y,x) => -.018-body.hips[2]*Math.sqrt(Math.max(0,1-(x/body.hips[0])**2-((y-.9)/body.hips[1])**2)),-.005);
  }
  t.profile(outfit.top,...body.trunk.map(([y,z,rx,rz]): Ring => [y,z,rx && rx+bulk,rz && rz+bulk]));
  const layer = (colour: number, from: number, to: number, grow: number) => {
    const between = body.trunk.map(([y]) => y).filter(y => y > from && y < to);
    t.profile(colour,...[from,...between,to].map(y => ringAt(body.trunk,y,grow+bulk)));
  };
  /** The chest at a height and a distance from its middle. */
  const front = (y: number, x: number) => {
    const [,z,rx,rz] = ringAt(body.trunk,y,bulk);
    return z+rz*Math.sqrt(Math.max(0,1-(x/rx)**2));
  };
  t.tube(skin,[0,1.42,.011],[0,1.57,.026],...body.neck);
  outfit.dress(t,layer,body,front);
  if (hair === LONG) {
    // Down the back. It hangs from the shoulders, so that it stays there when the head goes up.
    const out = 2*ringAt(body.trunk,1.34,0)[1]-front(1.34,0), lock = [1,.8,1.18,.9,1.25,.85,1.1,.95,1.2];
    t.strands(tint,[[1.19,out-.002,0,0],[1.2,out-.005,.042,.013],[1.28,out-.01,.077,.022],[1.38,out-.004,.092,.034],[1.45,-.09-bulk*.5,.094,.042],[1.52,-.06,.082,.05],[1.55,-.05,0,0]],n => lock[n%ROUND%9]!);
  }

  transmitter(t);
  for (const s of [-1,1]) {
    const { shoulder, elbow, arm } = body, r = (n: number) => n*arm+bulk*.8;
    const x = (n: number) => s*n, bend: Point = [x(elbow),1.066,.056], wrist: Point = [x(.125),1.066,.317];
    const upper: Point[] = [[x(shoulder*.7),1.413,.006],[x(shoulder*.86),1.401,.006],[x(shoulder*.99),1.365,.005],[x(shoulder+.01),1.31,.007]];
    const top = [r(.028),r(.052),r(.073),r(.08)];
    const reach = (t: number): Point => [x(elbow+(.125-elbow)*t),1.066,.056+.261*t];
    if (outfit.long) {
      const path: Point[] = [...upper,[x((shoulder+elbow)/2+.012),1.2,.018],[x(elbow+.003),1.105,.036],[x(elbow-.004),1.067,.068],reach(.3),reach(.84)];
      const wide = [...top,r(.071),r(.06),r(.057),r(.054),r(.044)];
      t.limb(outfit.sleeve,path,wide);
      t.limb(outfit.cuff,[reach(.8),reach(.95)],[r(.044)+.003,r(.039)+.002]);
      // The stripe of a tracksuit.
      if (outfit === OUTFITS[3]) t.limb(outfit.cuff,path.slice(3,6).map(([a,b,c],i): Point => [a+s*(wide[i+3]!*.62+.002),b,c]),wide.slice(3,6).map(w => w*.4));
    } else {
      const hem: Point = [x(elbow-.004),1.202,.026];
      t.limb(outfit.sleeve,[...upper,hem],[...top,r(.07)]);
      t.limb(outfit.cuff,[[x(elbow-.008),1.22,.0235],hem,[x(elbow-.003),1.197,.027]],[r(.0725),r(.0725),r(.0725)]);
      t.limb(skin,[[x(elbow-.004),1.23,.024],[x(elbow),1.15,.036],[x(elbow+.001),1.095,.045],[x(elbow-.005),1.064,.07],reach(.3),wrist],
        [.054*arm,.049*arm,.046*arm,.046*arm,.047*arm,.031*arm]);
    }
    t.limb(skin,[bend,wrist],[.036*arm,.031*arm]);
    const hand = .75+.25*arm;
    t.ball(skin,[s*.112,1.065,.341],.04*hand,.045*hand,.064*hand);
    // Fingers round the case, and the thumbs on the two sticks.
    for (const k of [0,1,2]) t.tube(skin,[s*.124,1.058-k*.004,.322+k*.021],[s*.094,1.024+k*.003,.338+k*.02],.0125*hand,.0105*hand);
    t.tube(skin,[s*.113,1.092,.333],[s*.057,1.147,.363],.017*hand,.013*hand);
    // The strap goes round the neck to the hook of the transmitter.
    const chest = Math.max(.159,front(1.346,.06)+.012);
    t.tube(red,[s*.069,1.47,.065],[s*.06,1.346,chest],.011);
    t.tube(red,[s*.06,1.346,chest],[0,1.081,.292],.01);
  }
  return t;
}

function transmitter(t: Segment): void {
  t.box(black,[0,1.049,.361],.204,.096,.16,-.26);
  t.box(0x485061,[0,1.089,.366],.185,.031,.145,-.26);
  t.box(0x88cfcd,[0,1.091,.317],.09,.009,.036,-.26);
  t.tube(black,[0,1.064,.42],[0,1.218,.466],.008,.006);
  for (const s of [-1,1]) {
    t.tube(black,[s*.054,1.084,.376],[s*.054,1.116,.369],.032);
    t.tube(ash,[s*.054,1.11,.369],[s*.054,1.146,.362],.006);
    t.tube(ash,[s*.076,1.111,.423],[s*.076,1.154,.434],.004);
  }
}

function head(choice: Choice): Segment {
  const h = new Segment(), { woman, skin, tint, hair, body, outfit } = choice;
  h.profile(skin,...body.skull);
  const wide = body.skull[4]![2], brow = hair === BALD ? blend(skin,0x241a16,.55) : blend(tint,0x1c1614,.35);
  // A nose with a bridge, and lips in a darker shade of the skin.
  h.tube(skin,[0,1.655,.127],[0,1.617,.14],.008,woman ? .011 : .013);
  h.ball(skin,[0,1.613,.137],woman ? .013 : .0165,woman ? .012 : .015,.013,10);
  const mouth = blend(skin,woman ? 0xa8424a : 0x5b2620,woman ? .4 : .38);
  h.ball(mouth,[0,1.571,.1285],woman ? .023 : .024,.0045,.0075,10);
  h.ball(blend(mouth,skin,.25),[0,1.565,.128],woman ? .018 : .019,woman ? .006 : .005,.0075,10);
  for (const s of [-1,1]) {
    h.ball(skin,[s*(wide-.002),1.622,.016],.015,.026,.019);
    if (outfit.glasses !== 'visor') {
      h.ball(0xf2efe8,[s*.034,eyeHeight,.1205],.0165,.0085,.009,10);
      h.ball(0x2c1c12,[s*.034,eyeHeight,.1262],.0074,.0078,.0045,8);
      // The lid, thicker with lashes, and the eyebrow.
      h.box(woman ? 0x15100e : shade(skin,.6),[s*.035,eyeHeight+.0085,.127],.035,woman ? .0045 : .003,.008,0,-s*.05);
      h.box(brow,[s*.037,1.6745,.1235],.037,woman ? .005 : .008,.012,0,s*.025);
      h.box(brow,[s*.0585,1.674,.1145],.013,woman ? .004 : .0065,.012,0,-s*.35);
    }
  }
  if (outfit.glasses === 'visor') {
    h.box(black,[0,eyeHeight,.131],.157,.008,.009);
    for (const s of [-1,1]) h.ball(0x172735,[s*.043,eyeHeight-.004,.125],.04,.027,.014);
  } else if (outfit.glasses === 'aviator') {
    h.tube(0xc9a24a,[-.02,eyeHeight+.012,.139],[.02,eyeHeight+.012,.139],.0028);
    for (const s of [-1,1]) {
      h.ball(0xc9a24a,[s*.041,eyeHeight-.006,.126],.0365,.0305,.011);
      h.ball(0x2d3a30,[s*.041,eyeHeight-.006,.1285],.0335,.0275,.0125);
    }
  }
  if (outfit.glasses) for (const s of [-1,1]) {
    h.tube(outfit.glasses === 'visor' ? black : 0xc9a24a,[s*(wide-.005),1.649,.111],[s*(wide+.002),1.646,-.009],outfit.glasses === 'visor' ? .006 : .003);
  }
  if (hair !== BALD) scalp(h,choice);
  if (outfit.hat) hat(h,outfit.hat);
  return h;
}

function scalp(h: Segment, { woman, hair, tint, outfit }: Choice): void {
  const covered = outfit.hat !== undefined;
  // Under a hat the hair lies flat, and shows below it.
  const thick = (free: number) => covered ? .0065 : free, lift = (free: number) => covered ? 0 : free;
  if (hair === SHORT && woman) h.mane(tint,{ front:1.1, side:1.72, nape:2.15, thick:thick(.017), lift:lift(.02), open:.88, sweep:.3 });
  else if (hair === SHORT) h.mane(tint,{ front:1.0, side:1.62, nape:2.08, thick:thick(.0095), lift:lift(.026), open:1.15, sweep:.12 });
  else if (hair === CURLY) h.mane(tint,{ front:1.0, side:1.6, nape:2.05, thick:thick(.01), lift:0, open:1.05 });
  else if (hair === PONYTAIL || hair === BUN) h.mane(tint,{ front:.98, side:1.58, nape:1.98, thick:thick(.007), lift:lift(.006), open:1.12 });
  else h.mane(tint,{ front:1.04, side:1.55, nape:1.55, thick:thick(.017), lift:lift(.014), open:.9, sweep:.22,
    drop:hair === LONG ? .185 : woman ? .125 : .095 });
  if (hair === CURLY) {
    const light = shade(tint,1.3);
    for (let i=0;i<72;i++) {
      // Even over the head, from the crown down; none of it on the face.
      const y = 1-1.42*(i+.5)/72, turn = i*2.39996, r = Math.sqrt(1-y*y);
      const x = r*Math.cos(turn), z = r*Math.sin(turn);
      if (y < .1 && z > .12 || y < .5 && z > .45) continue;
      const top = 1.655+.115*y;
      if (covered && top > 1.665) continue;
      const size = (woman ? .029 : .023)*(1+.16*Math.sin(i*7));
      h.ball(i%3 ? tint : light,[.093*x,top,.014+.112*z],size,size,size,8);
    }
    if (woman) for (const s of [-1,1]) for (const [y,z] of [[1.6,-.01],[1.565,-.035],[1.6,-.06]] as const) h.ball(tint,[s*.086,y,z],.032,.032,.032,9);
  }
  if (hair === PONYTAIL) {
    const y = covered ? 1.645 : woman ? 1.715 : 1.67, lock = [.85,1.2,.95,1.3,.8,1.1,1];
    h.limb(red,[[0,y,-.082],[0,y-.003,-.112]],[.021,.021]);
    h.limb(tint,[[0,y,-.09],[0,y+.004,-.122],[0,y-.025,-.15],[0,y-.085,-.162],[0,y-.16,-.157],[0,y-.215,-.147],[0,y-.245,-.14]],
      [.014,.019,.029,.031,.026,.015,.003],n => lock[n%SIDES%7]!);
  }
  if (hair === BUN) {
    const y = covered ? 1.64 : woman ? 1.74 : 1.715;
    h.limb(shade(tint,.7),[[0,y-.004,-.07],[0,y-.002,-.088]],[.036,.036]);
    // Wound on itself.
    h.ball(tint,[0,y,-.106],.037,.036,.028,14);
    for (const [r,z,size] of [[.028,-.1,.017],[.013,-.121,.014]] as const) {
      const path = Array.from({ length:13 },(_,i): Point => [r*Math.cos(i*Math.PI/6),y+r*Math.sin(i*Math.PI/6),z]);
      h.limb(shade(tint,1.18),path,path.map(() => size));
    }
  }
}

function hat(h: Segment, kind: NonNullable<Outfit['hat']>): void {
  if (kind === 'cap') {
    h.profile(red,[1.684,.014,.097,.123],[1.726,.013,.096,.12],[1.769,.007,.076,.088],[1.786,.004,.044,.055],[1.79,.004,0,0]);
    h.ball(navy,[0,1.683,.127],.098,.01,.091);
    h.ball(red,[0,1.79,.004],.012,.008,.012);
    h.box(ash,[0,1.727,.133],.052,.012,.005);
  } else if (kind === 'straw') {
    const straw = 0xdcbf7c;
    h.profile(straw,[1.686,.012,.09,.11],[1.683,.012,.178,.2],[1.69,.012,.182,.204],[1.704,.012,.103,.126]);
    h.profile(straw,[1.692,.012,.103,.126],[1.75,.01,.094,.114],[1.783,.008,.078,.096],[1.79,.008,.03,.04],[1.788,.008,0,0]);
    h.profile(0x2b4a5e,[1.7,.012,.1045,.1275],[1.728,.011,.1005,.1225]);
  } else {
    const wool = 0xd29a2f, rib = 0xb27f22;
    h.profile(wool,[1.69,.012,.099,.12],[1.74,.008,.096,.114],[1.785,.002,.07,.083],[1.803,0,.03,.036],[1.806,0,0,0]);
    h.profile(rib,[1.682,.014,.099,.122],[1.688,.014,.105,.128],[1.722,.012,.105,.127],[1.728,.012,.098,.119]);
    h.ball(0xf0dfc0,[0,1.822,-.002],.032,.03,.032,10);
  }
}

/** A leg: the parts above and below the knee, and where they hinge. */
export interface Leg { readonly upper: Segment; readonly lower: Segment; readonly hip: Point; readonly knee: Point; readonly side: number }

function leg({ skin, outfit, body }: Choice, s: number): Leg {
  const upper = new Segment(), lower = new Segment(), { leg: r, foot: f } = body, cloth = outfit.legs;
  const seam = outfit.seam ?? 0x304252;
  const hip: Point = [s*body.hip,.906,0], knee: Point = [s*body.knee,.482,.021];
  const ankle: Point = [s*body.ankle,.087,-.018];
  const down = (y: number, z: number): Point => {
    const x = y > knee[1] ? body.hip+(body.knee-body.hip)*(hip[1]-y)/(hip[1]-knee[1]) : body.knee+(body.ankle-body.knee)*(knee[1]-y)/(knee[1]-ankle[1]);
    return [s*x,y,z];
  };
  if (outfit.shorts) {
    upper.limb(skin,[down(.7,.01),down(.58,.017),down(.51,.022),down(.47,.02)],[.075*r,.064*r,.057*r,.05*r]);
    upper.limb(cloth,[down(.94,0),down(.9,0),down(.72,.01),down(.565,.016)],[.075*r,.093*r,.095*r,.09*r]);
    upper.limb(seam,[down(.578,.0155),down(.562,.016)],[.0915*r,.0915*r]);
    lower.limb(skin,[down(.51,.021),down(.46,.018),down(.36,-.012),down(.28,-.016),down(.18,-.014),down(.09,-.018)],
      [.05*r,.053*r,.058*r,.052*r,.037*r,.035*r]);
    lower.limb(0xf3efe2,[down(.15,-.013),down(.08,-.018)],[.042*r,.042*r]);
  } else {
    const above = [[.94,0],[.9,0],[.72,.008],[.58,.017],[.5,.021],[.455,.017]] as const, below = [[.52,.021],[.46,.017],[.36,-.008],[.24,-.012],[.09,-.018]] as const;
    const wide = [.075*r,.092*r,.086*r,.074*r,.069*r,.058*r], narrow = [.056*r,.068*r,.069*r,.06*r,.055*r];
    upper.limb(cloth,above.map(([y,z]) => down(y,z)),wide);
    lower.limb(cloth,below.map(([y,z]) => down(y,z)),narrow);
    if (outfit === OUTFITS[3]) {
      const stripe = (path: readonly (readonly [number,number])[], width: number[]) =>
        [path.map(([y,z],i): Point => [down(y,z)[0]+s*(width[i]!*.72+.004),y,z]),width.map(w => w*.3)] as const;
      upper.limb(seam,...stripe(above.slice(1,5),wide.slice(1,5)));
      lower.limb(seam,...stripe(below.slice(1),narrow.slice(1)));
    }
  }
  // The big pockets of work trousers, on the side.
  if (outfit === OUTFITS[1]) upper.box(seam,[s*(body.knee+.062*r),.64,.012],.03,.13,.085,0,s*.03);
  if (outfit.boots) {
    lower.tube(outfit.shoe,[s*body.ankle,.2,-.012],[s*body.ankle,.08,-.016],.071*r,.062*r);
    lower.tube(shade(outfit.shoe,.7),[s*body.ankle,.206,-.012],[s*body.ankle,.192,-.013],.074*r);
  } else if (!outfit.shorts) lower.tube(shade(cloth,.68),[s*body.ankle,.117,-.015],[s*body.ankle,.093,-.018],.055*r);
  lower.ball(outfit.shoe,[s*body.ankle,.064,.047],.067*f,.062,.146*f);
  lower.ball(outfit.sole,[s*body.ankle,.025,.046],.07*f,.025,.149*f);
  lower.box(outfit.sole,[s*body.ankle,.106,.047+.042*f],.066*f,.012,.04,.32);
  return { upper, lower, hip, knee, side: s };
}

/** Where the head turns on the neck. */
export const NECK: Point = [0,1.52,.021];
export interface Figure { readonly trunk: Segment; readonly head: Segment; readonly legs: readonly Leg[] }

/** The figure of a look; a number that is not one gives the first. */
export function figure(look: number): Figure {
  const { sex, skin, hair, hairColour, outfit } = unpackLook(isLook(look) ? look : 0);
  const choice: Choice = {
    woman: sex === 1, body: sex === 1 ? WOMAN : MAN, skin: SKIN_TONES[skin]!, hair, tint: HAIR_COLOURS[hairColour]!, outfit: OUTFITS[outfit]!,
  };
  return { trunk: trunk(choice), head: head(choice), legs: [-1,1].map(s => leg(choice,s)) };
}
