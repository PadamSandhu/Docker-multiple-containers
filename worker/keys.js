'use strict';

function parsePort(raw, fallback) {
  const parsed = Number.parseInt(raw, 10);
  return Number.isInteger(parsed) && parsed > 0 && parsed <= 65535 ? parsed : fallback;
}

function parseNonNegativeInt(raw, fallback) {
  const parsed = Number.parseInt(raw, 10);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

module.exports = {
  redisHost: process.env.REDIS_HOST || '127.0.0.1',
  redisPort: parsePort(process.env.REDIS_PORT, 6379),
  maxIndex: parseNonNegativeInt(process.env.FIB_MAX_INDEX, 40)
};
