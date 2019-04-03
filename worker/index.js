'use strict';

const redis = require('redis');
const keys = require('./keys');
const { createWorker } = require('./worker');

const redisClient = redis.createClient({
  host: keys.redisHost,
  port: keys.redisPort,
  retry_strategy: options => Math.min((options.attempt || 1) * 200, 3000)
});

const subscriber = redisClient.duplicate();

const worker = createWorker({
  redisClient,
  subscriber,
  maxIndex: keys.maxIndex,
  onError: err => {
    process.stderr.write(`[worker] ${err.message}\n`);
  }
});

worker.start();

function shutdown() {
  worker
    .stop()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
