import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const INDEX = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');

describe('Misiones tab', () => {
  it('offers the Contrarreloj mission from its own Práctica tab', () => {
    expect(INDEX).toContain('<button data-practice="missions" aria-pressed="false">Misiones</button>');
    expect(INDEX).toMatch(
      /<section data-practice-pane="missions" hidden>[\s\S]*<small>Arcade<\/small>[\s\S]*id="mission-sprint"[^>]*data-free[\s\S]*Contrarreloj[\s\S]*10 aros · Cuenta atrás, parciales y \+3 s por aro fallado/,
    );
  });
});
