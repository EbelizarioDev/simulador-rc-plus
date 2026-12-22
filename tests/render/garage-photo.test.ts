/** The Taller tile: one photograph per look, drawn by the page's own renderer. */
import { describe, expect, it, vi } from 'vitest';

import { GaragePhoto } from '../../src/app/garage-photo';
import { fitArea, photoFrame } from '../../src/render/viewer';
import { aircraftById, defaultAircraft, PA18_ID } from '../../src/data/aircraft/registry';

function photo(width = 640, height = 300) {
  const target = { clientWidth: width, clientHeight: height, width: 0, height: 0 };
  const viewer = { airframe: {}, texturesReady: 0, classicPaint: false, photograph: vi.fn() };
  return { target, viewer, shot: new GaragePhoto(target as never, viewer as never) };
}

const RANGER = defaultAircraft().aircraft;

describe('the Taller photograph', () => {
  it('is taken once and never again while nothing changes', () => {
    const { shot, viewer, target } = photo();
    for (let frame = 0; frame < 20; frame += 1) shot.refresh(RANGER, 0);
    expect(viewer.photograph).toHaveBeenCalledTimes(1);
    expect(viewer.photograph).toHaveBeenCalledWith(target, RANGER);
    expect(target.width / target.height).toBeCloseTo(640 / 300, 2);
  });

  it('is taken again for another aircraft, colour, livery, tile size or loaded texture', () => {
    const { shot, viewer, target } = photo();
    shot.refresh(RANGER, 0);
    shot.refresh(RANGER, 5);
    expect(viewer.photograph).toHaveBeenCalledTimes(2);
    viewer.airframe = {};
    const cub = aircraftById(PA18_ID).aircraft;
    shot.refresh(cub, 5);
    expect(viewer.photograph).toHaveBeenLastCalledWith(target, cub);
    viewer.classicPaint = true;
    shot.refresh(cub, 5);
    target.clientWidth = 360;
    shot.refresh(cub, 5);
    viewer.texturesReady = 1;
    shot.refresh(cub, 5);
    expect(viewer.photograph).toHaveBeenCalledTimes(6);
  });

  it('waits while the tile is hidden, then shows the present aircraft', () => {
    const { shot, viewer, target } = photo(0, 0);
    shot.refresh(RANGER, 0);
    expect(viewer.photograph).not.toHaveBeenCalled();
    target.clientWidth = 300;
    target.clientHeight = 120;
    shot.refresh(RANGER, 0);
    expect(viewer.photograph).toHaveBeenCalledTimes(1);
  });
});

describe('framing the aircraft in a free part of the page', () => {
  it('centres the picture on the free area and fits a whole wing into it', () => {
    for (const [width, height, area] of [
      [1280, 800, { left: 0, top: 90, width: 1280, height: 440 }],
      [844, 390, { left: 0, top: 60, width: 570, height: 330 }],
      [390, 844, { left: 0, top: 130, width: 390, height: 260 }],
    ] as const) {
      const spans = 0.9;
      const [fullWidth, fullHeight, x, y] = fitArea(width, height, spans, area);
      expect(fullWidth / fullHeight).toBeCloseTo(width / height, 9);
      expect(fullWidth / 2 - x).toBeCloseTo(area.left + area.width / 2, 6);
      expect(fullHeight / 2 - y).toBeCloseTo(area.top + area.height / 2, 6);
      const pixelsPerSpan = fullHeight / spans;
      expect(pixelsPerSpan).toBeLessThan(area.width);
      expect(0.58 * pixelsPerSpan).toBeLessThan(area.height);
      expect(Math.max(pixelsPerSpan / area.width, 0.6 * pixelsPerSpan / area.height)).toBeGreaterThan(0.75);
    }
  });

  it('cuts a photograph with the proportions of its tile and the whole aircraft in it', () => {
    for (const tile of [2.1, 3.4, 1.2]) {
      const [, , x, y, width, height] = photoFrame(1280, 800, 0.9, tile);
      const span = 800 / 0.9;
      expect(width / height).toBeCloseTo(tile, 6);
      // The subject is centred on the full frame, so both wingtips and the wheels are inside.
      expect(x).toBeLessThan(640 - span / 2);
      expect(x + width).toBeGreaterThan(640 + span / 2);
      expect(y).toBeLessThan(400 - 0.29 * span);
      expect(y + height).toBeGreaterThan(400 + 0.29 * span);
    }
  });
});
