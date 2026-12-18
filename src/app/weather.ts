import { gustyAir, type Atmosphere } from '../core/atmosphere';
import { vec3 } from '../core/frames';

/** Meteorological heading, clockwise from north, points to the source of the wind. */
export interface Weather {
  readonly from: number;
  readonly speed: number;
  readonly gust: number;
}

export const originalWeather: Weather = { from: 270, speed: 2.5, gust: 1.5 };

export const presets = [
  ['Brisa de frente', { from: 0, speed: 1.5, gust: .1 }],
  ['Cruzado desde la izquierda', { from: 270, speed: 2, gust: .2 }],
  ['Cruzado desde la derecha', { from: 90, speed: 2, gust: .2 }],
  ['Cola suave', { from: 180, speed: 1, gust: 0 }],
  ['Ráfagas del oeste', originalWeather],
] as const;

export function weatherAir(weather: Weather, seed: number): Atmosphere {
  const radians = weather.from * Math.PI / 180;
  // Keep exactly zero components for cardinal directions, including the original preset.
  const component = (n: number) => Math.abs(n) < 1e-12 ? 0 : -weather.speed * n;
  return gustyAir({ seed, turbulence: weather.gust,
    mean: vec3(component(Math.cos(radians)), component(Math.sin(radians)), 0) });
}

export function windLabel(weather: Weather): string {
  const from = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(weather.from / 45) % 8];
  return 'Desde ' + from + ' · ' + weather.speed.toFixed(1) + ' m/s';
}
