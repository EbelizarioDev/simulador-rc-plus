import type { Field, Fields } from '../render/fields';
import type { Daylight } from '../render/sky';

export const names: Record<Field, string> = {
  club: 'Club del Valle', guamuchil: 'Guamúchil · COBAES', mesa: 'Mesa Colorada',
};
const next: Record<Field, Field> = { club: 'guamuchil', guamuchil: 'mesa', mesa: 'club' };
const element = (id: string) => document.getElementById(id)!;
const select = (id: string) => element(id) as HTMLSelectElement;

/** The opening photograph and the practice menu set the same scene. A graded
 * attempt borrows the club strip, then returns to the pilot's field. */
export class FieldPanel {
  private readonly site = select('field-site');
  private readonly surface = select('surface');
  private readonly light = select('daylight');
  private saved: Field | undefined;

  constructor(private fields: Fields, setLight: (mode: Daylight) => void, private redraw: () => void,
    private readonly starts: { sync(field: Field): void }) {
    this.site.addEventListener('change', () => {
      const site = this.site.value;
      if (!this.saved && (site === 'club' || site === 'mesa' || site === 'guamuchil')) fields.select(site);
      this.site.blur();
      this.update();
    });
    element('preview-field').addEventListener('click', () => {
      if (!this.saved) fields.select(next[fields.current]);
      this.update();
    });
    this.surface.addEventListener('change', () => {
      if (!this.saved) fields.setSurface(this.surface.value === 'asphalt' ? 'asphalt' : 'mownGrass');
      this.surface.blur();
      this.update();
    });
    // The start board and the practice menu choose the same light, so each shows what the other set.
    let light = this.light.value;
    const lights = [this.light, select('home-light')];
    for (const control of lights) control.addEventListener('change', () => {
      const mode = control.value;
      if (!this.saved && (mode === 'day' || mode === 'evening' || mode === 'cloudy' || mode === 'night')) setLight(light = mode);
      for (const each of lights) each.value = light;
      control.blur();
      this.redraw();
    });
    this.sync();
  }

  /** The pilot's own field, also while a lesson borrows the club's strip. */
  get own(): Field { return this.saved ?? this.fields.current; }

  join(field: Field): void {
    this.fields.select(field);
    this.site.disabled = true;
    this.update();
  }

  /** Leave a multiplayer room: the field control is the pilot's again. */
  leave(): void {
    this.site.disabled = false;
    this.update();
  }

  lesson(active: boolean): void {
    if (active === (this.saved !== undefined)) return;
    this.fields.spots.lesson = active;
    if (active) {
      this.saved = this.fields.current;
      this.fields.select('club');
    } else if (this.saved) {
      this.fields.select(this.saved);
      this.saved = undefined;
    }
    this.update();
  }

  private sync(): void {
    const site = this.fields.current;
    this.site.value = site;
    this.starts.sync(site);
    this.surface.value = this.fields.finish;
    element('preview-site').textContent = names[site];
    const homeSite = document.getElementById('home-site');
    if (homeSite !== null) homeSite.textContent = names[site];
    element('surface-picker').hidden = element('surface-note').hidden = site === 'guamuchil';
    element('school-note').hidden = site !== 'guamuchil';
    element('runway').textContent = site === 'guamuchil' ? 'Cancha · R' : 'Pista · R';
  }

  private update(): void {
    this.sync();
    this.redraw();
  }
}
