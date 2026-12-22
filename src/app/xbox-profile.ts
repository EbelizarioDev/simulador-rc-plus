import type { ConsoleGamepadRegistration, GamepadLike, GamepadRegistration } from '../io/gamepad';
import type { StickEndpoints } from '../io/reports';
import type { DeviceProfiles } from './device-profiles';

/** A browser pad as the page sees it: `mapping` tells whether the browser
 * already reordered its axes into the W3C "standard" layout. */
export type BrowserPad = GamepadLike & { readonly mapping?: string };

/** Share of each stick's travel ignored around the centre. Xbox sticks rest a few
 * hundredths off zero, and the console throttle integrates any offset, so without
 * this the motor would creep on its own. */
export const XBOX_DEADZONE = 0.12;

export const XBOX_PROFILE_NAME = 'Mando estándar · Mode 2';

const stick = (index: number, invert = false): StickEndpoints =>
  ({ index, invert, low: -1, center: 0, high: 1 });

/** Mode 2 on the standard layout, the same sense as the touch sticks: left stick
 * up raises the motor and sideways yaws, right stick sideways rolls and back
 * pulls the nose up. Endpoints stay editable from the calibration panel. */
export function xboxRegistration(padId: string): ConsoleGamepadRegistration {
  return {
    kind: 'console',
    padId,
    profile: {
      name: XBOX_PROFILE_NAME,
      axes: { rudder: stick(0), throttleStick: stick(1, true), aileron: stick(2), elevator: stick(3) },
    },
  };
}

/** Picks a device for a pad plugged in before any calibration was applied. A copy
 * the pilot saved for that pad wins; otherwise a standard pad gets the Xbox
 * profile. Storage is consulted only when the connected pads change. */
export class AutoProfile {
  private seen = '';
  private declined = false;

  constructor(private readonly profiles: DeviceProfiles) {}

  /** The pilot chose the keyboard: do not take the pad back for this session. */
  decline(): void { this.declined = true; }

  choose(pads: readonly (BrowserPad | null)[], current: GamepadRegistration | undefined):
    GamepadRegistration | undefined {
    const connected = pads.filter((pad): pad is BrowserPad => !!pad && pad.connected);
    const key = JSON.stringify(connected.map(pad => [pad.index, pad.id, pad.axes.length, pad.mapping]));
    if (key === this.seen) return undefined;
    this.seen = key;
    if (current || this.declined) return undefined;
    for (const pad of connected) {
      for (const kind of ['console', 'radio'] as const) {
        const saved = this.profiles.find(pad, kind);
        if (saved.status === 'ready') return saved.registration;
      }
      if (pad.mapping === 'standard' && pad.axes.length >= 4) return xboxRegistration(pad.id);
    }
    return undefined;
  }
}

/** Applies the dead zone to the pad flying the built-in profile, rescaling the
 * remaining travel so full deflection still reaches ±1. */
export function withDeadzone(
  pads: readonly (GamepadLike | null)[], padId: string | undefined,
): readonly (GamepadLike | null)[] {
  if (padId === undefined) return pads;
  // A browser Gamepad keeps its fields as prototype getters, so spreading it
  // would lose them: copy the four fields the adapter reads.
  return pads.map(pad => pad && pad.id === padId ? {
    index: pad.index,
    id: pad.id,
    connected: pad.connected,
    axes: pad.axes.map(value => Math.abs(value) <= XBOX_DEADZONE ? 0
      : Math.sign(value) * (Math.abs(value) - XBOX_DEADZONE) / (1 - XBOX_DEADZONE)),
  } : pad);
}
