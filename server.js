import express from 'express';
import { createServer } from 'http';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { scoreHand, TILE_DEFS } from './public/js/scorer.js';
import { GameStore, GameStoreError } from './game-store.js';

const PORT = process.env.PORT || 3000;

export function createApp({ gameStore = new GameStore() } = {}) {
  const app = express();
  app.use(express.static('public'));
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/tiles', (_req, res) => {
    res.json({ tiles: TILE_DEFS });
  });

  app.post('/api/score', (req, res) => {
    try {
      const result = scoreHand(req.body || {});
      res.json(result);
    } catch (err) {
      res.status(400).json({ valid: false, error: err.message });
    }
  });

  app.post('/api/sync', (req, res, next) => {
    try {
      res.json(gameStore.sync(req.body || {}));
    } catch (error) {
      if (error instanceof GameStoreError) {
        res.status(error.status).json({ error: error.message });
        return;
      }
      next(error);
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, engine: 'MCR 81-fan scoring (subset implemented)' });
  });

  app.use((error, _req, res, _next) => {
    const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 500
      ? error.status
      : 500;
    if (status >= 500) console.error('Request failed:', error);
    res.status(status).json({
      error: status < 500 ? error.message : 'The server could not complete the request.',
    });
  });

  return app;
}

const isMainModule = process.argv[1]
  && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  const app = createApp();
  createServer(app).listen(PORT, () => {
    console.log(`Mahjong MCR scorer server listening on http://localhost:${PORT}`);
  });
}
