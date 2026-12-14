/** Local metres. X is north and Z east. The school pitch is offset from
 * the flight axis so a straight takeoff clears the two goal frames. */
export const pitch = {
  x: 18, z: 7, length: 96, width: 58, circle: 8.5,
  straight: 84, radius: 43, trackWidth: 9,
} as const;

export const schoolParking = { x: -78, z: -26 } as const;
export const camino = (east: number): number => -96 + .46 * (east-pitch.z);
