import { factoryAccent } from '../render/ranger-livery';
import { type Object3D, Color, Mesh, Quaternion, Vector3 } from 'three';
import { disposeAirframe, type AirframeModel } from '../render/airframe';
import { buildFlightModel } from '../render/ranger';
import { attitudeToThree } from '../render/frame';
import { AircraftLights } from '../render/lamps';
import { Breakup, Debris } from '../render/breakup';
import type { Viewer } from '../render/viewer';
import { createDamageState } from '../core/damage';
import { NEUTRAL_CONTROLS } from '../core/forces';
import { vec3 } from '../core/frames';
import { initialState, type FlightState } from '../core/simulation';
import type { AircraftEntry } from '../data/aircraft/registry';
import { fittingsOf, lostParts, roomAircraft } from './room-aircraft';

export const paints = [
  ['Rojo','#e61920'], ['Naranja','#ff791a'], ['Amarillo','#ffce18'], ['Verde','#69d629'],
  ['Turquesa','#00cfbf'], ['Azul','#2783ff'], ['Violeta','#aa63ff'], ['Rosa','#ff4792'],
] as const;

/**
 * The accent a model leaves the factory in, or `undefined` for one the picker does not paint.
 * This is the only place that decides who wears the picker and what «De fábrica» looks like.
 */
export function factoryColour(model: AirframeModel): string | undefined {
  return factoryAccent(model);
}

/** The palette's closest colour to the one the model leaves the factory in, or the first when it is not painted. */
export function nearestPaint(model: AirframeModel): number {
  const own = factoryColour(model);
  if (own === undefined) return 0;
  const from = new Color(own);
  const away = paints.map(([, hex]) => { const to = new Color(hex); return Math.hypot(to.r - from.r, to.g - from.g, to.b - from.b); });
  return away.indexOf(Math.min(...away));
}

/** What each paint was before the first repaint, so the factory scheme comes back exactly. */
const originals = new WeakMap<Color, Color>();

/** Paint a model in one of `paints`, or in its own scheme when no colour is given. */
export function repaint(model: AirframeModel, index: number | undefined): void {
  model.group.traverse(piece => {
    if (piece instanceof Mesh) {
      const paint = piece.material.userData?.rangerPaint;
      if (!(paint instanceof Color)) return;
      if (index === undefined) {
        const original = originals.get(paint);
        if (original) paint.copy(original);
        return;
      }
      if (!originals.has(paint)) originals.set(paint, paint.clone());
      paint.set(paints[index]![1]);
    }
  });
}

/** The colour the pilot chose for each version of the Ranger, or the decoration of a model that has them; `undefined` is the factory's. */
export class PaintChoices {
  private readonly chosen = new Map<string, number>();

  of(model: AirframeModel): number | undefined {
    return this.chosen.get(model.dimensions.profile.textureStem);
  }

  /** The decoration a model wears, for one that comes in several. Its sizes share the choice. */
  livery(model: AirframeModel): number {
    const index = this.of(model) ?? 0;
    return model.liveries?.[index] ? index : 0;
  }

  choose(model: AirframeModel, index: number | undefined): void {
    const version = model.dimensions.profile.textureStem;
    if (index === undefined) this.chosen.delete(version);
    else this.chosen.set(version, index);
  }
}

export interface PilotInfo {
  seat: number;
  name: string;
  color: number;
  seen: number;
  pose: number[] | null;
  radio: number | null;
  /** Absent from a server older than this page: the Ranger 1220, whole. */
  aircraft?: string;
  lost?: number;
  /** Absent too: the look the figure always had. */
  look?: number;
}

