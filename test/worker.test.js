'use strict';

const assert = require('assert');
const EventEmitter = require('events');
const {
  MAX_SAFE_FIB_INDEX,
  fib,
  fibBigInt,
  formatFibonacci,
  parseWorkerIndex
} = require('../worker/fib');
const { createWorker } = require('../worker/worker');
const workerKeys = require('../worker/keys');

describe('worker/keys configuration defaults', () => {
  it('exposes safe numeric defaults for Redis port and max Fibonacci index', () => {
    assert.strictEqual(typeof workerKeys.redisHost, 'string');
    assert.strictEqual(Number.isInteger(workerKeys.redisPort), true);
    assert.strictEqual(workerKeys.maxIndex, 40);
  });
});

describe('worker/fib evaluator', () => {
  it('computes base and mid-range Fibonacci numbers accurately', () => {
    assert.strictEqual(fib(0), 0);
    assert.strictEqual(fib(1), 1);
    assert.strictEqual(fib(2), 1);
    assert.strictEqual(fib(3), 2);
    assert.strictEqual(fib(5), 5);
    assert.strictEqual(fib(10), 55);
    assert.strictEqual(fib(20), 6765);
    assert.strictEqual(fib(40), 102334155);
  });

  it('computes safe integer boundary index 78 and arbitrary BigInt strings linearly', () => {
    assert.strictEqual(fib(MAX_SAFE_FIB_INDEX), 8944394323791464);
    const start = Date.now();
    const fib100 = formatFibonacci(100);
    const elapsedMs = Date.now() - start;
    assert.strictEqual(fib100, '354224848179261915075');
    assert.ok(elapsedMs < 50);
    assert.strictEqual(fibBigInt(50).toString(), '12586269025');
  });

  it('rejects negative, fractional, non-numeric, and unsafe JS number requests', () => {
    assert.throws(() => fib(-1), RangeError);
    assert.throws(() => fib(3.5), RangeError);
    assert.throws(() => fib(NaN), RangeError);
    assert.throws(() => fib('10'), RangeError);
    assert.throws(() => fib(MAX_SAFE_FIB_INDEX + 1), RangeError);
    assert.throws(() => fibBigInt(-5), RangeError);
    assert.throws(() => fibBigInt(10001), RangeError);
  });

  it('parses worker pub/sub payloads with strict integer bounds', () => {
    assert.deepStrictEqual(parseWorkerIndex('0', 40), { ok: true, value: 0 });
    assert.deepStrictEqual(parseWorkerIndex(' 40 ', 40), { ok: true, value: 40 });
    assert.deepStrictEqual(parseWorkerIndex('-0', 40), { ok: true, value: 0 });
    assert.strictEqual(parseWorkerIndex('-1', 40).ok, false);
    assert.strictEqual(parseWorkerIndex('41', 40).ok, false);
    assert.strictEqual(parseWorkerIndex('12abc', 40).ok, false);
    assert.strictEqual(parseWorkerIndex('3.14', 40).ok, false);
    assert.strictEqual(parseWorkerIndex('', 40).ok, false);
    assert.strictEqual(parseWorkerIndex(null, 40).ok, false);
  });
});

describe('worker/worker message subscriber', () => {
  function createFakeRedisPair() {
    const stored = {};
    const redisClient = new EventEmitter();
    redisClient.hset = (key, field, value, cb) => {
      if (!stored[key]) {
        stored[key] = {};
      }
      stored[key][field] = value;
      if (cb) cb(null, 1);
    };
    redisClient.quit = cb => {
      if (cb) cb(null);
    };

    const subscriber = new EventEmitter();
    subscriber.subscribedChannels = [];
    subscriber.subscribe = channel => {
      subscriber.subscribedChannels.push(channel);
    };
    subscriber.unsubscribe = channel => {
      subscriber.subscribedChannels = subscriber.subscribedChannels.filter(c => c !== channel);
    };
    subscriber.quit = cb => {
      if (cb) cb(null);
    };

    return { stored, redisClient, subscriber };
  }

  it('subscribes to insert channel and writes computed Fibonacci values to Redis', () => {
    const { stored, redisClient, subscriber } = createFakeRedisPair();
    const errors = [];
    const worker = createWorker({
      redisClient,
      subscriber,
      maxIndex: 40,
      onError: err => errors.push(err)
    });

    worker.start();
    assert.deepStrictEqual(subscriber.subscribedChannels, ['insert']);

    subscriber.emit('message', 'insert', '0');
    subscriber.emit('message', 'insert', '12');
    subscriber.emit('message', 'insert', '40');
    subscriber.emit('message', 'unrelated', '8');

    assert.strictEqual(errors.length, 0);
    assert.deepStrictEqual(stored.values, {
      '0': '0',
      '12': '144',
      '40': '102334155'
    });
  });

  it('recovers from malformed or out-of-bounds pub/sub messages without crashing', () => {
    const { stored, redisClient, subscriber } = createFakeRedisPair();
    const errors = [];
    const worker = createWorker({
      redisClient,
      subscriber,
      maxIndex: 40,
      onError: err => errors.push(err)
    });

    worker.start();
    subscriber.emit('message', 'insert', 'not-a-number');
    subscriber.emit('message', 'insert', '-4');
    subscriber.emit('message', 'insert', '45');
    subscriber.emit('message', 'insert', '9');

    assert.strictEqual(errors.length, 3);
    assert.deepStrictEqual(stored.values, { '9': '34' });
  });

  it('surfaces Redis hset errors to onError and stops cleanly', async () => {
    const { redisClient, subscriber } = createFakeRedisPair();
    redisClient.hset = (key, field, value, cb) => {
      cb(new Error('READONLY You cannot write against a read only slave'));
    };

    const errors = [];
    const worker = createWorker({
      redisClient,
      subscriber,
      maxIndex: 40,
      onError: err => errors.push(err)
    });

    worker.start();
    subscriber.emit('message', 'insert', '7');
    assert.strictEqual(errors.length, 1);
    assert.ok(/READONLY/.test(errors[0].message));

    await worker.stop();
    assert.deepStrictEqual(subscriber.subscribedChannels, []);
    subscriber.emit('message', 'insert', '7');
    assert.strictEqual(errors.length, 1);
  });
});
