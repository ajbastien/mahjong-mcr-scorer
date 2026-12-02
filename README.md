# Mahjong MCR Scorer

An iOS-friendly Progressive Web App (PWA) for scoring Chinese Mahjong hands using **Mahjong Competition Rules (MCR / Chinese Official)**. Built with Node.js + Express and a pure-JS scoring engine shared by client and server.

## Features

- **Graphical tile picker** with tile images for suits, honors, and flowers
- **Hand builder**: Pung, Concealed Pung, Kong, Concealed Kong, Chow, Pair, Flower
- **Flower multi-select** (up to 8)
- **Winning tile selection** from tiles already in hand, with group-aware selection for ambiguous chows
- **MCR scoring/validation** via shared engine (`public/js/scorer.js`)
- **Rules coverage page** in-app (`public/rules-coverage.html`)
- **PWA support**: manifest, service worker, installable on mobile
- **API**: `POST /api/score`, `GET /api/tiles`, `GET /api/health`

## Quick Start (Local)

```bash
npm install
npm start
```

Open `http://localhost:3000`.

> Note: `canvas` is a dev dependency used only for tile slicing/placeholder scripts; the runtime app does not require it.

## Docker

### Build and run locally

```bash
docker build -t mahjong-mcr-scorer .
docker run --rm -p 3000:3000 mahjong-mcr-scorer
```

Or with Docker Compose:

```bash
docker compose up -d --build
```

## Portainer Deployment

### Option A: Stack from Git repository (recommended)

1. In Portainer, go to **Stacks > Add stack**.
2. Choose **Repository**.
3. Repository URL: `https://github.com/ajbastien/mahjong-mcr-scorer`
4. Compose path: `docker-compose.yml` (to build from source) or `portainer-stack.yml` (to pull published image).
5. Deploy the stack.

### Option B: Stack from Web editor

1. In Portainer, go to **Stacks > Add stack**.
2. Choose **Web editor**.
3. Paste the contents of [`portainer-stack.yml`](./portainer-stack.yml).
4. Deploy the stack.

The app will be available on `http://<host>:3000`.

### Portainer stack YAML (image-based)

See [`portainer-stack.yml`](./portainer-stack.yml). It pulls `ghcr.io/ajbastien/mahjong-mcr-scorer:latest` and exposes port 3000.

## Environment Variables

| Variable | Default | Description |
|---|---:|---|
| `PORT` | `3000` | HTTP port the server listens on |
| `NODE_ENV` | `production` (in containers) | Node environment |

## API

### `GET /api/health`
Returns service status.

### `GET /api/tiles`
Returns tile definitions used by the picker.

### `POST /api/score`
Scores/validates a hand.

Example body:

```json
{
  "groups": [
    { "type": "pung", "concealed": true, "tiles": ["m1","m1","m1"] },
    { "type": "chow", "concealed": true, "tiles": ["m2","m3","m4"] },
    { "type": "chow", "concealed": true, "tiles": ["p2","p3","p4"] },
    { "type": "chow", "concealed": true, "tiles": ["s2","s3","s4"] }
  ],
  "pair": ["hE","hE"],
  "flowers": [],
  "winMethod": "discard",
  "seatWind": "E",
  "prevalentWind": "E",
  "winningTile": "m1",
  "waitType": "auto"
}
```

## Development

```bash
npm test
```

Runs `test_scorer.mjs` against the scoring engine, including regression tests for fan detection and MCR non-repeat exclusions. Test output identifies fans by rule number and name.

## Scoring and exclusions

The scorer applies MCR fan exclusions so that a higher-value pattern does not also receive points for an overlapping lower-value pattern. For example, Two Concealed Kongs excludes Concealed Kong, Two Melded Kongs excludes Melded Kong, and Melded Hand excludes Single Wait. These rules are covered by the scorer tests.

Exclusion handling is a curated subset of MCR overlap rules. Rare combinations may require manual adjudication; review the applicable MCR rules when a hand's result is uncertain.

## Project Structure

```text
.
├── public/                 # PWA frontend (HTML/CSS/JS/icons/tiles)
├── server.js               # Express server + API
├── test_scorer.mjs         # Scoring engine tests
├── Dockerfile              # Production container
├── docker-compose.yml      # Local/build compose
├── portainer-stack.yml     # Portainer-ready stack (GHCR image)
└── .github/workflows/      # GHCR image publish workflow
```

## License

MIT (add a LICENSE file if you want this explicitly in the repo).