export class Traffic {
  private entry: AircraftEntry;
  private model: AirframeModel;
  /** The second engine of a twin, which turns against the first. */
  private rightPropeller: Object3D | undefined;
  private lights: AircraftLights;
  private readonly debris: Debris;
  /** What the pilot last told, for the pieces that fall off him. */
  private state: FlightState = initialState();
  private clock = 0;
  private lost = lostParts(0);
  private mask = 0;
  /** What came off while nobody was looking leaves nothing to see. */
  private unseen = false;
  private dot = document.createElementNS('http://www.w3.org/2000/svg','circle');
  private label = document.createElement('span');
  private from = new Vector3();
  private destination = new Vector3();
  private attitude = new Quaternion();
  private target = new Quaternion();
  private generation = -1;
  private seen = 0;
  private start = 0;
  private delay = 0;
  /** Where his legs were and where they are, on an aircraft that folds them. */
  private gear: readonly [number, number] = [1, 1];
  private livery = 0;
  private wreck: Breakup | undefined;
  private throttle = 0;
  private color = -1;
  private name = '';
  private projection = new Vector3();

  constructor(private viewer: Viewer, aircraft: string | undefined) {
    this.entry = roomAircraft(aircraft);
    this.model = buildFlightModel(this.entry.aircraft);
    this.rightPropeller = this.model.group.getObjectByName('rightPropeller');
    this.lights = new AircraftLights(this.model);
    this.debris = new Debris(viewer.scene);
    document.getElementById('traffic')!.append(this.label);
    this.label.hidden = true;
    this.dot.setAttribute('r','5');
    this.dot.style.stroke='#071826';
    this.dot.style.strokeWidth='1.5';
    document.getElementById('map-traffic')!.append(this.dot);
    viewer.scene.add(this.model.group);
  }

  /** Somebody else took the seat with another aircraft. The wreck and the debris use the old model's geometry. */
  private change(entry: AircraftEntry): void {
    this.wreck?.dispose();
    this.wreck = undefined;
    this.debris.clear();
    this.lights.dispose();
    disposeAirframe(this.model);
    this.entry = entry;
    this.model = buildFlightModel(entry.aircraft);
    this.rightPropeller = this.model.group.getObjectByName('rightPropeller');
    this.lights = new AircraftLights(this.model);
    this.viewer.scene.add(this.model.group);
    this.mask = 0;
    this.generation = -1;
    this.livery = 0;
    this.gear = [1, 1];
  }

  /** Draw what is left of the aircraft. The model's own update moves the linkages that go with a panel. */
  private damage(mask: number): void {
    if (mask === this.mask) return;
    this.mask = mask;
    this.lost = lostParts(mask);
    this.model.setDamage(mask ? { ...createDamageState(), lost: this.lost } : undefined);
    const { position, quaternion } = this.model.group;
    const at = position.clone(), attitude = quaternion.clone();
    this.model.update(this.state, 0, NEUTRAL_CONTROLS);
    position.copy(at);
    quaternion.copy(attitude);
  }

  accept(info: PilotInfo, now: number): void {
    const p = info.pose!;
    const entry = roomAircraft(info.aircraft);
    if (entry !== this.entry) this.change(entry);
    else if (this.seen === info.seen && !!p[11] === !!this.wreck) return;
    const group = this.model.group;
    const name = '#' + info.seat + ' ' + info.name;
    const fresh = this.generation !== p[12] || this.name !== name || info.color !== this.color || (!p[11] && !!this.wreck);
    if (fresh) {
      this.wreck?.dispose();
      this.wreck = undefined;
      // Whole again, or somebody new: what he had already lost is simply missing.
      this.debris.clear();
      this.name = name;
      this.color = info.color;
      this.label.style.setProperty('--paint',paints[info.color]![1]);
      this.dot.style.fill=paints[info.color]![1];
      repaint(this.model,info.color);
    }
    const { gear, livery } = fittingsOf(p);
    if (livery !== this.livery) this.model.setLivery?.(this.livery = livery);
    this.gear = [fresh ? gear : this.gear[1], gear];
    this.from.copy(group.position);
    this.attitude.copy(group.quaternion);
    this.destination.set(p[0]!, -p[2]!, p[1]!);
    this.target.copy(attitudeToThree({x:p[3]!,y:p[4]!,z:p[5]!,w:p[6]!}));
    this.throttle = p[7]!;
    this.delay = fresh ? 0 : Math.min(450,Math.max(80,info.seen-this.seen));
    this.start = now;
    this.seen = info.seen;
    this.generation = p[12]!;
    this.state = initialState({ position: vec3(p[0]!,p[1]!,p[2]!), velocity: vec3(p[8]!,p[9]!,p[10]!),
      ...(this.model.setGear ? { gear } : {}) });
    // A wreck already has every piece: a loss told late would drop it twice.
    if (!this.wreck) this.damage(info.lost ?? 0);
    if (p[11] && !this.wreck) {
      group.position.copy(this.destination);
      group.quaternion.copy(this.target);
      group.visible = true;
      this.wreck = new Breakup(this.viewer.scene,this.model,new Vector3(p[8]!,-p[10]!,p[9]!),Math.round(p[1]!*10));
    }
  }

