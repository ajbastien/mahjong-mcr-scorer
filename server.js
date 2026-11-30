import express from 'express';
import { createServer } from 'http';
import { scoreHand, TILE_DEFS } from './public/js/scorer.js';

const app = express();
const PORT = process.env.PORT || 3000;

// Static PWA files
app.use(express.static('public'));
app.use(express.json({ limit: '100kb' }));

// Tile catalogue (suits, honors, flowers) for the client picker
app.get('/api/tiles', (_req, res) => {
  res.json({ tiles: TILE_DEFS });
});

// Server-side validation + scoring (mirrors the client engine)
// Body: { groups, pair, flowers, winMethod, seatWind, prevalentWind,
//         winningTile, waitType }
app.post('/api/score', (req, res) => {
  try {
    const result = scoreHand(req.body || {});
    res.json(result);
  } catch (err) {
    res.status(400).json({ valid: false, error: err.message });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, engine: 'MCR 81-fan scoring (subset implemented)' });
});

createServer(app).listen(PORT, () => {
  console.log(`Mahjong MCR scorer server listening on http://localhost:${PORT}`);
});
