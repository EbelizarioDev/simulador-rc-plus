import { presets, windLabel, type Weather } from './weather';
import type { AppFlight } from './flight';
import type { CameraMode } from '../render/cameras';

const element = (id: string) => document.getElementById(id)!;
const field = (id: string) => element(id) as HTMLInputElement;

/** Free-practice settings. Changing weather never resets the flight or edits lesson requirements. */
export class PracticePanel {
  private readonly preset = element('weather-preset') as HTMLSelectElement;
  private readonly view = element('view-mode') as HTMLSelectElement;
  private readonly tabs = document.querySelectorAll<HTMLButtonElement>('[data-practice]');
  private readonly panels = document.querySelectorAll<HTMLElement>('[data-practice-pane]');
  private readonly locked = document.querySelectorAll<HTMLButtonElement | HTMLSelectElement | HTMLInputElement>(
    '#starts [data-free], #weather-controls input, #weather-controls select, #examples button',
  );
  private shown?: Weather;
  private inLesson: boolean | undefined;

  constructor(private flight: AppFlight, setWind: (enabled: boolean) => void,
    setCamera: (mode: CameraMode) => void, private lesson: () => boolean) {
    this.tabs.forEach(tab => tab.addEventListener('click', () => {
      this.tabs.forEach(item => item.setAttribute('aria-pressed', String(item === tab)));
      this.panels.forEach(panel => { panel.hidden = panel.dataset.practicePane !== tab.dataset.practice; });
      element('starts').scrollTop = 0;
      tab.blur();
    }));
    presets.forEach(([name], i) => {
      const option = document.createElement('option');
      option.textContent = name;
      option.value = String(i);
      this.preset.append(option);
    });
    const change = (weather: Weather) => {
      if (this.lesson()) return;
      flight.setWeather(weather);
      setWind(weather.speed > 0 || weather.gust > 0);
      this.weather();
    };
    this.preset.addEventListener('change', () => {
      if (this.preset.value !== '') {
        const profile = presets[Number(this.preset.value)]?.[1];
        if (profile) change(profile);
      }
      this.preset.blur();
    });
    for (const key of ['from', 'speed', 'gust']) {
      const slider = field('wind-' + key + '-set');
      slider.addEventListener('input', () => {
        const next = { ...flight.weather, [key]: Number(slider.value) };
        change(next);
      });
      slider.addEventListener('pointerup', () => slider.blur());
    }
    this.view.addEventListener('change', () => {
      if (!this.lesson()) setCamera(this.view.value as CameraMode);
      this.view.blur();
    });
    this.weather();
  }

  /** Open a named tab through its own button, as the pilot would. */
  openPane(pane: string): void {
    const tab = Array.from(this.tabs).find(candidate => candidate.dataset.practice === pane);
    tab?.click();
  }

  private weather(): void {
    const profile = this.flight.weather;
    if (profile === this.shown) return;
    this.shown = profile;
    const index = presets.findIndex(([, wind]) => wind.from === profile.from
      && wind.speed === profile.speed && wind.gust === profile.gust);
    this.preset.value = index < 0 ? '' : String(index);
    for (const key of ['from', 'speed', 'gust'] as const) {
      field('wind-' + key + '-set').value = String(profile[key]);
    }
    element('wind-from-label').textContent = profile.from + '°';
    element('wind-speed-label').textContent = profile.speed.toFixed(1) + ' m/s';
    element('wind-gust-label').textContent = profile.gust.toFixed(1) + ' m/s';
    element('wind-direction').style.transform = 'rotate(' + (profile.from + 180) + 'deg)';
    element('wind-profile').textContent = windLabel(profile);
  }

  update(mode: CameraMode): void {
    const locked = this.lesson();
    if (this.inLesson !== locked) {
      this.inLesson = locked;
      this.locked.forEach(control => { control.disabled = locked || (control.id === 'field-site' && this.flight.inRoom); });
      element('practice-locked').hidden = !locked;
    }
    this.weather();
    if (this.view.value !== mode) this.view.value = mode;
  }
}
