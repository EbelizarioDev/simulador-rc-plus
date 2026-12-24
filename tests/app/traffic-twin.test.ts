/** What the others see of a twin's engines. */
import { afterEach, expect, it, vi } from 'vitest';
import { Traffic } from '../../src/app/traffic';
import { lostMask } from '../../src/app/room-aircraft';

afterEach(() => vi.unstubAllGlobals());

function peer(lost: number) {
  const el = () => ({ style: { setProperty() {} }, setAttribute() {}, append() {}, remove() {} });
  vi.stubGlobal('document', { createElementNS: el, createElement: el, getElementById: el });
  const traffic = new Traffic({ scene: { add() {} }, peerLights: 'drawn' } as never, 'twin-otter-1450') as any;
  traffic.accept({ seat: 2, name: 'x', color: 0, seen: 1000, radio: null, aircraft: 'twin-otter-1450', lost,
    pose: [0, 0, -20, 0, 0, 0, 1, .8, 15, 0, 0, 0, 1, 1, 0] }, 0);
  const right = traffic.model.group.getObjectByName('rightPropeller'), left = traffic.model.propeller;
  const before = [left.rotation.x, right.rotation.x];
  traffic.draw(16, .016);
  return [left.rotation.x - before[0], right.rotation.x - before[1]];
}

it('turns both propellers, each its own way', () => {
  const [left, right] = peer(0);
  expect(left).toBeGreaterThan(0);
  expect(right).toBeCloseTo(-left!, 9);
});

it('keeps the right one turning when the left one is lost', () => {
  expect(peer(lostMask(['leftPropeller']))[1]).toBeLessThan(0);
});
