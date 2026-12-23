import type { Vec3 } from '../core/frames';
import type { InstancedMesh, MeshBasicMaterial, Scene } from 'three';
import { PilotSpots } from './pilot-position';
import { FieldObstacles } from './obstacles';
import { Club } from './club';
import { MesaField } from './mesa-field';
import { Guamuchil } from './guamuchil';
import { schoolParking } from './guamuchil-layout';
import { RunwayLights } from './runway-lights';
import type { Sky, Daylight } from './sky';
import type { FieldSurface } from './surface';
import type { StripSurface } from './world';

export type Field = 'club' | 'mesa' | 'guamuchil';
const clubProps = ['ridge','treeTrunks','treeCanopies','club','clubShade','fenceRails','fencePosts','pitTables'];
const origin = { x:0, z:0 };

/** All three sites share one contact plane. Only the two airfields have a
 * surfaced runway. The sports field covers the same plane in dry turf. */
export class Fields {
  private index: FieldObstacles | undefined;
  get obstacles(): FieldObstacles {
    return this.index ??= new FieldObstacles(this.scene);
  }
  /** Rebuild the index after adding, moving or removing a collidable mesh. */
  invalidateObstacles(): void {
    this.index = undefined;
  }
  readonly spots = new PilotSpots();
  get pilotSpot() { return this.spots.at(this.field); }
  private readonly club: Club;
  private readonly edge: RunwayLights;
  private mesa?: MesaField;
  private school?: Guamuchil;
  private field: Field = 'club';
  private daylight: Daylight = 'day';
  private readonly finishes: Record<Field, StripSurface> = { club:'mownGrass', mesa:'asphalt', guamuchil:'mownGrass' };

  constructor(private scene: Scene, private sky: Sky, private surface: FieldSurface) {
    this.club = new Club(scene);
    this.edge = new RunwayLights(scene);
    this.club.light(sky.offset, this.daylight);
  }

  get night(): boolean { return this.daylight === 'night'; }
  get current(): Field { return this.field; }
  get finish(): StripSurface { return this.finishes[this.field]; }
  get parkingOffset() { return this.field === 'guamuchil' ? schoolParking : origin; }

  select(field: Field): void {
    if (field === this.field) return;
    if (field === 'mesa' && !this.mesa) {
      this.mesa = new MesaField(this.surface.rock);
      this.scene.add(this.mesa.group);
    }
    if (field === 'guamuchil' && !this.school) {
      const trees = this.scene.getObjectByName('treeCanopies') as InstancedMesh;
      this.school = new Guamuchil(trees.material as MeshBasicMaterial);
      this.scene.add(this.school.group);
    }
    this.field = field;
    this.invalidateObstacles();
    const sport = field === 'guamuchil';
    for (const name of clubProps) this.scene.getObjectByName(name)!.visible = field === 'club';
    if (this.mesa) this.mesa.group.visible = field === 'mesa';
    if (this.school) this.school.group.visible = sport;
    this.scene.getObjectByName('stripMarkings')!.visible = !sport;
    this.scene.getObjectByName('pilotStations')!.visible = !sport;
    const {x,z} = this.parkingOffset;
    this.scene.getObjectByName('clubParking')!.position.set(x,0,z);
    for (const name of ['windSockPole','windSockPivot']) {
      this.scene.getObjectByName(name)!.position.z = sport ? -30 : -22;
    }
    this.surface.terrain(sport ? 'pitch' : field === 'mesa' ? 'desert' : 'valley',this.finish);
    this.light(this.daylight);
  }

  setSurface(finish: StripSurface): void {
    if (this.field === 'guamuchil') return;
    this.finishes[this.field] = finish;
    this.surface.set(finish);
  }

  light(daylight: Daylight): void {
    this.daylight = daylight;
    this.sky.set(daylight, this.field === 'mesa');
    this.edge.show(this.field, this.night);
    if (this.field === 'mesa') this.mesa?.light(this.sky.offset, daylight);
    else if (this.field === 'guamuchil') this.school?.light(this.sky.offset,daylight);
    else this.club.light(this.sky.offset, daylight);
  }

  wind(wind: Vec3, time: number): void {
    if (this.field === 'mesa') this.mesa?.wind(wind, time);
  }
}
