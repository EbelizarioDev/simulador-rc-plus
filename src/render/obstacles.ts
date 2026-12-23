import {
  Box3, BoxGeometry, InstancedMesh, Matrix4, Mesh, Quaternion, Triangle, Vector3,
  type Object3D, type Scene,
} from 'three';
import { OBB } from 'three/addons/math/OBB.js';
import type { ObstacleContact } from '../core/contact-damage';
import { TIP_BREAK_FRACTION, type DamageZone, type LostPart } from '../core/damage';
import { add, cross, dot, rotateBodyToWorld, rotateWorldToBody, sub, vec3, type Vec3 } from '../core/frames';
import { gearAt } from '../core/gear';
import type { FlightState } from '../core/simulation';
import type { AirframeDimensions } from './geometry';
import { attitudeToThree } from './frame';
import { parking } from './parking';

// Only physical meshes enter the index. Shadows, ground paint, practice guides,
// pilots, replay paths and other aircraft all have different semantics.
const solids: Record<string,string> = {
  club:'Instalaciones del club', mesaBuildings:'Instalaciones de Mesa Colorada',
  schoolGrounds:'Instalaciones de COBAES', footballNets:'Red de la portería',
  treeTrunks:'Tronco', treeCanopies:'Copa de árbol', guamuchilCanopies:'Copa de árbol',
  guamuchilPalms:'Palmera', scrub:'Matorral o roca', yucca:'Yuca',
  clubParking:'Vehículo', windSockPole:'Poste de la manga', pilotStations:'Puesto de piloto',
  fenceRails:'Cerca', fencePosts:'Cerca', pitTables:'Mesa', ridge:'Ladera', sierra:'Sierra', sandstone:'Meseta',
  limboBar:'Barra de limbo', limboPost:'Barra de limbo', racePylon:'Pilón',
};

type Crown = { center:Vector3; radii:Vector3 };
type Solid = { label:string; bounds:Box3; shape:OBB | Triangle | Crown };
const cell = (x:number) => Math.floor(x/10);
const key = (x:number,z:number) => x*65536+z;
const one = new Vector3(1,1,1);

/** Mesh bounds are insufficient for a pair of cars, an open shelter or a net.
 * Preserve the individual boxes and triangles, including each instance transform. */
function readMesh(mesh: Mesh, label:string, emit:(solid:Solid)=>void): void {
  const g = mesh.geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  mesh.updateWorldMatrix(true,false);
  const world = new Matrix4();
  const positions = g.getAttribute('position');
  const trim = g.getAttribute('vehicleTrim');
  const names = mesh.userData.obstacles as string[] | undefined;
  const count = mesh instanceof InstancedMesh ? mesh.count : 1;
  for (let i=0; i<count; i++) {
    if (mesh instanceof InstancedMesh) {
      mesh.getMatrixAt(i,world);
      world.premultiply(mesh.matrixWorld);
    } else world.copy(mesh.matrixWorld);
    if (g instanceof BoxGeometry) {
      const bounds = g.boundingBox!.clone().applyMatrix4(world);
      // Paved aprons and paths remain part of the flat, drivable surface.
      if (bounds.max.y <= .17 && bounds.max.x - bounds.min.x > 3 && bounds.max.z - bounds.min.z > 1) continue;
      emit({label:names?.[i] ?? label,bounds,shape:new OBB().fromBox3(g.boundingBox!).applyMatrix4(world)});
    } else if (mesh.name.endsWith('Canopies')) {
      // Foliage is drawn on intersecting transparent cards. Follow the mass of
      // the leaves with an ellipsoid rather than colliding with empty corners.
      const center = new Vector3().setFromMatrixPosition(world);
      const radii = new Vector3().setFromMatrixScale(world).multiply(new Vector3(.91,1.13,.91));
      emit({label,bounds:new Box3().setFromCenterAndSize(center,radii.clone().multiplyScalar(2)),shape:{center,radii}});
    } else {
      const index = g.index;
      const vertex = (j:number) => index ? index.getX(j) : j;
      for (let j=0;j<(index?.count ?? positions.count);j+=3) {
        const shape = new Triangle().setFromAttributeAndIndices(positions,vertex(j),vertex(j+1),vertex(j+2));
        shape.a.applyMatrix4(world);
        shape.b.applyMatrix4(world);
        shape.c.applyMatrix4(world);
        const bounds = new Box3().setFromPoints([shape.a,shape.b,shape.c]);
        const vehicle = trim && parking[trim.getX(vertex(j))];
        emit({label:vehicle?.name ?? label,bounds,shape});
      }
    }
  }
}

