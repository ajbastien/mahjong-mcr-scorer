# Mahjong MCR Scorer

An iOS-friendly Progressive Web App (PWA) for scoring Chinese Mahjong hands using **Mahjong Competition Rules (MCR / Chinese Official)**. Built with Node.js + Express and a pure-JS scoring engine shared by client and server.

## Features

- **Graphical tile picker** with tile images for suits, honors, and flowers
- **Hand builder**: Pung, Concealed Pung, Kong, Concealed Kong, Chow, Pair, Flower
- **Flower multi-select** (up to 8)
- **Winning tile selection** from tiles already in hand, with group-aware selection for ambiguous chows
- **MCR scoring/validation** via shared engine (`public/js/scorer.js`)
- **Game tracking** for two or four human players, with offline score recording and MCR settlement
- **Shared game sync** to the server at startup and on demand; two-human games include two hidden dummy seats
- **Rules coverage page** in-app (`public/rules-coverage.html`)
- **PWA support**: manifest, service worker, installable on mobile
- **API**: `POST /api/score`, `POST /api/sync`, `GET /api/tiles`, `GET /api/health`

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
mkdir -p /home/user1/mahjong_scorer/data
docker run --rm -p 3000:3000 --user 1000:1000 -v /home/user1/mahjong_scorer/data:/app/data -e SQLITE_PATH=/app/data/games.sqlite mahjong-mcr-scorer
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
| `SQLITE_PATH` | `./data/games.sqlite` | Path to the shared SQLite database; mount persistent writable storage at this path |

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

### `POST /api/sync`
Uploads newly created games and pending scoring events, then returns the server's full game snapshot. Event IDs are idempotent, so offline changes can be retried safely. The browser keeps a local IndexedDB copy for offline use.

## Game tracking

Create a two- or four-human-player game from the score result. New games default to 500 points per seat. Two-player games get two hidden dummy seats, which participate in four-seat MCR settlement. Each saved win is validated and scored on the server before player totals and the event history are updated together.

Self-drawn wins do not require a discarder; the discard-player control is hidden when that win method is selected.

The Record score dialog previews the payment from every seat to the selected winner and the total award. The breakdown updates when the game, winner, discard player, or win method changes.

Games and scoring events can be deleted from the Games list and event details using the trash icons. Deletions require in-app confirmation, recalculate scores when an event is removed, and synchronize across devices, including when recorded offline.

Open **Games** from the hamburger menu to browse all locally available games. Each game detail view shows player scores, win and net-point stats, and every scoring event with its winning hand and fan breakdown.

MCR settlement includes flower points in the hand total, though flowers do not count toward the 8-point win minimum. On a self-drawn win, each opponent pays the hand total plus 8 basic points. On a discard win, the discarder pays the hand total plus 8; the other two opponents pay 8 basic points each.

The SQLite file is created automatically. The Docker Compose and Portainer stacks bind-mount `/home/user1/mahjong_scorer/data` to `/app/data` and run the container as UID/GID `1000:1000`. Create the host directory before deployment and ensure it is writable by that UID/GID.

On Windows, run `cleanup-local-db.cmd` after stopping the local server to remove `data\games.sqlite` and its `-wal`/`-shm` files. It asks for confirmation and only targets the project's default local database; it does not affect container volumes.

On macOS, run `./cleanup-local-db.sh` after stopping the local server for the same confirmed cleanup.

## Development

```bash
npm test
```

Runs the scoring-engine regression tests and the game-store/API tests. Test output identifies scoring fans by rule number and name.

## Scoring and exclusions

The scorer applies MCR fan exclusions so that a higher-value pattern does not also receive points for an overlapping lower-value pattern. For example, Two Concealed Kongs excludes Concealed Kong, Two Melded Kongs excludes Melded Kong, and Melded Hand excludes Single Wait. These rules are covered by the scorer tests.

Exclusion handling is a curated subset of MCR overlap rules. Rare combinations may require manual adjudication; review the applicable MCR rules when a hand's result is uncertain.

## Project Structure

```text
.
├── public/                 # PWA frontend (HTML/CSS/JS/icons/tiles)
├── server.js               # Express server + API
├── game-store.js           # SQLite persistence and server-side settlement
├── test_scorer.mjs         # Scoring engine tests
├── game-store.test.js      # Game persistence and API tests
├── Dockerfile              # Production container
├── docker-compose.yml      # Local/build compose
├── portainer-stack.yml     # Portainer-ready stack (GHCR image)
└── .github/workflows/      # GHCR image publish workflow
```

## License

MIT (add a LICENSE file if you want this explicitly in the repo).
