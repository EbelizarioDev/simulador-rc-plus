import type { ControlInputs } from '../core/forces';

/** Faults affect only the signal sent to the aircraft. Damage from a real
 * impact in the simulation is independent and cannot be undone by cancelling. */
export type Fault = 'normal' | 'armed' | 'cut' | 'limited' | 'ailerons' | 'left' | 'right';
export const cutAt = 3;
export const throttleLimit = .35;

export const faultNames = {
  normal: 'Mandos restablecidos',
  armed: 'Corte programado',
  cut: 'Motor apagado',
  limited: 'Motor limitado al 35 %',
  ailerons: 'Alerones en neutro',
  left: 'Motor izquierdo apagado',
  right: 'Motor derecho apagado',
} as const;

/** The engine of a twin a fault has switched off. The other one keeps answering the lever. */
export const engineOut = (fault: Fault): 'left' | 'right' | undefined => fault === 'left' || fault === 'right' ? fault : undefined;

export function appliedThrottle(fault: Fault, throttle: number): number {
  return fault === 'cut' ? 0 : fault === 'limited' ? Math.min(throttle,throttleLimit) : throttle;
}

export function applyFault(fault: Fault, lever: ControlInputs): ControlInputs {
  if (fault === 'ailerons') return { ...lever, aileron: 0 };
  const throttle = appliedThrottle(fault,lever.throttle);
  return throttle === lever.throttle ? lever : { ...lever,throttle };
}

export function faultLabel(fault: Fault, seconds: number): string {
  if (fault === 'armed') return 'Corte en ' + Math.max(0,Math.ceil(cutAt-seconds-1e-8)) + ' s';
  return faultNames[fault];
}
