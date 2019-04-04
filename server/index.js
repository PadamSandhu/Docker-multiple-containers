'use strict';

const { Pool } = require('pg');
const redis = require('redis');
const keys = require('./keys');
const { createPostgresLedger, createRedisStore } = require('./adapters');
const { createApp } = require('./app');

const pgPool = new Pool({
  user: keys.pgUser,
  host: keys.pgHost,
  database: keys.pgDatabase,
  password: keys.pgPassword,
  port: keys.pgPort
});

pgPool.on('error', err => {
  process.stderr.write(`[server:pg] ${err.message}\n`);
});

const redisClient = redis.createClient({
  host: keys.redisHost,
  port: keys.redisPort,
  retry_strategy: options => Math.min((options.attempt || 1) * 200, 3000)
});

const redisPublisher = redisClient.duplicate();

redisClient.on('error', err => {
  process.stderr.write(`[server:redis] ${err.message}\n`);
});
redisPublisher.on('error', err => {
  process.stderr.write(`[server:redis-pub] ${err.message}\n`);
});

const ledger = createPostgresLedger(pgPool);
const store = createRedisStore(redisClient, redisPublisher);
const app = createApp({ ledger, store, maxIndex: keys.maxIndex });

async function initSchemaWithRetry(attempts = 10, delayMs = 1000) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await ledger.init();
      return;
    } catch (err) {
      if (attempt === attempts) {
        process.stderr.write(`[server:init] ${err.message}\n`);
        return;
      }
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }
}

initSchemaWithRetry();

const server = app.listen(keys.port);

let shuttingDown = false;
function shutdown() {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;

  const forceTimer = setTimeout(() => {
    process.exit(1);
  }, 10000);
  if (typeof forceTimer.unref === 'function') {
    forceTimer.unref();
  }

  server.close(() => {
    Promise.all([ledger.close(), store.close()])
      .then(() => process.exit(0))
      .catch(() => process.exit(1));
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
