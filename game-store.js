import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { scoreHand } from './public/js/scorer.js';
import { calculateMcrPayouts } from './public/js/game-rules.js';

const MAX_POINTS = 1_000_000_000;

export class GameStoreError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = 'GameStoreError';
    this.status = status;
  }
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validId(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 100;
}

function validateDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new GameStoreError('Game date must be in YYYY-MM-DD format.');
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new GameStoreError('Game date is invalid.');
  }
  return value;
}

function normalizeGame(input) {
  if (!isRecord(input) || !validId(input.id)) {
    throw new GameStoreError('A game must have a valid ID.');
  }
  const humanCount = Number(input.humanCount);
  if (humanCount !== 2 && humanCount !== 4) {
    throw new GameStoreError('A game must have two or four human players.');
  }
  const startingPoints = Number(input.startingPoints);
  if (!Number.isSafeInteger(startingPoints) || Math.abs(startingPoints) > MAX_POINTS) {
    throw new GameStoreError('Starting points must be a whole number within the allowed range.');
  }
  if (!Array.isArray(input.players) || input.players.length !== humanCount) {
    throw new GameStoreError(`Provide exactly ${humanCount} human players.`);
  }

  const playerIds = new Set();
  const players = input.players.map((player) => {
    if (!isRecord(player) || !validId(player.id)) {
      throw new GameStoreError('Each human player must have a valid ID.');
    }
    const name = typeof player.name === 'string' ? player.name.trim() : '';
    if (!name || name.length > 50) {
      throw new GameStoreError('Player names must be between 1 and 50 characters.');
    }
    if (playerIds.has(player.id)) throw new GameStoreError('Player IDs must be unique within a game.');
    playerIds.add(player.id);
    return { id: player.id, name };
  });

  return {
    id: input.id,
    date: validateDate(input.date),
    humanCount,
    startingPoints,
    players,
  };
}

function settlementFor(game, event, scoring) {
  if (!validId(event.winnerId)) throw new GameStoreError('Select a winner.');
  const winner = game.players.find((player) => player.id === event.winnerId && !player.isDummy);
  if (!winner) throw new GameStoreError('The winner must be a human player in this game.');

  const winMethod = event.winMethod;
  if (!['selfdraw', 'discard', 'robkong', 'lasttile'].includes(winMethod)) {
    throw new GameStoreError('The win method is invalid.');
  }
  const discarderId = event.discarderId || null;
  if (winMethod === 'selfdraw') {
    if (discarderId) throw new GameStoreError('A self-drawn win cannot have a discarder.');
  } else {
    const discarder = game.players.find((player) => player.id === discarderId && !player.isDummy);
    if (!discarder || discarder.id === winner.id) {
      throw new GameStoreError('Select a different human player as the discarder.');
    }
  }

  const payouts = calculateMcrPayouts(
    game.players,
    winner.id,
    discarderId,
    winMethod,
    scoring.grandTotal,
  );
  const winnerGain = payouts.find((payout) => payout.playerId === winner.id).delta;

  return {
    winMethod,
    winnerId: winner.id,
    discarderId,
    winnerGain,
    payouts,
  };
}

function validateEventInput(event) {
  if (!isRecord(event) || !validId(event.id) || !validId(event.gameId)) {
    throw new GameStoreError('A scoring event must have valid event and game IDs.');
  }
  if (!isRecord(event.hand)) throw new GameStoreError('The scoring event is missing its hand details.');
  if (typeof event.recordedAt !== 'string' || Number.isNaN(Date.parse(event.recordedAt))) {
    throw new GameStoreError('A scoring event must have a valid recording time.');
  }
  if (!['selfdraw', 'discard', 'robkong', 'lasttile'].includes(event.winMethod)) {
    throw new GameStoreError('The win method is invalid.');
  }
  if (event.hand.winMethod !== event.winMethod) {
    throw new GameStoreError('The saved win method does not match the scored hand.');
  }
  return {
    id: event.id,
    gameId: event.gameId,
    recordedAt: new Date(event.recordedAt).toISOString(),
    winMethod: event.winMethod,
    winnerId: event.winnerId,
    discarderId: event.discarderId || null,
    hand: event.hand,
  };
}

