/**
 * The Taller tile's picture: one photograph of the selected aircraft on the studio stage.
 *
 * It is taken by the page's own renderer and copied to a small 2D canvas, so there is
 * no second WebGL context, and only when something visible changed. The caller asks
 * right before it draws the page's own view, which then replaces the photograph on the
 * big canvas inside the same frame.
 */
import type { Aircraft } from '../core/aircraft';
import type { Viewer } from '../render/viewer';

/** Backing pixels per CSS pixel: sharp on a phone without a second full-size buffer. */
const PHOTO_DENSITY = 1.5;

type Look = readonly unknown[];

export class GaragePhoto {
  private taken: Look = [];

  constructor(
    private readonly target: HTMLCanvasElement,
    private readonly viewer: Pick<Viewer, 'airframe' | 'classicPaint' | 'texturesReady' | 'photograph'>,
  ) {}

  /** Take the photograph again only if the aircraft, its look or the tile changed. */
  refresh(aircraft: Aircraft, paint: number | undefined): void {
    const { clientWidth, clientHeight } = this.target;
    if (!clientWidth || !clientHeight) return;
    const { airframe, classicPaint, texturesReady } = this.viewer;
    const look: Look = [airframe, classicPaint, texturesReady, paint, clientWidth, clientHeight];
    if (look.every((value, index) => value === this.taken[index])) return;
    this.taken = look;
    this.target.width = Math.round(clientWidth * PHOTO_DENSITY);
    this.target.height = Math.round(clientHeight * PHOTO_DENSITY);
    this.viewer.photograph(this.target, aircraft);
  }
}
