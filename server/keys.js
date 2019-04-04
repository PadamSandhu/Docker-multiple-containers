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
  port: parsePort(process.env.PORT, 5000),
  maxIndex: parseNonNegativeInt(process.env.FIB_MAX_INDEX, 40),
  redisHost: process.env.REDIS_HOST || '127.0.0.1',
  redisPort: parsePort(process.env.REDIS_PORT, 6379),
  pgUser: process.env.PGUSER || 'postgres',
  pgHost: process.env.PGHOST || '127.0.0.1',
  pgDatabase: process.env.PGDATABASE || 'fibvalues',
  pgPassword: process.env.PGPASSWORD || '',
  pgPort: parsePort(process.env.PGPORT, 5432)
};
