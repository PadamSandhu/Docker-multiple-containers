'use strict';

const assert = require('assert');
const {
  MAX_INDEX,
  validateClientIndex,
  normalizeSeenIndices,
  normalizeCurrentValues,
  hasPendingValues,
  extractApiErrorMessage
} = require('../client/src/fibModel');

describe('client/fibModel state and validation logic', () => {
  it('validates user input across boundary, empty, non-integer, and out-of-range cases', () => {
    assert.deepStrictEqual(validateClientIndex('0'), { ok: true, value: 0 });
    assert.deepStrictEqual(validateClientIndex(' 40 '), { ok: true, value: 40 });
    assert.deepStrictEqual(validateClientIndex('21'), { ok: true, value: 21 });

    assert.strictEqual(validateClientIndex('').ok, false);
    assert.strictEqual(validateClientIndex('   ').ok, false);
    assert.strictEqual(validateClientIndex('3.5').ok, false);
    assert.strictEqual(validateClientIndex('10px').ok, false);
    assert.strictEqual(validateClientIndex('-1').ok, false);
    assert.strictEqual(validateClientIndex(String(MAX_INDEX + 1)).ok, false);
  });

  it('normalizes seen indices from PostgreSQL row payloads safely', () => {
    assert.deepStrictEqual(
      normalizeSeenIndices([{ number: 0 }, { number: 7 }, { number: '12' }, { bad: true }, null]),
      [0, 7, 12]
    );
    assert.deepStrictEqual(normalizeSeenIndices(null), []);
    assert.deepStrictEqual(normalizeSeenIndices({}), []);
  });

  it('sorts Redis current values numerically and flags pending worker entries', () => {
    const entries = normalizeCurrentValues({
      '10': '55',
      '2': '1',
      '15': 'Pending',
      '0': '0'
    });

    assert.deepStrictEqual(entries, [
      { index: 0, value: '0', pending: false },
      { index: 2, value: '1', pending: false },
      { index: 10, value: '55', pending: false },
      { index: 15, value: 'Pending', pending: true }
    ]);
    assert.strictEqual(hasPendingValues(entries), true);

    const completed = normalizeCurrentValues({ '4': '3', '8': '21' });
    assert.strictEqual(hasPendingValues(completed), false);
    assert.deepStrictEqual(normalizeCurrentValues(null), []);
  });

  it('extracts structured API error messages and provides offline fallback', () => {
    assert.strictEqual(
      extractApiErrorMessage({
        response: {
          data: {
            error: { message: 'Index must be between 0 and 40.' }
          }
        }
      }),
      'Index must be between 0 and 40.'
    );
    assert.strictEqual(
      extractApiErrorMessage({
        response: { data: 'Gateway timeout' }
      }),
      'Gateway timeout'
    );
    assert.strictEqual(
      extractApiErrorMessage(new Error('Network Error')),
      'Unable to reach the Fibonacci API service.'
    );
  });
});