export class GameStore {
  constructor(databasePath = process.env.SQLITE_PATH || './data/games.sqlite') {
    const resolvedPath = databasePath === ':memory:' ? databasePath : path.resolve(databasePath);
    if (resolvedPath !== ':memory:') fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });

    this.db = new Database(resolvedPath);
    this.db.pragma('foreign_keys = ON');
    this.db.pragma('busy_timeout = 5000');
    this.db.pragma('journal_mode = WAL');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS games (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        human_count INTEGER NOT NULL CHECK (human_count IN (2, 4)),
        starting_points INTEGER NOT NULL,
        definition_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS players (
        id TEXT PRIMARY KEY,
        game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        is_dummy INTEGER NOT NULL CHECK (is_dummy IN (0, 1)),
        starting_points INTEGER NOT NULL,
        score INTEGER NOT NULL,
        seat INTEGER NOT NULL,
        UNIQUE (game_id, seat)
      );
      CREATE TABLE IF NOT EXISTS scoring_events (
        id TEXT PRIMARY KEY,
        game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
        recorded_at TEXT NOT NULL,
        source_json TEXT NOT NULL,
        details_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS deletion_tombstones (
        entity_type TEXT NOT NULL CHECK (entity_type IN ('game', 'event')),
        entity_id TEXT NOT NULL,
        game_id TEXT,
        deleted_at TEXT NOT NULL,
        PRIMARY KEY (entity_type, entity_id)
      );
      CREATE INDEX IF NOT EXISTS scoring_events_game_time
        ON scoring_events(game_id, recorded_at);
    `);

    this.insertGame = this.db.prepare(`
      INSERT INTO games (id, date, human_count, starting_points, definition_json, created_at)
      VALUES (@id, @date, @humanCount, @startingPoints, @definitionJson, @createdAt)
      ON CONFLICT(id) DO NOTHING
    `);
    this.getGameDefinition = this.db.prepare('SELECT definition_json FROM games WHERE id = ?');
    this.insertPlayer = this.db.prepare(`
      INSERT INTO players (id, game_id, name, is_dummy, starting_points, score, seat)
      VALUES (@id, @gameId, @name, @isDummy, @startingPoints, @startingPoints, @seat)
    `);
    this.insertEvent = this.db.prepare(`
      INSERT INTO scoring_events (id, game_id, recorded_at, source_json, details_json)
      VALUES (@id, @gameId, @recordedAt, @sourceJson, @detailsJson)
      ON CONFLICT(id) DO NOTHING
    `);
    this.getEvent = this.db.prepare('SELECT game_id AS gameId, source_json AS sourceJson FROM scoring_events WHERE id = ?');
    this.updateScore = this.db.prepare('UPDATE players SET score = score + @delta WHERE id = @id AND game_id = @gameId');
    this.getDeletion = this.db.prepare(`
      SELECT game_id AS gameId FROM deletion_tombstones WHERE entity_type = ? AND entity_id = ?
    `);
    this.insertDeletion = this.db.prepare(`
      INSERT INTO deletion_tombstones (entity_type, entity_id, game_id, deleted_at)
      VALUES (@entityType, @entityId, @gameId, @deletedAt)
      ON CONFLICT(entity_type, entity_id) DO NOTHING
    `);
    this.deleteGameRows = this.db.prepare('DELETE FROM games WHERE id = ?');
    this.getEventForDeletion = this.db.prepare('SELECT game_id AS gameId FROM scoring_events WHERE id = ?');
    this.deleteEventRow = this.db.prepare('DELETE FROM scoring_events WHERE id = ?');
    this.getPlayersForRecalculation = this.db.prepare(`
      SELECT id, starting_points AS startingPoints FROM players WHERE game_id = ?
    `);
    this.getEventsForRecalculation = this.db.prepare(`
      SELECT details_json AS detailsJson FROM scoring_events WHERE game_id = ?
    `);
    this.setPlayerScore = this.db.prepare('UPDATE players SET score = ? WHERE id = ?');
    this.readDeletionTombstones = this.db.prepare(`
      SELECT entity_type AS entityType, entity_id AS entityId, game_id AS gameId
      FROM deletion_tombstones
    `);

    this.syncTransaction = this.db.transaction((input) => {
      if (!isRecord(input)) throw new GameStoreError('Sync request must be an object.');
      const games = input.games || [];
      const events = input.events || [];
      const deletedGames = input.deletedGames || [];
      const deletedEvents = input.deletedEvents || [];
      if (!Array.isArray(games) || !Array.isArray(events)
        || !Array.isArray(deletedGames) || !Array.isArray(deletedEvents)
        || games.length > 5000 || events.length > 10000
        || deletedGames.length > 5000 || deletedEvents.length > 10000) {
        throw new GameStoreError('Sync request contains an invalid number of games or events.');
      }

      deletedGames.forEach((id) => {
        if (!validId(id)) throw new GameStoreError('A deleted game must have a valid ID.');
        this.recordDeletion('game', id);
        this.deleteGameRows.run(id);
      });
      deletedEvents.forEach((entry) => {
        if (!isRecord(entry) || !validId(entry.id) || !validId(entry.gameId)) {
          throw new GameStoreError('A deleted scoring event must have valid event and game IDs.');
        }
        const existing = this.getEventForDeletion.get(entry.id);
        if (existing && existing.gameId !== entry.gameId) {
          throw new GameStoreError('The scoring event belongs to a different game.', 409);
        }
        this.recordDeletion('event', entry.id, entry.gameId);
        if (existing && this.deleteEventRow.run(entry.id).changes) {
          this.recalculateGameScores(existing.gameId);
        }
      });
      games.forEach((entry) => this.saveGame(entry));
      events.forEach((entry) => this.saveEvent(entry));
      return this.listGames();
    }).immediate;
  }

  saveGame(input) {
    const definition = normalizeGame(input);
    if (this.getDeletion.get('game', definition.id)) return;
    const definitionJson = JSON.stringify(definition);
    const createdAt = new Date().toISOString();
    this.insertGame.run({
      id: definition.id,
      date: definition.date,
      humanCount: definition.humanCount,
      startingPoints: definition.startingPoints,
      definitionJson,
      createdAt,
    });

    const stored = this.getGameDefinition.get(definition.id);
    if (stored.definition_json !== definitionJson) {
      throw new GameStoreError('A game with this ID already exists with different details.', 409);
    }

    const existing = this.db.prepare('SELECT COUNT(*) AS count FROM players WHERE game_id = ?').get(definition.id).count;
    if (existing) return;

    const allPlayers = definition.players.map((player) => ({ ...player, isDummy: false }));
    if (definition.humanCount === 2) {
      allPlayers.push(
        { id: `${definition.id}:dummy:1`, name: 'Dummy 1', isDummy: true },
        { id: `${definition.id}:dummy:2`, name: 'Dummy 2', isDummy: true },
      );
    }
    allPlayers.forEach((player, seat) => this.insertPlayer.run({
      ...player,
      gameId: definition.id,
      isDummy: player.isDummy ? 1 : 0,
      startingPoints: definition.startingPoints,
      seat,
    }));
  }

  saveEvent(input) {
    const event = validateEventInput(input);
    const eventDeletion = this.getDeletion.get('event', event.id);
    if (eventDeletion) {
      if (eventDeletion.gameId !== event.gameId) {
        throw new GameStoreError('The scoring event ID was already deleted from a different game.', 409);
      }
      return;
    }
    if (this.getDeletion.get('game', event.gameId)) return;
    const sourceJson = JSON.stringify(event);
    const duplicate = this.getEvent.get(event.id);
    if (duplicate) {
      if (duplicate.gameId !== event.gameId || duplicate.sourceJson !== sourceJson) {
        throw new GameStoreError('A scoring event ID is already used for different event details.', 409);
      }
      return;
    }

    const gameRow = this.db.prepare('SELECT * FROM games WHERE id = ?').get(event.gameId);
    if (!gameRow) throw new GameStoreError('The scoring event refers to an unknown game.');
    const game = {
      id: gameRow.id,
      players: this.db.prepare(`
        SELECT id, name, is_dummy AS isDummy FROM players WHERE game_id = ? ORDER BY seat
      `).all(gameRow.id),
    };

    const winMethod = event.winMethod;
    let scoring;
    try {
      scoring = scoreHand(event.hand);
    } catch (error) {
      throw new GameStoreError(`The scored hand is invalid: ${error.message}`);
    }
    if (!scoring.valid) {
      throw new GameStoreError((scoring.errors || ['Hand is invalid.']).join(' '));
    }
    if (!scoring.winnable) {
      throw new GameStoreError('The hand must score at least 8 MCR points to record a win.');
    }

    const settlement = settlementFor(game, event, scoring);
    const recordedAt = event.recordedAt;
    const details = {
      id: event.id,
      gameId: game.id,
      recordedAt,
      winMethod: settlement.winMethod,
      winnerId: settlement.winnerId,
      discarderId: settlement.discarderId,
      winnerGain: settlement.winnerGain,
      payouts: settlement.payouts,
      scoring: {
        baseTotal: scoring.baseTotal,
        flowerTotal: scoring.flowerTotal,
        grandTotal: scoring.grandTotal,
        fan: scoring.fan.map(({ no, name, cn, pts, detail }) => ({ no, name, cn, pts, detail })),
      },
    };

    const inserted = this.insertEvent.run({
      id: event.id,
      gameId: game.id,
      recordedAt,
      sourceJson,
      detailsJson: JSON.stringify(details),
    });
    if (inserted.changes !== 1) {
      const current = this.getEvent.get(event.id);
      if (current?.gameId === event.gameId && current.sourceJson === sourceJson) return;
      throw new GameStoreError('A scoring event ID is already used for different event details.', 409);
    }

    settlement.payouts.forEach((payout) => {
      const result = this.updateScore.run({
        id: payout.playerId,
        gameId: game.id,
        delta: payout.delta,
      });
      if (result.changes !== 1) throw new GameStoreError('Could not update a game player score.', 409);
    });
  }

  listGames() {
    return this.db.prepare('SELECT id, date, human_count AS humanCount, starting_points AS startingPoints, created_at AS createdAt FROM games ORDER BY date DESC, created_at DESC')
      .all()
      .map((game) => ({
        ...game,
        players: this.db.prepare(`
          SELECT id, name, is_dummy AS isDummy, starting_points AS startingPoints, score
          FROM players WHERE game_id = ? ORDER BY seat
        `).all(game.id).map((player) => ({ ...player, isDummy: Boolean(player.isDummy) })),
        events: this.db.prepare('SELECT details_json, source_json FROM scoring_events WHERE game_id = ? ORDER BY recorded_at, id')
          .all(game.id)
          .map(({ details_json: detailsJson, source_json: sourceJson }) => ({
            ...JSON.parse(detailsJson),
            hand: JSON.parse(sourceJson).hand,
          })),
      }));
  }

  recordDeletion(entityType, entityId, gameId = null) {
    const existing = this.getDeletion.get(entityType, entityId);
    if (existing) {
      if (existing.gameId !== gameId) {
        throw new GameStoreError('A deletion ID is already associated with a different game.', 409);
      }
      return;
    }
    this.insertDeletion.run({
      entityType,
      entityId,
      gameId,
      deletedAt: new Date().toISOString(),
    });
  }

  recalculateGameScores(gameId) {
    const players = this.getPlayersForRecalculation.all(gameId);
    const scores = new Map(players.map((player) => [player.id, player.startingPoints]));
    this.getEventsForRecalculation.all(gameId).forEach(({ detailsJson }) => {
      JSON.parse(detailsJson).payouts.forEach((payout) => {
        if (scores.has(payout.playerId)) scores.set(payout.playerId, scores.get(payout.playerId) + payout.delta);
      });
    });
    scores.forEach((score, playerId) => this.setPlayerScore.run(score, playerId));
  }

  listDeletionTombstones() {
    const tombstones = this.readDeletionTombstones.all();
    return {
      deletedGames: tombstones
        .filter((entry) => entry.entityType === 'game')
        .map((entry) => entry.entityId),
      deletedEvents: tombstones
        .filter((entry) => entry.entityType === 'event')
        .map(({ entityId, gameId }) => ({ id: entityId, gameId })),
    };
  }

  close() {
    this.db.close();
  }

  sync(input) {
    const games = this.syncTransaction(input);
    return {
      games,
      ...this.listDeletionTombstones(),
    };
  }
}