/** Local axes are forward, up and right. Keep the space between the wheels,
 * below the tips and above the tail empty, even in a bank. */
type Part = { zone:DamageZone; box:Box3; part?:LostPart|undefined; /** The whole remaining panel it belongs to. */ panel:Box3 };
function airframeBoxes(d:AirframeDimensions, lost:readonly LostPart[] = [], legs = true): Part[] {
  const boxes: Part[] = [];
  const add = (zone:DamageZone,x:number,y:number,z:number,w:number,h:number,span:number,part?:LostPart) => {
    if (part && lost.includes(part)) return;
    const box = new Box3().setFromCenterAndSize(new Vector3(x,y,z),new Vector3(w,h,span));
    boxes.push({zone,box,part,panel:box});
  };
  const { wing, tailplane, fin, gear, propeller, noseX, tailX, fuselageWidth:w, fuselageHeight:h } = d;
  // One box per piece that can come off, over the panel that remains of the wing or the tailplane.
  const pieces = (zone:DamageZone,p:typeof wing|typeof tailplane,cuts:readonly [LostPart,number,number][]) => {
    const first = boxes.length;
    for (const [part,from,to] of cuts) {
      if (part==='leftTip' && lost.includes('leftWing') || part==='rightTip' && lost.includes('rightWing')) continue;
      add(zone,p.leadingEdgeX-p.rootChord/2,p.midPlaneY,(from+to)*p.span/4,p.rootChord,p.thickness,(to-from)*p.span/2,part);
    }
    const panel = new Box3();
    for (const piece of boxes.slice(first)) {
      panel.union(piece.box);
      piece.panel = panel;
    }
  };
  const cut = TIP_BREAK_FRACTION;
  pieces('wing',wing,[['leftTip',-1,-cut],['leftWing',-cut,0],['rightWing',0,cut],['rightTip',cut,1]]);
  pieces('tail',tailplane,[['leftStabilizer',-1,0],['rightStabilizer',0,1]]);
  add('tail',fin.leadingEdgeX-fin.rootChord/2,fin.baseY+fin.height/2,0,fin.rootChord,fin.height,fin.thickness);
  add('motorMount',(noseX+tailX)/2,0,0,d.length,h*.52,w*.5);
  add('motorMount',0,wing.midPlaneY*.24,0,d.length*.38,h,w);
  // Approximate the swept propeller disc with two overlapping rectangles.
  const twin = d.engines;
  if (propeller.intake) add('propeller',propeller.intake.x,propeller.intake.y*.75,0,.03,.045,.09);
  else for (const {y,z,part} of twin ?? [{y:0,z:0}] as NonNullable<typeof twin>) {
    for (const scale of [.62,1]) add('propeller',propeller.stationX,y,z,.025,propeller.diameter*scale,propeller.diameter*.62/scale,part);
  }
  // A folded wheel is inside the wing.
  if (!legs) return boxes;
  for (const side of [-1,1]) {
    add('gear',gear.mainStationX,gear.axleY,side*gear.halfTrack,2*gear.wheelRadius,2*gear.wheelRadius,gear.wheelWidth,
      side<0?'mainLeft':'mainRight');
  }
  add('gear',gear.thirdStationX,gear.thirdAxleY,0,2*gear.thirdWheelRadius,2*gear.thirdWheelRadius,gear.thirdWheelWidth,
    gear.thirdStationId);
  return boxes;
}

const none: readonly ObstacleContact[] = [];

/** How fast the aircraft runs into a contact, m/s. */
function closing({position,velocity,attitude,rates}:FlightState, {point,normal}:{point:Vec3;normal:Vec3}): number {
  const arm = rotateWorldToBody(attitude,sub(point,position));
  return -dot(add(velocity,rotateBodyToWorld(attitude,cross(rates,arm))),normal);
}

