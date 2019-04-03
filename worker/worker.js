'use strict';

const { formatFibonacci, parseWorkerIndex } = require('./fib');

function quitClient(client) {
  return new Promise(resolve => {
    if (!client || typeof client.quit !== 'function') {
      resolve();
      return;
    }
    client.quit(() => resolve());
  });
}

function createWorker(options) {
  const {
    redisClient,
    subscriber,
    maxIndex = 40,
    channel = 'insert',
    hashKey = 'values',
    onError = () => {}
  } = options || {};

  if (!redisClient || !subscriber) {
    throw new TypeError('Both redisClient and subscriber are required.');
  }

  let stopped = false;

  const handleMessage = (incomingChannel, rawMessage) => {
    if (stopped || incomingChannel !== channel) {
      return;
    }

    const parsed = parseWorkerIndex(rawMessage, maxIndex);
    if (!parsed.ok) {
      onError(new RangeError(parsed.reason));
      return;
    }

    let computed;
    try {
      computed = formatFibonacci(parsed.value);
    } catch (err) {
      onError(err);
      return;
    }

    redisClient.hset(hashKey, String(parsed.value), computed, err => {
      if (err) {
        onError(err);
      }
    });
  };

  const handleClientError = err => {
    if (err) {
      onError(err);
    }
  };

  if (typeof redisClient.on === 'function') {
    redisClient.on('error', handleClientError);
  }
  if (typeof subscriber.on === 'function') {
    subscriber.on('error', handleClientError);
  }

  function start() {
    stopped = false;
    subscriber.on('message', handleMessage);
    subscriber.subscribe(channel);
  }

  async function stop() {
    if (stopped) {
      return;
    }
    stopped = true;
    if (typeof subscriber.removeListener === 'function') {
      subscriber.removeListener('message', handleMessage);
    }
    if (typeof subscriber.unsubscribe === 'function') {
      subscriber.unsubscribe(channel);
    }
    await Promise.all([quitClient(subscriber), quitClient(redisClient)]);
  }

  return {
    start,
    stop,
    handleMessage
  };
}

module.exports = {
  createWorker
};
