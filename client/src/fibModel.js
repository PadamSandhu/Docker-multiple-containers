'use strict';

const MAX_INDEX = 40;

function validateClientIndex(rawInput, maxIndex = MAX_INDEX) {
  const trimmed = typeof rawInput === 'string' ? rawInput.trim() : String(rawInput === undefined || rawInput === null ? '' : rawInput).trim();

  if (!trimmed) {
    return {
      ok: false,
      error: `Enter an integer between 0 and ${maxIndex}.`
    };
  }

  if (!/^[+-]?\d+$/.test(trimmed)) {
    return {
      ok: false,
      error: 'Index must be a whole number (for example, 0, 8, or 21).'
    };
  }

  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed)) {
    return {
      ok: false,
      error: 'Index must be a safe whole number.'
    };
  }

  const value = parsed === 0 ? 0 : parsed;
  if (value < 0 || value > maxIndex) {
    return {
      ok: false,
      error: `Index must be between 0 and ${maxIndex}.`
    };
  }

  return {
    ok: true,
    value
  };
}

function normalizeSeenIndices(rows) {
  if (!Array.isArray(rows)) {
    return [];
  }

  const indices = [];
  for (let i = 0; i < rows.length; i += 1) {
    const item = rows[i];
    if (item && Number.isInteger(item.number)) {
      indices.push(item.number);
    } else if (item && typeof item.number === 'string' && /^\d+$/.test(item.number)) {
      indices.push(Number(item.number));
    }
  }
  return indices;
}

function normalizeCurrentValues(valuesMap) {
  if (!valuesMap || typeof valuesMap !== 'object' || Array.isArray(valuesMap)) {
    return [];
  }

  const keys = Object.keys(valuesMap);
  const entries = [];

  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    if (!/^\d+$/.test(key)) {
      continue;
    }
    const rawValue = String(valuesMap[key]);
    const computed = /^\d+$/.test(rawValue);
    entries.push({
      index: Number(key),
      value: rawValue,
      pending: !computed
    });
  }

  entries.sort((a, b) => a.index - b.index);
  return entries;
}

function hasPendingValues(entries) {
  if (!Array.isArray(entries)) {
    return false;
  }
  for (let i = 0; i < entries.length; i += 1) {
    if (entries[i] && entries[i].pending) {
      return true;
    }
  }
  return false;
}

function extractApiErrorMessage(err) {
  if (err && err.response && err.response.data) {
    const data = err.response.data;
    if (data.error && typeof data.error.message === 'string' && data.error.message.trim()) {
      return data.error.message.trim();
    }
    if (typeof data === 'string' && data.trim()) {
      return data.trim();
    }
  }
  return 'Unable to reach the Fibonacci API service.';
}

module.exports = {
  MAX_INDEX,
  validateClientIndex,
  normalizeSeenIndices,
  normalizeCurrentValues,
  hasPendingValues,
  extractApiErrorMessage
};
