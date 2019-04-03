'use strict';

const MAX_SAFE_FIB_INDEX = 78;
const MAX_EVAL_INDEX = 10000;
const MAX_MEMO_INDEX = 128;

const memo = new Map([
  [0, 0n],
  [1, 1n]
]);

function fibBigInt(index) {
  if (!Number.isInteger(index) || index < 0 || index > MAX_EVAL_INDEX) {
    throw new RangeError(`Fibonacci index must be an integer between 0 and ${MAX_EVAL_INDEX}.`);
  }

  if (memo.has(index)) {
    return memo.get(index);
  }

  let prev = 0n;
  let curr = 1n;

  for (let i = 2; i <= index; i += 1) {
    const next = prev + curr;
    prev = curr;
    curr = next;
    if (i <= MAX_MEMO_INDEX && !memo.has(i)) {
      memo.set(i, curr);
    }
  }

  return curr;
}

function formatFibonacci(index) {
  return fibBigInt(index).toString();
}

function fib(index) {
  if (!Number.isInteger(index) || index < 0 || index > MAX_SAFE_FIB_INDEX) {
    throw new RangeError(`Safe integer Fibonacci index must be between 0 and ${MAX_SAFE_FIB_INDEX}.`);
  }
  return Number(fibBigInt(index));
}

function parseWorkerIndex(rawMessage, maxIndex = 40) {
  if (typeof rawMessage !== 'string' && typeof rawMessage !== 'number') {
    return { ok: false, reason: 'Message payload must be a string or integer.' };
  }

  const normalized = String(rawMessage).trim();
  if (!/^[+-]?\d+$/.test(normalized)) {
    return { ok: false, reason: 'Message payload must represent an integer.' };
  }

  const parsed = Number(normalized);
  if (!Number.isSafeInteger(parsed)) {
    return { ok: false, reason: 'Message payload exceeds safe integer range.' };
  }

  const value = parsed === 0 ? 0 : parsed;
  if (value < 0 || value > maxIndex) {
    return { ok: false, reason: `Index ${value} is outside allowed bounds 0..${maxIndex}.` };
  }

  return { ok: true, value };
}

module.exports = {
  MAX_SAFE_FIB_INDEX,
  MAX_EVAL_INDEX,
  fib,
  fibBigInt,
  formatFibonacci,
  parseWorkerIndex
};
