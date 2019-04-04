'use strict';

const assert = require('assert');
const request = require('supertest');
const { createApp } = require('../server/app');
const {
  createPostgresLedger,
  createRedisStore,
  createMemoryAdapters
} = require('../server/adapters');
const { createWorker } = require('../worker/worker');
const serverKeys = require('../server/keys');

describe('server/keys configuration defaults', () => {
  it('parses numeric port and index limits with safe local fallbacks', () => {
    assert.strictEqual(serverKeys.port, 5000);
    assert.strictEqual(serverKeys.maxIndex, 40);
    assert.strictEqual(serverKeys.redisPort, 6379);
    assert.strictEqual(serverKeys.pgPort, 5432);
  });
});

describe('server REST API and storage adapters', () => {
  it('responds on root and disables x-powered-by header', async () => {
    const { ledger, store } = createMemoryAdapters();
    const app = createApp({ ledger, store, maxIndex: 40 });

    const res = await request(app).get('/').expect(200);
    assert.strictEqual(res.headers['x-powered-by'], undefined);
    assert.deepStrictEqual(res.body, {
      service: 'fibonacci-api',
      status: 'ok'
    });
  });

  it('reports dependency readiness on /healthz and 503 when degraded', async () => {
    const adapters = createMemoryAdapters();
    const app = createApp({ ledger: adapters.ledger, store: adapters.store });

    const okRes = await request(app).get('/healthz').expect(200);
    assert.deepStrictEqual(okRes.body, {
      status: 'ok',
      postgres: 'up',
      redis: 'up'
    });

    adapters.setHealth({ postgres: false, redis: true });
    const pgDownRes = await request(app).get('/healthz').expect(503);
    assert.deepStrictEqual(pgDownRes.body, {
      status: 'degraded',
      postgres: 'down',
      redis: 'up'
    });

    adapters.setHealth({ postgres: true, redis: false });
    const redisDownRes = await request(app).get('/healthz').expect(503);
    assert.deepStrictEqual(redisDownRes.body, {
      status: 'degraded',
      postgres: 'up',
      redis: 'down'
    });
  });

  it('returns empty array and empty object on initial state', async () => {
    const { ledger, store } = createMemoryAdapters();
    const app = createApp({ ledger, store });

    const allRes = await request(app).get('/values/all').expect(200);
    assert.deepStrictEqual(allRes.body, []);

    const currentRes = await request(app).get('/values/current').expect(200);
    assert.deepStrictEqual(currentRes.body, {});
  });

  it('rejects non-integer, missing, and malformed JSON submissions with 400', async () => {
    const { ledger, store } = createMemoryAdapters();
    const app = createApp({ ledger, store, maxIndex: 40 });

    const invalidPayloads = [
      {},
      { index: null },
      { index: '' },
      { index: '   ' },
      { index: 'abc' },
      { index: '12abc' },
      { index: '3.14' },
      { index: 3.14 },
      { index: true },
      { index: [5] }
    ];

    for (const payload of invalidPayloads) {
      const res = await request(app).post('/values').send(payload).expect(400);
      assert.strictEqual(res.body.error.code, 'INVALID_INDEX');
    }

    const malformedRes = await request(app)
      .post('/values')
      .set('Content-Type', 'application/json')
      .send('{"index": 10')
      .expect(400);
    assert.strictEqual(malformedRes.body.error.code, 'INVALID_JSON');
  });

  it('rejects negative and >40 indices with 422', async () => {
    const { ledger, store } = createMemoryAdapters();
    const app = createApp({ ledger, store, maxIndex: 40 });

    for (const outOfRange of [-1, '-15', 41, '41', 999]) {
      const res = await request(app)
        .post('/values')
        .send({ index: outOfRange })
        .expect(422);
      assert.strictEqual(res.body.error.code, 'INDEX_OUT_OF_RANGE');
    }
  });

  it('completes end-to-end submission, Redis pub/sub worker calculation, and ledger persistence', async () => {
    const { ledger, store, redisClient, subscriber } = createMemoryAdapters();
    const worker = createWorker({ redisClient, subscriber, maxIndex: 40 });
    worker.start();

    const app = createApp({ ledger, store, maxIndex: 40 });

    const res0 = await request(app).post('/values').send({ index: 0 }).expect(202);
    assert.deepStrictEqual(res0.body, { working: true, index: 0 });

    const res10 = await request(app).post('/values').send({ index: ' 10 ' }).expect(202);
    assert.deepStrictEqual(res10.body, { working: true, index: 10 });

    const res40 = await request(app).post('/values').send({ index: 40 }).expect(202);
    assert.deepStrictEqual(res40.body, { working: true, index: 40 });

    const allRes = await request(app).get('/values/all').expect(200);
    assert.deepStrictEqual(allRes.body, [
      { number: 0 },
      { number: 10 },
      { number: 40 }
    ]);

    const currentRes = await request(app).get('/values/current').expect(200);
    assert.deepStrictEqual(currentRes.body, {
      '0': '0',
      '10': '55',
      '40': '102334155'
    });

    await worker.stop();
  });

  it('preserves already-computed Redis values on duplicate submission via HSETNX', async () => {
    const { ledger, store, redisClient } = createMemoryAdapters();
    redisClient.hset('values', '8', '21');

    const app = createApp({ ledger, store, maxIndex: 40 });
    await request(app).post('/values').send({ index: 8 }).expect(202);

    const currentRes = await request(app).get('/values/current').expect(200);
    assert.strictEqual(currentRes.body['8'], '21');
  });

  it('executes parameterized SQL $1 queries against pg Pool adapter', async () => {
    const executed = [];
    let ended = false;
    const mockPool = {
      async query(sql, params) {
        executed.push({ sql, params });
        if (sql.startsWith('SELECT number')) {
          return { rows: [{ number: 13 }] };
        }
        return { rows: [] };
      },
      async end() {
        ended = true;
      }
    };

    const ledger = createPostgresLedger(mockPool);
    await ledger.init();
    await ledger.insertIndex(13);
    const rows = await ledger.listIndices();
    assert.strictEqual(await ledger.ping(), true);
    await ledger.close();

    assert.deepStrictEqual(rows, [{ number: 13 }]);
    assert.strictEqual(ended, true);
    assert.strictEqual(executed[1].sql, 'INSERT INTO values (number) VALUES ($1)');
    assert.deepStrictEqual(executed[1].params, [13]);
  });

  it('normalizes null hgetall responses from empty Redis hashes to {}', async () => {
    const mockClient = {
      hgetall(key, cb) {
        cb(null, null);
      },
      ping(cb) {
        cb(null, 'PONG');
      },
      quit(cb) {
        cb(null);
      }
    };
    const mockPublisher = {
      publish(channel, msg, cb) {
        cb(null, 1);
      },
      quit(cb) {
        cb(null);
      }
    };

    const store = createRedisStore(mockClient, mockPublisher);
    const values = await store.getCurrentValues();
    assert.deepStrictEqual(values, {});
    await store.close();
  });

  it('returns structured 404 and 500 JSON errors without leaking stack traces', async () => {
    const adapters = createMemoryAdapters();
    const app = createApp({ ledger: adapters.ledger, store: adapters.store });

    const notFound = await request(app).get('/unknown-route').expect(404);
    assert.strictEqual(notFound.body.error.code, 'NOT_FOUND');

    adapters.setHealth({ postgres: false, redis: true });
    const internalErr = await request(app).get('/values/all').expect(500);
    assert.deepStrictEqual(internalErr.body, {
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Internal server error.'
      }
    });
  });
});
