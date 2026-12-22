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

describe('Concurso de toma mission', () => {
  it('offers the precision landing contest beside Contrarreloj with its classification card', () => {
    expect(INDEX).toMatch(
      /<button class="mission" id="mission-landing" data-free><strong>Concurso de toma<\/strong><span>5 intentos · Diana, clasificación y penalización por rebote o ida al aire<\/span><\/button>/,
    );
    expect(INDEX).toMatch(/id="contest-card"[\s\S]*id="contest-table"[\s\S]*id="contest-again">Repetir<\/button>/);
  });
});

describe('Limbo mission', () => {
  it('offers the Limbo mission beside the other arcade missions with its card', () => {
    expect(INDEX).toMatch(
      /<button class="mission" id="mission-limbo" data-free><strong>Limbo<\/strong><span>Barra cada vez más baja · Si la tocas, se rompe el avión<\/span><\/button>/,
    );
    expect(INDEX).toMatch(/id="limbo-card"[\s\S]*id="limbo-title"[\s\S]*id="limbo-again">Repetir<\/button>/);
  });
});

describe('Revienta globos mission', () => {
  it('offers the balloons mission beside the other arcade missions with its card', () => {
    expect(INDEX).toMatch(
      /<button class="mission" id="mission-balloons" data-free><strong>Revienta globos<\/strong><span>12 globos · Contador y tiempo<\/span><\/button>/,
    );
    expect(INDEX).toMatch(/id="balloon-card"[\s\S]*id="balloon-title"[\s\S]*id="balloon-live"[\s\S]*id="balloon-again">Repetir<\/button>/);
  });
});

describe('Bombardeo de saquito mission', () => {
  it('offers the bag drop mission beside the other arcade missions with its card', () => {
    expect(INDEX).toMatch(
      /<button class="mission" id="mission-bag" data-free><strong>Bombardeo de saquito<\/strong><span>5 saquitos · Suéltalos sobre la diana<\/span><\/button>/,
    );
    expect(INDEX).toMatch(/id="bag-card"[\s\S]*id="bag-title"[\s\S]*id="bag-live"[\s\S]*id="bag-again">Repetir<\/button>/);
  });
});

describe('guided landing remains available', () => {
  it('keeps the guided landing button in the fly tab unchanged', () => {
    expect(INDEX).toContain('<button class="mission" id="guided-final"><strong>Aterrizaje guiado</strong><span>4 puertas · Diana y trazo anterior</span></button>');
    expect(INDEX).toMatch(/id="landing-card"[\s\S]*id="landing-again" hidden>Repetir<\/button>/);
  });
});
