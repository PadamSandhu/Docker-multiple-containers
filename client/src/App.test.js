import {
  validateClientIndex,
  normalizeSeenIndices,
  normalizeCurrentValues,
  hasPendingValues
} from './fibModel';

it('validates Fibonacci index boundaries and normalizes API state', () => {
  expect(validateClientIndex('10').ok).toBe(true);
  expect(validateClientIndex('41').ok).toBe(false);
  expect(normalizeSeenIndices([{ number: 3 }, { number: 8 }])).toEqual([3, 8]);
  const entries = normalizeCurrentValues({ '5': '5', '9': 'Pending' });
  expect(hasPendingValues(entries)).toBe(true);
});