  /** Where the aircraft is now, or what is left of it. */
  get position(): Vector3 { return this.wreck?.center ?? this.model.group.position; }

  show(on: boolean): void {
    this.dot.style.display = on ? '' : 'none';
    this.model.group.visible = on && !this.wreck;
    if (this.wreck) this.wreck.root.visible = on;
    this.debris.root.visible = on;
    if (!on) this.unseen = true;
    if (!on) this.label.hidden = true;
  }

  draw(now: number, dt: number): void {
    if (this.wreck) this.wreck.step(dt);
    else {
      const t = this.delay ? Math.min(1,(now-this.start)/this.delay) : 1;
      this.model.group.position.lerpVectors(this.from,this.destination,t);
      this.model.group.quaternion.slerpQuaternions(this.attitude,this.target,t);
      const turned = dt*65*this.throttle;
      this.model.propeller.rotation.x += turned;
      if (this.rightPropeller) this.rightPropeller.rotation.x -= turned;
      this.model.setGear?.(this.gear[0] + (this.gear[1] - this.gear[0]) * t);
    }
    this.clock += dt;
    const lit = this.viewer.peerLights;
    this.lights.show(this.wreck && lit === 'lit' ? 'dark' : lit, this.clock, this.lost);
    this.debris.draw(this.model,{ ...this.state, time: this.clock },this.lost,dt,this.unseen ? 'still' : 'live');
    this.unseen = false;
  }

  project(): void {
    const { position } = this;
    const map = document.getElementById('map-world') as unknown as SVGGElement;
    const transforms = map.transform.baseVal;
    if (transforms.numberOfItems===2) {
      const scale = transforms.getItem(0).matrix.a;
      const origin = transforms.getItem(1).matrix;
      const x = position.z+origin.e, y = origin.f-position.x;
      const factor = Math.min(scale,88/Math.max(.01,Math.hypot(x,y)));
      this.dot.setAttribute('cx',String(x*factor));
      this.dot.setAttribute('cy',String(y*factor));
    }
    const distance = this.viewer.airframe.group.position.distanceTo(position);
    const p = this.projection.copy(position);
    p.y += .18;
    p.project(this.viewer.cameras.camera);
    this.label.hidden = Math.abs(p.z)>1 || Math.abs(p.x)>1 || Math.abs(p.y)>1;
    if (this.label.hidden) return;
    this.label.style.left = (p.x+1)*50+'%';
    this.label.style.top = (1-p.y)*50+'%';
    const text = this.name+' · '+Math.round(distance)+' m'+(this.wreck ? ' · Impacto' : '');
    if (text !== this.label.textContent) this.label.textContent = text;
  }

  dispose(): void {
    this.wreck?.dispose();
    this.debris.dispose();
    this.lights.dispose();
    disposeAirframe(this.model);
    this.label.remove();
    this.dot.remove();
  }
}
