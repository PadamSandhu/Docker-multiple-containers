'use strict';

function validateIndex(rawIndex, maxIndex = 40) {
  if (rawIndex === undefined || rawIndex === null || typeof rawIndex === 'boolean') {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INDEX',
      message: 'Index must be an integer.'
    };
  }

  let numeric;
  if (typeof rawIndex === 'number') {
    if (!Number.isSafeInteger(rawIndex)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_INDEX',
        message: 'Index must be an integer.'
      };
    }
    numeric = rawIndex;
  } else if (typeof rawIndex === 'string') {
    const trimmed = rawIndex.trim();
    if (!/^[+-]?\d+$/.test(trimmed)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_INDEX',
        message: 'Index must be an integer.'
      };
    }
    numeric = Number(trimmed);
    if (!Number.isSafeInteger(numeric)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_INDEX',
        message: 'Index must be an integer.'
      };
    }
  } else {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INDEX',
      message: 'Index must be an integer.'
    };
  }

  const value = numeric === 0 ? 0 : numeric;
  if (value < 0 || value > maxIndex) {
    return {
      ok: false,
      status: 422,
      code: 'INDEX_OUT_OF_RANGE',
      message: `Index must be between 0 and ${maxIndex}.`
    };
  }

  return {
    ok: true,
    value
  };
}

module.exports = {
  validateIndex
};
