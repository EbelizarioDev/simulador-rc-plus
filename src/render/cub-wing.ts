import { BufferGeometry, Float32BufferAttribute, type Mesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AirframeModel } from './airframe';
import { panelPlanformAt, type PanelDimensions } from './geometry';

const stations = [0,.004,.017,.042,.09,.16,.255,.37,.50,.64,.79,.94,.99,1];

// The owner's overhead view puts the break 153 px from centre on a 785 px
// wing. These are visible panel/servo locations, not aerodynamic coefficients.
export const cubBays = { root: .067, split: .331, flapServo: .184, aileronServo: .504 } as const;

/** How a foam panel is moulded: edge radius, half thickness and camber in metres. */
export interface PanelStyle {
  readonly edge: number;
  readonly half: number;
  readonly camber: number;
  /** Shallow bays between the ribs of a covered wing. */
  readonly scallop: boolean;
  /** Where the first bay starts from the centreline, and the ribs' pitch. Omitted: this file's wing. */
  readonly bays?: { readonly root: number; readonly pitch: number };
  /** Height of the panel's plane over its root's, and its thickness over the usual, along the span. */
  readonly rise?: (absZ: number) => number;
  readonly swell?: (absZ: number) => number;
}
const CUB_WING: PanelStyle = { edge: .00058, half: .0154, camber: .0042, scallop: true };
const CUB_TAIL: PanelStyle = { edge: .00058, half: .007, camber: 0, scallop: false };

/** The panel's middle line and half thickness at a point of its plan. */
export function skinAt(panel: PanelDimensions, style: PanelStyle, x: number, absZ: number): { middle: number; half: number } {
  const { leadingX, chord } = panelPlanformAt(panel,absZ);
  const u = Math.max(0,Math.min(1,(leadingX-x)/Math.max(.00001,chord)));
  const taper = Math.min(1,Math.sqrt(chord/panel.rootChord)*1.3)*(style.swell?.(absZ) ?? 1);
  const arc = Math.sqrt(4*u*(1-u));
  // A fuller leading edge and a slightly cambered upper surface.
  return {
    middle: panel.midPlaneY + (style.rise?.(absZ) ?? 0) + style.camber*taper*arc*(1-u*u),
    half: taper*(style.edge+arc*style.half*(1-.69*u)),
  };
}

/** Make both skins and cap the foam on the four exposed edges. The edge vertices
 * are separate so the bevel never pulls the surface normals towards the end caps. */
export function section(panel: PanelDimensions, span: number[], style: PanelStyle,
  cut?: { hinge: number | ((z: number) => number); moving: boolean }): BufferGeometry {
  const vertices: number[] = [], faces: number[] = [];
  const n = stations.length;
  const wall = (a: number, b: number) => {
    const start = vertices.length/3;
    for (const id of [a,b,a+1,b+1]) vertices.push(vertices[3*id]!,vertices[3*id+1]!,vertices[3*id+2]!);
    faces.push(start,start+1,start+2,start+1,start+3,start+2);
  };
  for (const [i,z] of span.entries()) {
    const { leadingX, chord } = panelPlanformAt(panel,Math.abs(z));
    const rear = leadingX - chord;
    const hinge = typeof cut?.hinge === 'function' ? cut.hinge(Math.abs(z)) : cut?.hinge ?? rear;
    const gap = Math.min(.00037,chord*.015);
    const a = cut?.moving ? hinge-gap : leadingX;
    const b = cut && !cut.moving ? hinge+gap : rear;
    for (const [j,t] of stations.entries()) {
      const x = a+(b-a)*t;
      // Inset at each hinge so the lower edge clears the wing when deploying flaps.
      const { middle: y, half: h } = skinAt(panel,style,x,Math.abs(z));
      // Shallow moulded bays between the ribs. Keep hinge edges, mounting
      // section and underside fair for the moving trailing edge.
      const scallop = style.scallop && cut && !cut.moving
        ? .0013 * Math.pow(Math.sin(Math.PI*(Math.abs(z)-(style.bays?.root ?? cubBays.root))/(style.bays?.pitch ?? .066)),2)
          * Math.pow(Math.sin(Math.PI*t),2) : 0;
      const bevel = Math.max(0, 1-Math.abs(x-hinge)/.004);
      const relief = cut ? 1-.58*bevel : 1;
      const id = vertices.length/3;
      vertices.push(x,y+h*relief-scallop,z,x,y-h*relief,z);
      if (i && j) {
        const previous = id-2*n;
        faces.push(previous-2,previous,id, previous-2,id,id-2);
        faces.push(previous-1,id+1,previous+1, previous-1,id-1,id+1);
      }
    }
  }
  const far = 2*n*(span.length-1);
  for (let j=2;j<2*n;j+=2) {
    wall(j,j-2);
    wall(far+j-2,far+j);
  }
  for (let i=2*n;i<=far;i+=2*n) {
    wall(i-2*n,i);
    wall(i+2*n-2,i-2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(vertices,3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

/** Express a part built in airframe axes around the hinge that carries it. */
export function local(mesh: Mesh, geometry: BufferGeometry): void {
  const pivot = mesh.parent!;
  pivot.updateMatrix();
  mesh.geometry = geometry.applyMatrix4(pivot.matrix.clone().invert());
}

/** On the display model each servo moves the entire trailing edge in a real
 * cutout. Reuse the rig's hinges, published span and sampled stabilizer outline. */
export function cubWing(model: AirframeModel): void {
  const { parts, dimensions: d, flaps } = model;
  const { wing, aileron } = d;
  const { root, split } = cubBays;
  const fixed = [section(wing,[-root,0,root],CUB_WING)];
  for (const s of [-1,1]) {
    const extent = (a: number,b: number) => s < 0 ? [-b,-a] : [a,b];
    const panelPair = (mesh: Mesh, start: number, end: number, hinge: number) => {
      const steps = Math.ceil((end-start)/.011);
      const ribs = Array.from({length:steps+1},(_,i)=>s*(start+(end-start)*i/steps));
      fixed.push(section(wing,s<0 ? ribs.reverse() : ribs,CUB_WING,{hinge,moving:false}));
      local(mesh, section(wing,extent(start+.00052,end-.00052),CUB_WING,{hinge,moving:true}));
    };
    panelPair(s<0 ? flaps!.left : flaps!.right,root,split,d.flaps!.hingeX);
    panelPair(s<0 ? parts.aileronLeft : parts.aileronRight,split,aileron.outerZ,aileron.hingeX);
    const tip = Array.from({length: 14},(_,i)=>s*(aileron.outerZ+
      (wing.span*.5-aileron.outerZ)*Math.sin(i*Math.PI/26)));
    fixed.push(section(wing, s<0 ? tip.reverse() : tip,CUB_WING));
  }
  parts.wing.geometry = mergeGeometries(fixed);

  // Where the ellipse closes to zero chord, end the two shells just short of
  // the mathematical tip so that both end caps have a well-defined normal.
  const horizontal = d.tailplane;
  const half = horizontal.planform!.map(p => Math.min(.9999,p.u)*horizontal.span*.5);
  const span = [...half.slice(1).reverse().map(z=>-z),...half];
  const hinge = d.elevator.hingeX;
  parts.tailplane.geometry = section(horizontal,span,CUB_TAIL,{hinge,moving:false});
  local(parts.elevator,section(horizontal,span,CUB_TAIL,{hinge,moving:true}));
}