export class FieldObstacles {
  private readonly cells = new Map<number,Solid[]>();
  private readonly moving: {root:Object3D;label:string;reach:number}[] = [];
  private dimensions?:AirframeDimensions;
  private lost: readonly LostPart[] | undefined;
  private legs = true;
  private boxes: readonly Part[] = [];
  private readonly candidates: Solid[] = [];
  private readonly from = new Vector3();
  private readonly to = new Vector3();
  private readonly area = new Box3();
  private readonly matrix = new Matrix4();
  private readonly inverse = new Matrix4();
  private readonly triangle = new Triangle();
  private readonly body = new OBB();
  private readonly panel = new OBB();
  private readonly temp = new Vector3();
  private readonly closest = new Vector3();
  private readonly partBounds = new Box3();
  private readonly swept = new Box3();
  private readonly orientation = new Quaternion();

  constructor(scene:Scene) {
    const insert = (solid:Solid) => {
      const {min,max} = solid.bounds;
      for (let x=cell(min.x);x<=cell(max.x);x++) for (let z=cell(min.z);z<=cell(max.z);z++) {
        const k = key(x,z);
        const list = this.cells.get(k);
        if (list) list.push(solid);
        else this.cells.set(k,[solid]);
      }
    };
    scene.traverseVisible(node=>{
      if (node.name==='windSockPivot') this.moving.push({root:node,label:'Manga de viento',reach:4});
      if (node.name==='windPump' && node.parent) this.moving.push({root:node.parent,label:'Molino',reach:5});
      const label = solids[node.name];
      if (label && node instanceof Mesh) readMesh(node,label,insert);
    });
  }

  private readonly consider = (solid:Solid) => {
    if (this.area.intersectsBox(solid.bounds)) this.candidates.push(solid);
  };

  hit(before:FlightState, after:FlightState, d:AirframeDimensions): string | undefined {
    return this.contact(before,after,d)?.label;
  }

  /** The first contact of the step: the frame of a goal before its net. */
  contact(before:FlightState, after:FlightState, d:AirframeDimensions): ObstacleContact | undefined {
    return this.contacts(before,after,d)[0];
  }

  /** Everything the first part of the step to touch anything touches, at most once per airframe box. */
  contacts(before:FlightState, after:FlightState, d:AirframeDimensions, lost?:readonly LostPart[]): readonly ObstacleContact[] {
    const a=before.position,b=after.position;
    this.from.set(a.x,-a.z,a.y);
    this.to.set(b.x,-b.z,b.y);
    const reach = Math.max(d.wing.span/2,d.length);
    this.area.makeEmpty().expandByPoint(this.from).expandByPoint(this.to).expandByScalar(reach);
    const {min,max} = this.area;
    this.candidates.length = 0;
    for (let x=cell(min.x);x<=cell(max.x);x++) for (let z=cell(min.z);z<=cell(max.z);z++) {
      const list = this.cells.get(key(x,z));
      if (list) for (const solid of list) this.consider(solid);
    }
    for (const part of this.moving) {
      if (this.area.distanceToPoint(part.root.position)>part.reach) continue;
      part.root.traverseVisible(node=>{if (node instanceof Mesh) readMesh(node,part.label,this.consider);});
    }
    if (!this.candidates.length) return none;
    const legs = gearAt(after) > .5;
    if (d!==this.dimensions || lost!==this.lost || legs!==this.legs) {
      this.boxes = airframeBoxes(d,lost,legs);
      this.legs = legs;
      this.dimensions = d;
      this.lost = lost;
    }
    // Cover the complete 4 ms step, subdividing fast passes to bound the
    // excess at diagonal corners. Rotation padding covers both endpoints.
    const start = attitudeToThree(before.attitude), end = attitudeToThree(after.attitude);
    const turn = start.angleTo(end)*reach;
    const n = Math.max(1,Math.ceil((this.from.distanceTo(this.to)+turn)/.05));
    for (let i=0;i<n;i++) {
      const t=(i+.5)/n;
      this.orientation.slerpQuaternions(start,end,t);
      this.matrix.compose(this.temp.lerpVectors(this.from,this.to,t),this.orientation,one);
      this.inverse.copy(this.matrix).invert();
      const delta = this.temp.subVectors(this.to,this.from).applyQuaternion(this.orientation.invert());
      delta.set(Math.abs(delta.x),Math.abs(delta.y),Math.abs(delta.z)).addScalar(turn).multiplyScalar(.5/n);
      const frame: ObstacleContact[] = [], nets: ObstacleContact[] = [];
      for (const {zone,part,box,panel} of this.boxes) {
        this.swept.copy(box).expandByVector(delta);
        this.partBounds.copy(this.swept).applyMatrix4(this.matrix);
        this.body.fromBox3(this.swept);
        this.body.center.applyMatrix4(this.matrix);
        this.body.rotation.setFromMatrix4(this.matrix);
        let solidHit: ObstacleContact | undefined, netHit: ObstacleContact | undefined, fastest = -Infinity;
        for (const solid of this.candidates) {
          if (!this.partBounds.intersectsBox(solid.bounds) || !this.touches(solid.shape)) continue;
          // The net ends inside the frame. Report the post or crossbar at a seam.
          this.panel.fromBox3(this.swept.copy(panel).expandByVector(delta));
          this.panel.center.applyMatrix4(this.matrix);
          this.panel.rotation.copy(this.body.rotation);
          this.swept.copy(box).expandByVector(delta);
          const found = this.describe(solid,zone,part);
          if (solid.label === solids.footballNets) { netHit ??= found; continue; }
          // Of the faces of a trunk or a corner, the one the piece is running into.
          const approach = closing(after,found);
          if (approach > fastest) { fastest = approach; solidHit = found; }
        }
        if (solidHit) frame.push(solidHit);
        else if (netHit) nets.push(netHit);
      }
      if (frame.length || nets.length) return frame.length ? frame : nets;
    }
    return none;
  }

