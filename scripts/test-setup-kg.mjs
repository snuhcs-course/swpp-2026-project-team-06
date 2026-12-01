// DEV-452 PM preview 11/29: the setup refuses a total below the smallest box.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kgProblem } from '../apps/producer/src/lib/setupKg.ts';

test('DEV-452: a total below the smallest option weight is refused', () => {
  const options = [{ weightKg: 5 }, { weightKg: 3 }];
  assert.equal(kgProblem(2, options), '판매할 총 물량이 가장 작은 옵션(3kg)보다 적어요.');
  assert.equal(kgProblem(3, options), null);
  assert.equal(kgProblem(100, options), null);
  assert.equal(kgProblem(null, options), '판매할 총 물량을 적어 주세요.');
  assert.equal(kgProblem(2, []), null);
});
