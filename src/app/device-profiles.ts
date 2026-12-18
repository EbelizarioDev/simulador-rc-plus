import { GamepadAdapter, type GamepadLike, type GamepadRegistration } from '../io/gamepad';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type Kind = GamepadRegistration['kind'];
type Device = Pick<GamepadLike, 'id' | 'axes' | 'connected'>;
export type SavedDevice =
  | { status: 'ready'; registration: GamepadRegistration }
  | { status: 'missing' | 'incompatible' | 'invalid' | 'unavailable' };

function key(id: string, kind: Kind): string {
  return 'simulador-rc-plus:calibration:1:' + JSON.stringify([kind, id]);
}

/** The flight adapter is the authority on axis order, direction and endpoint ranges.
 * Persisted indices must also be readable right now on the selected device. */
export function matchesPad(candidate: GamepadRegistration, device: Device, kind: Kind): boolean {
  try {
    if (!device.connected || !device.id || candidate.padId !== device.id || candidate.kind !== kind) return false;
    new GamepadAdapter([candidate]);
    return Object.values(candidate.profile.axes).every(axis =>
      axis.index < device.axes.length && Number.isFinite(device.axes[axis.index]));
  } catch {
    return false;
  }
}

/** No access during page startup, no automatic adoption. Storage can be blocked on file URLs. */
export class DeviceProfiles {
  constructor(private storage: () => Store = () => globalThis.localStorage) {}

  find(device: Device, kind: Kind): SavedDevice {
    let json: string | null;
    try {
      json = this.storage().getItem(key(device.id, kind));
    } catch {
      return { status: 'unavailable' };
    }
    if (json === null) return { status: 'missing' };
    try {
      if (json.length > 16384) return { status: 'invalid' };
      const value = JSON.parse(json);
      if (value.version !== 1 || !Number.isInteger(value.axisCount)) return { status: 'invalid' };
      if (value.axisCount !== device.axes.length || !device.connected) return { status: 'incompatible' };
      if (matchesPad(value.registration, device, kind)) {
        return { status: 'ready', registration: value.registration };
      }
    } catch {
      // A partial entry is never adopted. Only an explicit save or delete can replace it.
    }
    return { status: 'invalid' };
  }

  save(device: Device, registration: GamepadRegistration): boolean {
    if (!matchesPad(registration, device, registration.kind)) return false;
    try {
      const json = JSON.stringify({ version: 1, axisCount: device.axes.length, registration });
      if (json.length > 16384) return false;
      this.storage().setItem(key(device.id, registration.kind), json);
      return true;
    } catch {
      return false;
    }
  }

  remove(device: Device, kind: Kind): boolean {
    try {
      this.storage().removeItem(key(device.id, kind));
      return true;
    } catch {
      return false;
    }
  }
}
