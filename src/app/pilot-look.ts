/** The look the pilot picks for his figure: the names of the choices, and the browser's memory of them. */
import { LOOK_FIELDS, isLook, packLook, unpackLook, type LookField } from '../../multiplayer/looks.mjs';
import { HAIR_COLOURS, SKIN_TONES } from '../render/rc-figure';

export interface LookOption { readonly value: number; readonly name: string; /** Drawn as a dot of this colour. */ readonly colour?: string }
export interface LookPart { readonly field: LookField; readonly title: string; readonly options: readonly LookOption[] }

const named = (...names: string[]): LookOption[] => names.map((name, value) => ({ value, name }));
const css = (colour: number) => '#' + colour.toString(16).padStart(6, '0');
const dots = (colours: readonly number[], ...names: string[]): LookOption[] =>
  names.map((name, value) => ({ value, name, colour: css(colours[value]!) }));
/** From light to dark: the first tone of the list is the default one, in the middle. */
const byLight = (options: LookOption[], order: readonly number[]) => order.map((value) => options[value]!);

export const LOOK_PARTS: readonly LookPart[] = [
  { field: 'sex', title: 'Sexo', options: named('Hombre', 'Mujer') },
  { field: 'skin', title: 'Color de piel', options: byLight(
    dots(SKIN_TONES, 'Trigueña', 'Muy clara', 'Clara', 'Morena', 'Oscura', 'Muy oscura'), [1, 2, 0, 3, 4, 5]) },
  { field: 'hair', title: 'Cabello', options: named('Corto', 'Rizado', 'Media melena', 'Largo', 'Recogido en coleta', 'Recogido en moño', 'Calvo') },
  { field: 'hairColour', title: 'Color de cabello', options: byLight(
    dots(HAIR_COLOURS, 'Castaño oscuro', 'Negro', 'Castaño claro', 'Rubio', 'Pelirrojo', 'Canoso'), [1, 0, 2, 4, 3, 5]) },
  { field: 'outfit', title: 'Atuendo', options: named('Club', 'Chaleco de trabajo', 'Chamarra de piloto', 'Deportivo', 'Verano', 'Invierno') },
];

/** What to draw for a look from outside: one this page does not know, from a newer one, is the first. */
export const lookOf = (code: unknown): number => isLook(code) ? code : 0;

const KEY = 'simulador-rc-plus:pilot-v1';

export class LookChoice {
  private code = 0;

  constructor(private readonly store?: Pick<Storage, 'getItem' | 'setItem'>) {
    try {
      this.code = lookOf(JSON.parse((store ?? globalThis.localStorage).getItem(KEY) ?? '0'));
    } catch { /* Private browsing or an invalid preference: the first look. */ }
  }

  get look(): number { return this.code; }

  choose(field: LookField, value: number): void {
    if (!Number.isInteger(value) || value < 0 || value >= LOOK_FIELDS[field].count) return;
    this.code = packLook({ ...unpackLook(this.code), [field]: value });
    try {
      (this.store ?? globalThis.localStorage).setItem(KEY, JSON.stringify(this.code));
    } catch { /* The look still holds while the page is open. */ }
  }
}
