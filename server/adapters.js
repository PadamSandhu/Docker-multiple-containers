'use strict';

const EventEmitter = require('events');

function quitRedisClient(client) {
  return new Promise(resolve => {
    if (!client || typeof client.quit !== 'function') {
      resolve();
      return;
    }
    client.quit(() => resolve());
  });
}

function createPostgresLedger(pool) {
  if (!pool || typeof pool.query !== 'function') {
    throw new TypeError('A valid pg Pool instance is required.');
  }

  return {
    async init() {
      await pool.query('CREATE TABLE IF NOT EXISTS values (number INT NOT NULL)');
    },
    async listIndices() {
      const result = await pool.query('SELECT number FROM values');
      return Array.isArray(result.rows) ? result.rows : [];
    },
    async insertIndex(index) {
      await pool.query('INSERT INTO values (number) VALUES ($1)', [index]);
    },
    async ping() {
      await pool.query('SELECT 1');
      return true;
    },
    async close() {
      if (typeof pool.end === 'function') {
        await pool.end();
      }
    }
  };
}

function createRedisStore(client, publisher, options = {}) {
  if (!client || !publisher) {
    throw new TypeError('Both Redis client and publisher instances are required.');
  }

  const hashKey = options.hashKey || 'values';
  const channel = options.channel || 'insert';
  const pendingLabel = options.pendingLabel || 'Pending';

  return {
    getCurrentValues() {
      return new Promise((resolve, reject) => {
        client.hgetall(hashKey, (err, values) => {
          if (err) {
            reject(err);
            return;
          }
          resolve(values || {});
        });
      });
    },
    setPending(index) {
      return new Promise((resolve, reject) => {
        const field = String(index);
        if (typeof client.hsetnx === 'function') {
          client.hsetnx(hashKey, field, pendingLabel, err => {
            if (err) {
              reject(err);
              return;
            }
            resolve();
          });
          return;
        }
        client.hset(hashKey, field, pendingLabel, err => {
          if (err) {
            reject(err);
            return;
          }
          resolve();
        });
      });
    },
    publishInsert(index) {
      return new Promise((resolve, reject) => {
        publisher.publish(channel, String(index), err => {
          if (err) {
            reject(err);
            return;
          }
          resolve();
        });
      });
    },
    ping() {
      return new Promise((resolve, reject) => {
        client.ping(err => {
          if (err) {
            reject(err);
            return;
          }
          resolve(true);
        });
      });
    },
    async close() {
      await Promise.all([quitRedisClient(publisher), quitRedisClient(client)]);
    }
  };
}

function createMemoryAdapters() {
  const rows = [];
  const hashes = new Map();
  const bus = new EventEmitter();
  const activeSubscriptions = new Set();
  let healthyPg = true;
  let healthyRedis = true;

  function ensureHash(key) {
    if (!hashes.has(key)) {
      hashes.set(key, new Map());
    }
    return hashes.get(key);
  }

  const redisClient = new EventEmitter();
  redisClient.hgetall = (key, cb) => {
    if (!healthyRedis) {
      cb(new Error('Redis unavailable'));
      return;
    }
    const bucket = hashes.get(key);
    if (!bucket || bucket.size === 0) {
      cb(null, null);
      return;
    }
    const snapshot = {};
    for (const [field, val] of bucket.entries()) {
      snapshot[field] = val;
    }
    cb(null, snapshot);
  };

  redisClient.hset = (key, field, val, cb) => {
    if (!healthyRedis) {
      if (cb) cb(new Error('Redis unavailable'));
      return;
    }
    ensureHash(key).set(String(field), String(val));
    if (cb) cb(null, 1);
  };

  redisClient.hsetnx = (key, field, val, cb) => {
    if (!healthyRedis) {
      if (cb) cb(new Error('Redis unavailable'));
      return;
    }
    const bucket = ensureHash(key);
    const normalizedField = String(field);
    if (bucket.has(normalizedField)) {
      if (cb) cb(null, 0);
      return;
    }
    bucket.set(normalizedField, String(val));
    if (cb) cb(null, 1);
  };

  redisClient.ping = cb => {
    if (!healthyRedis) {
      cb(new Error('Redis unavailable'));
      return;
    }
    cb(null, 'PONG');
  };

  redisClient.quit = cb => {
    if (cb) cb(null);
  };

  const publisher = new EventEmitter();
  publisher.publish = (channel, message, cb) => {
    if (!healthyRedis) {
      if (cb) cb(new Error('Redis unavailable'));
      return;
    }
    if (activeSubscriptions.has(channel)) {
      bus.emit('message', channel, String(message));
    }
    if (cb) cb(null, activeSubscriptions.has(channel) ? 1 : 0);
  };
  publisher.quit = cb => {
    if (cb) cb(null);
  };

  const subscriber = new EventEmitter();
  const forwardMessage = (channel, message) => {
    if (activeSubscriptions.has(channel)) {
      subscriber.emit('message', channel, message);
    }
  };
  bus.on('message', forwardMessage);

  subscriber.subscribe = channel => {
    activeSubscriptions.add(channel);
  };
  subscriber.unsubscribe = channel => {
    activeSubscriptions.delete(channel);
  };
  subscriber.quit = cb => {
    activeSubscriptions.clear();
    if (cb) cb(null);
  };

  const ledger = {
    async init() {},
    async listIndices() {
      if (!healthyPg) {
        throw new Error('Postgres unavailable');
      }
      return rows.slice();
    },
    async insertIndex(index) {
      if (!healthyPg) {
        throw new Error('Postgres unavailable');
      }
      rows.push({ number: index });
    },
    async ping() {
      if (!healthyPg) {
        throw new Error('Postgres unavailable');
      }
      return true;
    },
    async close() {}
  };

  const store = createRedisStore(redisClient, publisher);

  return {
    ledger,
    store,
    redisClient,
    publisher,
    subscriber,
    setHealth({ postgres = true, redis = true } = {}) {
      healthyPg = Boolean(postgres);
      healthyRedis = Boolean(redis);
    }
  };
}

module.exports = {
  createPostgresLedger,
  createRedisStore,
  createMemoryAdapters
};
