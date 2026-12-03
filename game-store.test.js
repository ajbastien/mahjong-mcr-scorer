import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { createServer } from 'node:http';
import { GameStore, GameStoreError } from './game-store.js';
import { calculateMcrPayouts } from './public/js/game-rules.js';
import { createApp } from './server.js';

const stores = [];

function newStore() {
  const store = new GameStore(':memory:');
  stores.push(store);
  return store;
}

afterEach(() => {
  stores.splice(0).forEach((store) => store.close());
});

function game(id = 'game-1') {
  return {
    id,
    date: '2026-12-02',
    humanCount: 2,
    startingPoints: 500,
    players: [
      { id: `${id}-p1`, name: 'East' },
      { id: `${id}-p2`, name: 'South' },
    ],
  };
}

function event(gameId = 'game-1', id = 'event-1') {
  return {
    id,
    gameId,
    recordedAt: '2026-12-02T12:00:00.000Z',
    winMethod: 'discard',
    winnerId: `${gameId}-p1`,
    discarderId: `${gameId}-p2`,
    hand: {
      groups: [
        { type: 'chow', concealed: true, tiles: ['m1', 'm2', 'm3'] },
        { type: 'chow', concealed: true, tiles: ['p4', 'p5', 'p6'] },
        { type: 'chow', concealed: true, tiles: ['s7', 's8', 's9'] },
        { type: 'chow', concealed: true, tiles: ['m4', 'm5', 'm6'] },
      ],
      pair: ['p5', 'p5'],
      winMethod: 'discard',
    },
  };
}

test('applies MCR basic and extra points for self-drawn and discard wins', () => {
  const players = [
    { id: 'winner', name: 'Winner' },
    { id: 'discarder', name: 'Discarder' },
    { id: 'other-1', name: 'Other 1' },
    { id: 'other-2', name: 'Other 2' },
  ];

  const discardPayouts = calculateMcrPayouts(players, 'winner', 'discarder', 'discard', 14);
  assert.deepEqual(
    Object.fromEntries(discardPayouts.map(({ playerId, delta }) => [playerId, delta])),
    { winner: 38, discarder: -22, 'other-1': -8, 'other-2': -8 },
  );

  const selfDrawPayouts = calculateMcrPayouts(players, 'winner', null, 'selfdraw', 14);
  assert.deepEqual(
    Object.fromEntries(selfDrawPayouts.map(({ playerId, delta }) => [playerId, delta])),
    { winner: 66, discarder: -22, 'other-1': -22, 'other-2': -22 },
  );
});

test('creates hidden dummy seats and applies an idempotent four-seat settlement', () => {
  const store = newStore();
  store.sync({ games: [game()], events: [event()] });

  const result = store.listGames()[0];
  assert.equal(result.players.length, 4);
  assert.equal(result.players.filter((player) => player.isDummy).length, 2);
  assert.equal(result.players.find((player) => player.id === 'game-1-p1').score > 500, true);
  assert.equal(result.players.reduce((sum, player) => sum + player.score, 0), 2000);
  assert.deepEqual(result.events[0].hand, event().hand);

  const scores = result.players.map((player) => player.score);
  store.sync({ games: [game()], events: [event()] });
  const retry = store.listGames()[0];
  assert.deepEqual(retry.players.map((player) => player.score), scores);
  assert.equal(retry.events.length, 1);

  const conflictingRetry = event();
  conflictingRetry.hand.seatWind = 'S';
  assert.throws(
    () => store.sync({ games: [], events: [conflictingRetry] }),
    (error) => error instanceof GameStoreError && error.status === 409,
  );
  assert.deepEqual(store.listGames()[0].players.map((player) => player.score), scores);
});

test('self-drawn MCR win has no discarder and debits every opposing seat equally', () => {
  const store = newStore();
  const selfDraw = event('game-1', 'self-draw-event');
  selfDraw.winMethod = 'selfdraw';
  selfDraw.discarderId = null;
  selfDraw.hand.winMethod = 'selfdraw';
  store.sync({ games: [game()], events: [selfDraw] });

  const result = store.listGames()[0];
  const winner = result.players.find((player) => player.id === 'game-1-p1');
  const losers = result.players.filter((player) => player.id !== winner.id);
  assert.ok(losers.every((player) => player.score === losers[0].score));
  assert.equal(winner.score - 500, losers.reduce((sum, player) => sum + 500 - player.score, 0));
});

test('deleted scoring events restore scores and cannot be re-uploaded', () => {
  const store = newStore();
  store.sync({ games: [game()], events: [event()] });

  const result = store.sync({
    games: [],
    events: [],
    deletedEvents: [{ id: 'event-1', gameId: 'game-1' }],
  });
  assert.deepEqual(result.deletedEvents, [{ id: 'event-1', gameId: 'game-1' }]);
  assert.equal(result.games[0].events.length, 0);
  assert.ok(result.games[0].players.every((player) => player.score === 500));

  const staleUpload = store.sync({ games: [game()], events: [event()] });
  assert.equal(staleUpload.games[0].events.length, 0);
  assert.ok(staleUpload.games[0].players.every((player) => player.score === 500));
});

test('deleted games cascade and cannot be restored by stale uploads', () => {
  const store = newStore();
  store.sync({ games: [game()], events: [event()] });

  const result = store.sync({ games: [], events: [], deletedGames: ['game-1'] });
  assert.deepEqual(result.games, []);
  assert.deepEqual(result.deletedGames, ['game-1']);
  assert.deepEqual(store.sync({ games: [game()], events: [event()] }).games, []);
});

test('stores four human players without adding dummy seats', () => {
  const store = newStore();
  const fourHumanGame = {
    ...game('four-player'),
    humanCount: 4,
    players: ['East', 'South', 'West', 'North'].map((name, index) => ({
      id: `four-player-p${index + 1}`,
      name,
    })),
  };
  store.sync({ games: [fourHumanGame], events: [] });

  const result = store.listGames()[0];
  assert.equal(result.players.length, 4);
  assert.ok(result.players.every((player) => !player.isDummy && player.score === 500));
});

test('rejects invalid hand settlement without partially changing the game', () => {
  const store = newStore();
  store.sync({ games: [game()], events: [] });
  const invalid = event('game-1', 'invalid-event');
  invalid.winnerId = 'not-a-player';

  assert.throws(() => store.sync({ games: [], events: [invalid] }), GameStoreError);
  const result = store.listGames()[0];
  assert.equal(result.events.length, 0);
  assert.ok(result.players.every((player) => player.score === 500));
});

test('rolls back game creation when an event in the same sync batch is rejected', () => {
  const store = newStore();
  const invalid = event('new-game', 'invalid-event');
  invalid.winnerId = 'missing';

  assert.throws(() => store.sync({ games: [game('new-game')], events: [invalid] }), GameStoreError);
  assert.deepEqual(store.listGames(), []);
});

test('sync API returns the persisted game snapshot', async () => {
  const store = newStore();
  const server = createServer(createApp({ gameStore: store }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();

  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ games: [game()], events: [] }),
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.games.length, 1);
    assert.equal(body.games[0].players.filter((player) => player.isDummy).length, 2);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
