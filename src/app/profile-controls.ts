import type { CalibrationScreen, CalibrationView } from './calibration';
import { DeviceProfiles, type SavedDevice } from './device-profiles';

const button = (id: string) => document.getElementById(id) as HTMLButtonElement;
const messages: Record<SavedDevice['status'], string> = {
  ready: 'Hay una calibración guardada para este dispositivo. Revísala antes de usarla.',
  incompatible: 'La cantidad de ejes cambió. Vuelve a calibrar este dispositivo.',
  invalid: 'La copia no es válida para los ejes disponibles. Vuelve a calibrar o bórrala.',
  missing: 'Puedes guardar una copia local después de aplicar la calibración.',
  unavailable: 'El navegador bloquea el almacenamiento. Puedes calibrar para esta sesión.',
};

/** Access the shelf only on a device change or a deliberate action, outside the 25 Hz refresh. */
export class ProfileControls {
  private readonly library = new DeviceProfiles();
  private readonly devices = document.getElementById('cal-devices') as HTMLSelectElement;
  private readonly save = button('cal-save');
  private readonly load = button('cal-load');
  private readonly remove = button('cal-remove');
  private readonly cancel = button('cal-keep');
  private readonly keyboard = button('cal-keyboard');
  private readonly copy = document.getElementById('cal-copy')!;
  private readonly line = document.getElementById('cal-profile-state')!;
  private deviceList = '';
  private deviceKey = '';
  private entry: SavedDevice = { status: 'missing' };
  private confirm: 'save' | 'remove' | undefined;
  private message = '';
  private awaitingApply = false;

  constructor(private screen: CalibrationScreen, private repaint: () => void) {
    this.devices.addEventListener('change', () => {
      screen.chooseDevice(this.devices.value);
      this.devices.blur();
      repaint();
    });
    this.load.addEventListener('click', () => {
      const pad = screen.connectedDevice();
      if (!pad) return;
      this.entry = this.library.find(pad, screen.view().kind);
      const loaded = this.entry.status === 'ready' && screen.reviewProfile(this.entry.registration);
      this.feedback(loaded ? 'Revisa los cuatro canales y pulsa «Usar dispositivo» para activar esta copia.'
        : 'No se pudo recuperar la calibración. Comprueba la conexión y los ejes.', loaded);
    });
    this.keyboard.addEventListener('click', () => {
      screen.useKeyboard();
      this.feedback('Teclado activo. Se conserva la copia local si la hay.');
    });
    this.save.addEventListener('click', () => {
      const registration = screen.activeProfile();
      const pad = screen.connectedDevice();
      if (!pad || !registration) return;
      const existing = this.library.find(pad, registration.kind);
      if (existing.status !== 'missing' && this.confirm !== 'save') {
        this.confirm = 'save';
        this.message = '¿Reemplazar la calibración guardada por la que está en uso?';
        repaint();
        return;
      }
      const ok = this.library.save(pad, registration);
      this.entry = this.library.find(pad, registration.kind);
      this.feedback(ok ? 'Calibración guardada en este navegador.' : 'No se pudo guardar. La calibración sigue activa en esta sesión.');
    });
    this.remove.addEventListener('click', () => {
      const pad = screen.connectedDevice();
      if (!pad) return;
      if (this.confirm !== 'remove') {
        this.confirm = 'remove';
        this.message = '¿Borrar solo la copia local de este dispositivo? El control en uso seguirá activo.';
        repaint();
        return;
      }
      const kind = screen.view().kind;
      const ok = this.library.remove(pad, kind);
      this.entry = this.library.find(pad, kind);
      this.feedback(ok ? 'Copia local eliminada. El control activo no cambió.' : 'No se pudo borrar la copia.');
    });
    this.cancel.addEventListener('click', () => this.feedback(''));
  }

  private feedback(message: string, awaitingApply = false): void {
    this.confirm = undefined;
    this.message = message;
    this.awaitingApply = awaitingApply;
    this.repaint();
  }

  close(): void {
    this.deviceKey = '';
    this.confirm = undefined;
    this.message = '';
    this.awaitingApply = false;
  }

  render(view: CalibrationView): void {
    const pad = this.screen.connectedDevice();
    const ids = this.screen.deviceIds();
    if (view.padId && !pad) ids.unshift(view.padId);
    const list = JSON.stringify(ids);
    if (this.deviceList !== list) {
      this.devices.replaceChildren(...ids.map(id => {
        const option = document.createElement('option');
        option.value = id;
        option.textContent = id;
        return option;
      }));
      this.devices.parentElement!.hidden = ids.length < 2;
      this.deviceList = list;
    }
    if (this.devices.value !== view.padId) this.devices.value = view.padId;
    const identity = JSON.stringify([view.padId, view.kind, pad?.axes.length]);
    if (identity !== this.deviceKey) {
      this.close();
      this.deviceKey = identity;
      this.entry = pad ? this.library.find(pad, view.kind) : { status: 'missing' };
    }
    const reviewing = view.step === 'review';
    const active = reviewing && view.canApply && !!this.screen.activeProfile();
    if ((this.confirm === 'save' && !active) || (view.step !== 'device' && !reviewing)
      || (active && this.awaitingApply)) {
      this.confirm = undefined;
      this.message = '';
      this.awaitingApply = false;
    }
    this.copy.hidden = !reviewing && view.step !== 'device';
    this.keyboard.hidden = view.flying === 'keyboard only' || this.confirm !== undefined;
    this.load.hidden = this.entry.status !== 'ready' || this.confirm !== undefined;
    this.save.hidden = !pad || !reviewing || this.entry.status === 'unavailable' || this.confirm === 'remove';
    this.save.disabled = !active;
    this.remove.hidden = !pad || this.entry.status === 'missing' || this.entry.status === 'unavailable'
      || this.confirm === 'save';
    this.cancel.hidden = !this.confirm;
    const saveText = this.confirm === 'save' ? 'Sí, reemplazar' : 'Guardar en este navegador';
    const removeText = this.confirm === 'remove' ? 'Sí, borrar' : 'Borrar copia';
    if (this.save.textContent !== saveText) this.save.textContent = saveText;
    if (this.remove.textContent !== removeText) this.remove.textContent = removeText;
    const hint = this.message || (pad ? messages[this.entry.status] : 'Conecta tu dispositivo para revisar su perfil.');
    if (this.line.textContent !== hint) this.line.textContent = hint;
  }
}
