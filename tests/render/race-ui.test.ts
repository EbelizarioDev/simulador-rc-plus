import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const INDEX = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const MAIN = readFileSync(new URL('../../src/app/main.ts', import.meta.url), 'utf8');
const MULTIPLAYER = readFileSync(new URL('../../src/app/multiplayer.ts', import.meta.url), 'utf8');

describe('multijugador race UI', () => {
  it('offers the Carrera button only inside the connected squad panel', () => {
    const panel = INDEX.slice(INDEX.indexOf('<section id="squad-panel"'), INDEX.indexOf('</section>', INDEX.indexOf('<section id="squad-panel"')));
    expect(panel).toMatch(/<button id="race-start"[^>]*hidden[^>]*>Carrera<\/button>/);
    expect(MULTIPLAYER).toMatch(/race-start/);
  });

  it('carries the race HUD card with lap, time, position and results table', () => {
    expect(INDEX).toMatch(
      /<section id="race-card" class="exercise" hidden aria-label="Carrera multijugador">[\s\S]*id="race-title"[\s\S]*id="race-live"[\s\S]*id="race-detail"[\s\S]*id="race-extra"[\s\S]*<table id="race-results"/,
    );
  });

  it('wires the synchronized start, physics observation and rewind block in main', () => {
    expect(MAIN).toMatch(/observeRace/);
    expect(MAIN).toMatch(/RACE_START_NORTH_M/);
    expect(MAIN).toMatch(/multiplayer\.rewindBlocked/);
    expect(MAIN).toMatch(/race-start|raceHooks|raceCountdown/);
    expect(MULTIPLAYER).toMatch(/race-start/);
    expect(MULTIPLAYER).toMatch(/race-report/);
  });
});
