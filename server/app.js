'use strict';

const express = require('express');
const cors = require('cors');
const { validateIndex } = require('./validation');

function asyncRoute(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

function createApp(options) {
  const { ledger, store, maxIndex = 40 } = options || {};
  if (!ledger || !store) {
    throw new TypeError('Both ledger and store adapters are required.');
  }

  const app = express();
  app.disable('x-powered-by');
  app.use(cors());
  app.use(express.json({ limit: '16kb' }));

  app.get('/', (req, res) => {
    res.status(200).json({ service: 'fibonacci-api', status: 'ok' });
  });

  app.get(
    '/healthz',
    asyncRoute(async (req, res) => {
      let pgUp = false;
      let redisUp = false;

      await Promise.all([
        ledger
          .ping()
          .then(() => {
            pgUp = true;
          })
          .catch(() => {}),
        store
          .ping()
          .then(() => {
            redisUp = true;
          })
          .catch(() => {})
      ]);

      const healthy = pgUp && redisUp;
      res.status(healthy ? 200 : 503).json({
        status: healthy ? 'ok' : 'degraded',
        postgres: pgUp ? 'up' : 'down',
        redis: redisUp ? 'up' : 'down'
      });
    })
  );

  app.get(
    '/values/all',
    asyncRoute(async (req, res) => {
      const rows = await ledger.listIndices();
      res.status(200).json(rows);
    })
  );

  app.get(
    '/values/current',
    asyncRoute(async (req, res) => {
      const current = await store.getCurrentValues();
      res.status(200).json(current);
    })
  );

  app.post(
    '/values',
    asyncRoute(async (req, res) => {
      const rawIndex = req.body && typeof req.body === 'object' ? req.body.index : undefined;
      const validation = validateIndex(rawIndex, maxIndex);

      if (!validation.ok) {
        res.status(validation.status).json({
          error: {
            code: validation.code,
            message: validation.message
          }
        });
        return;
      }

      // Ensure HSETNX completes before PUBLISH so a fast worker result is never clobbered.
      await store.setPending(validation.value);
      await store.publishInsert(validation.value);
      await ledger.insertIndex(validation.value);

      res.status(202).json({
        working: true,
        index: validation.value
      });
    })
  );

  app.use((req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found.'
      }
    });
  });

  app.use((err, req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      res.status(400).json({
        error: {
          code: 'INVALID_JSON',
          message: 'Request body must be valid JSON.'
        }
      });
      return;
    }
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Internal server error.'
      }
    });
  });

  return app;
}

module.exports = {
  createApp
};
