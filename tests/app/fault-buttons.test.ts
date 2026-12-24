/** The failures only a twin has stay off the panel of every other aircraft. */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('lets the attribute hide a button of the practice panel', () => {
  const css = readFileSync('src/app/plus.css', 'utf8');
  const shown = css.indexOf('#starts button {'), hidden = css.search(/#starts button\[hidden\]\s*\{\s*display:\s*none/);
  expect(shown).toBeGreaterThan(-1);
  expect(hidden).toBeGreaterThan(shown);
});