  private describe({label,shape}:Solid, zone:DamageZone, part?:LostPart): ObstacleContact {
    const normal = new Vector3();
    const point = new Vector3();
    if (shape instanceof OBB) {
      // Choose the obstacle face with least penetration, accounting for the
      // rotated panel's extent. A wingtip sliding along a wall hits its side, and
      // the cut between two pieces of one wing is not a face to push on.
      const offset = this.panel.center.clone().sub(shape.center);
      const axis = new Vector3();
      const local = new Vector3();
      const inverse = this.panel.rotation.clone().transpose();
      let least = Infinity;
      for (let i=0;i<3;i++) {
        axis.setFromMatrix3Column(shape.rotation,i);
        local.copy(axis).applyMatrix3(inverse);
        local.set(Math.abs(local.x),Math.abs(local.y),Math.abs(local.z));
        const depth = shape.halfSize.getComponent(i)+local.dot(this.panel.halfSize)-Math.abs(offset.dot(axis));
        if (depth < least) { least=depth; normal.copy(axis).multiplyScalar(offset.dot(axis)<0?-1:1); }
      }
      shape.clampPoint(this.body.center,point);
    } else if (shape instanceof Triangle) {
      shape.getNormal(normal);
      shape.closestPointToPoint(this.body.center,point);
      // A sheet has two sides: push toward the one the aircraft comes from.
      if (this.closest.setFromMatrixPosition(this.matrix).sub(point).dot(normal) < 0) normal.negate();
    } else {
      this.body.clampPoint(shape.center,point);
      normal.subVectors(point,shape.center);
      if (normal.lengthSq() < 1e-12) normal.subVectors(this.body.center,shape.center);
      normal.divide(shape.radii).divide(shape.radii).normalize();
    }
    const ned = (p:Vector3) => vec3(p.x,p.z,-p.y);
    return {label,zone,normal:ned(normal),point:ned(point),...(part && {part})};
  }

  private touches(shape:Solid['shape']): boolean {
    if (shape instanceof OBB) return this.body.intersectsOBB(shape);
    if (shape instanceof Triangle) {
      this.triangle.copy(shape);
      this.triangle.a.applyMatrix4(this.inverse);
      this.triangle.b.applyMatrix4(this.inverse);
      this.triangle.c.applyMatrix4(this.inverse);
      return this.swept.intersectsTriangle(this.triangle);
    }
    this.body.clampPoint(shape.center,this.closest);
    return this.closest.sub(shape.center).divide(shape.radii).lengthSq() <= 1;
  }
}
