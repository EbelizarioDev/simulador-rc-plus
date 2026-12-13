import type { Vec3 } from '../core/frames';
import type { Scene } from 'three';
import { Club } from './club';
import { MesaField } from './mesa-field';
import type { Sky, Daylight } from './sky';
import type { FieldSurface } from './surface';
import type { StripSurface } from './world';

export type Field = 'club' | 'mesa';

/** Only scenery changes. The airframe, camera rig, wind and flat contact plane
 * are shared. Each field remembers the pilot's surface for this session. */
export class Fields {
  private readonly club: Club;
  private mesa?: MesaField;
  private field: Field = 'club';
  private daylight: Daylight = 'day';
  private readonly finishes: Record<Field, StripSurface> = { club: 'mownGrass', mesa: 'asphalt' };

  constructor(private scene: Scene, private sky: Sky, private surface: FieldSurface) {
    this.club = new Club(scene);
    this.club.light(sky.offset, this.daylight);
  }

  get current(): Field { return this.field; }
  get finish(): StripSurface { return this.finishes[this.field]; }

  select(field: Field): void {
    if (field === this.field) return;
    if (!this.mesa) {
      this.mesa = new MesaField(this.surface.rock);
      this.scene.add(this.mesa.group);
    }
    this.field = field;
    const arid = field === 'mesa';
    for (const name of ['ridge', 'treeTrunks', 'treeCanopies', 'club', 'clubShade', 'fenceRails', 'fencePosts', 'pitTables']) {
      this.scene.getObjectByName(name)!.visible = !arid;
    }
    this.mesa.group.visible = arid;
    this.surface.arid(arid);
    this.surface.set(this.finish);
    this.light(this.daylight);
  }

  setSurface(finish: StripSurface): void {
    this.finishes[this.field] = finish;
    this.surface.set(finish);
  }

  light(daylight: Daylight): void {
    this.daylight = daylight;
    this.sky.set(daylight, this.field === 'mesa');
    if (this.field === 'mesa') this.mesa?.light(this.sky.offset, daylight);
    else this.club.light(this.sky.offset, daylight);
  }

  wind(wind: Vec3, time: number): void {
    if (this.field === 'mesa') this.mesa?.wind(wind, time);
  }
}
