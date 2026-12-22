import { Color, Mesh, Quaternion, Vector3 } from 'three';
import { disposeAirframe, type AirframeModel } from '../render/airframe';
import { buildFlightModel } from '../render/ranger';
import { attitudeToThree } from '../render/frame';
import { Breakup } from '../render/breakup';
import type { Viewer } from '../render/viewer';
import { defaultAircraft } from '../data/aircraft/registry';

export const paints = [
  ['Rojo','#e61920'], ['Naranja','#ff791a'], ['Amarillo','#ffce18'], ['Verde','#69d629'],
  ['Turquesa','#00cfbf'], ['Azul','#2783ff'], ['Violeta','#aa63ff'], ['Rosa','#ff4792'],
] as const;

/**
 * The accent a model leaves the factory in, or `undefined` for one the picker does not paint.
 * This is the only place that decides who wears the picker and what «De fábrica» looks like.
 */
export function factoryColour(model: AirframeModel): string | undefined {
  return model.dimensions.profile.textureStem.startsWith('ranger') ? '#e6181f' : undefined;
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

/** The colour the pilot chose for each version of the Ranger; `undefined` is the factory scheme. */
export class PaintChoices {
  private readonly chosen = new Map<string, number>();

  of(model: AirframeModel): number | undefined {
    return this.chosen.get(model.dimensions.profile.textureStem);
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
}

export class Traffic {
  private model = buildFlightModel(defaultAircraft().aircraft);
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
  private wreck: Breakup | undefined;
  private throttle = 0;
  private color = -1;
  private name = '';
  private projection = new Vector3();

  constructor(private viewer: Viewer) {
    document.getElementById('traffic')!.append(this.label);
    this.label.hidden = true;
    this.dot.setAttribute('r','5');
    this.dot.style.stroke='#071826';
    this.dot.style.strokeWidth='1.5';
    document.getElementById('map-traffic')!.append(this.dot);
    viewer.scene.add(this.model.group);
  }

  accept(info: PilotInfo, now: number): void {
    const p = info.pose!;
    if (this.seen === info.seen && !!p[11] === !!this.wreck) return;
    const group = this.model.group;
    const name = '#' + info.seat + ' ' + info.name;
    const fresh = this.generation !== p[12] || this.name !== name || info.color !== this.color || (!p[11] && !!this.wreck);
    if (fresh) {
      this.wreck?.dispose();
      this.wreck = undefined;
      this.name = name;
      this.color = info.color;
      this.label.style.setProperty('--paint',paints[info.color]![1]);
      this.dot.style.fill=paints[info.color]![1];
      repaint(this.model,info.color);
    }
    this.from.copy(group.position);
    this.attitude.copy(group.quaternion);
    this.destination.set(p[0]!, -p[2]!, p[1]!);
    this.target.copy(attitudeToThree({x:p[3]!,y:p[4]!,z:p[5]!,w:p[6]!}));
    this.throttle = p[7]!;
    this.delay = fresh ? 0 : Math.min(450,Math.max(80,info.seen-this.seen));
    this.start = now;
    this.seen = info.seen;
    this.generation = p[12]!;
    if (p[11] && !this.wreck) {
      group.position.copy(this.destination);
      group.quaternion.copy(this.target);
      group.visible = true;
      this.wreck = new Breakup(this.viewer.scene,this.model,new Vector3(p[8]!,-p[10]!,p[9]!),Math.round(p[1]!*10));
    }
  }

  show(on: boolean): void {
    this.dot.style.display = on ? '' : 'none';
    this.model.group.visible = on && !this.wreck;
    if (this.wreck) this.wreck.root.visible = on;
    if (!on) this.label.hidden = true;
  }

  draw(now: number, dt: number): void {
    if (this.wreck) {
      this.wreck.step(dt);
      return;
    }
    const t = this.delay ? Math.min(1,(now-this.start)/this.delay) : 1;
    this.model.group.position.lerpVectors(this.from,this.destination,t);
    this.model.group.quaternion.slerpQuaternions(this.attitude,this.target,t);
    this.model.propeller.rotation.x += dt*65*this.throttle;
  }

  project(): void {
    const position = this.wreck?.center ?? this.model.group.position;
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
    disposeAirframe(this.model);
    this.wreck?.dispose();
    this.label.remove();
    this.dot.remove();
  }
}
