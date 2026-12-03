const DATABASE_NAME = 'mcr-game-tracker';
const DATABASE_VERSION = 2;
const STORE_NAME = 'games';
const DELETION_STORE_NAME = 'deletions';

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
      if (!request.result.objectStoreNames.contains(DELETION_STORE_NAME)) {
        request.result.createObjectStore(DELETION_STORE_NAME, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error || new Error('Could not open local game storage.'));
  });
}

function waitForTransaction(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Local game storage transaction failed.'));
    transaction.onabort = () => reject(transaction.error || new Error('Local game storage transaction was aborted.'));
  });
}

function readAll(db) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not read local games.'));
  });
}

function readAllDeletions(db) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(DELETION_STORE_NAME, 'readonly').objectStore(DELETION_STORE_NAME).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not read pending game deletions.'));
  });
}

function putAll(db, games) {
  const transaction = db.transaction(STORE_NAME, 'readwrite');
  const store = transaction.objectStore(STORE_NAME);
  games.forEach((game) => store.put(game));
  return waitForTransaction(transaction);
}

function recalculateLocalScores(game, events) {
  const scores = new Map(game.players.map((player) => [player.id, player.startingPoints]));
  events.forEach((event) => {
    (event.payouts || []).forEach((payout) => {
      if (scores.has(payout.playerId)) scores.set(payout.playerId, scores.get(payout.playerId) + payout.delta);
    });
  });
  return {
    ...game,
    events,
    players: game.players.map((player) => ({ ...player, score: scores.get(player.id) })),
  };
}

function mergeServerSnapshot(db, remoteGames, deletedGames = [], deletedEvents = [], pendingDeletions = []) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME, DELETION_STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const deletionStore = transaction.objectStore(DELETION_STORE_NAME);
    const request = store.getAll();
    let mergedGames;
    let failure;

    request.onsuccess = () => {
      try {
        const latestLocalGames = request.result;
        const latestById = new Map(latestLocalGames.map((game) => [game.id, game]));
        const acknowledgedGameIds = new Set(deletedGames);
        const acknowledgedEventIds = new Set(deletedEvents.map((event) => event.id));
        const pendingGameIds = new Set(pendingDeletions.filter((entry) => entry.type === 'game').map((entry) => entry.id));
        const pendingEventIds = new Set(pendingDeletions.filter((entry) => entry.type === 'event').map((entry) => entry.id));
        const deletedGameIds = new Set([...acknowledgedGameIds, ...pendingGameIds]);
        const deletedEventIds = new Set([...acknowledgedEventIds, ...pendingEventIds]);
        const synchronized = remoteGames
          .filter((remoteGame) => !deletedGameIds.has(remoteGame.id))
          .map((remoteGame) => {
            const localGame = latestById.get(remoteGame.id);
            const remoteEvents = (remoteGame.events || []).filter((event) => !deletedEventIds.has(event.id));
            const remoteEventIds = new Set(remoteEvents.map((event) => event.id));
            const unacknowledgedDeletedEvents = (remoteGame.events || [])
              .filter((event) => pendingEventIds.has(event.id) && !acknowledgedEventIds.has(event.id));
            const pending = (localGame?.events || []).filter((event) => (
              event.pending && !remoteEventIds.has(event.id) && !deletedEventIds.has(event.id)
            ));
            const players = remoteGame.players.map((remotePlayer) => ({
              ...remotePlayer,
              score: remotePlayer.score
                - unacknowledgedDeletedEvents.reduce((total, event) => (
                  total + (event.payouts.find((payout) => payout.playerId === remotePlayer.id)?.delta || 0)
                ), 0)
                + pending.reduce((total, event) => (
                  total + (event.payouts.find((payout) => payout.playerId === remotePlayer.id)?.delta || 0)
                ), 0),
            }));
            return {
              ...remoteGame,
              players,
              events: [...remoteEvents, ...pending],
              synced: true,
            };
          });
        const remoteIds = new Set(remoteGames.map((game) => game.id));
        const preserved = latestLocalGames
          .filter((game) => !remoteIds.has(game.id) && !deletedGameIds.has(game.id))
          .map((game) => recalculateLocalScores(
            game,
            (game.events || []).filter((event) => !deletedEventIds.has(event.id)),
          ));
        mergedGames = [...preserved, ...synchronized];
        latestLocalGames
          .filter((game) => deletedGameIds.has(game.id))
          .forEach((game) => store.delete(game.id));
        mergedGames.forEach((game) => store.put(game));
        acknowledgedGameIds.forEach((id) => deletionStore.delete(`game:${id}`));
        acknowledgedEventIds.forEach((id) => deletionStore.delete(`event:${id}`));
      } catch (error) {
        failure = error;
        transaction.abort();
      }
    };
    request.onerror = () => {
      failure = request.error || new Error('Could not read local games during synchronization.');
    };
    transaction.oncomplete = () => resolve(mergedGames);
    transaction.onerror = () => reject(failure || transaction.error || new Error('Could not merge synchronized games.'));
    transaction.onabort = () => reject(failure || transaction.error || new Error('Game synchronization was aborted.'));
  });
}

export async function createGameData() {
  const db = await openDatabase();

  return {
    async listGames() {
      return readAll(db);
    },

    async saveGame(game) {
      await putAll(db, [game]);
    },

    async deleteGame(gameId) {
      return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME, DELETION_STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.get(gameId);
        let failure;

        request.onsuccess = () => {
          try {
            if (!request.result) throw new Error('The selected game is no longer available.');
            store.delete(gameId);
            transaction.objectStore(DELETION_STORE_NAME).put({
              key: `game:${gameId}`,
              type: 'game',
              id: gameId,
            });
          } catch (error) {
            failure = error;
            transaction.abort();
          }
        };
        request.onerror = () => {
          failure = request.error || new Error('Could not read the selected game.');
        };
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(failure || transaction.error || new Error('Could not delete the game.'));
        transaction.onabort = () => reject(failure || transaction.error || new Error('Game deletion was aborted.'));
      });
    },

    async deleteEvent(gameId, eventId) {
      return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME, DELETION_STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.get(gameId);
        let failure;

        request.onsuccess = () => {
          try {
            const game = request.result;
            if (!game) throw new Error('The selected game is no longer available.');
            const eventIndex = (game.events || []).findIndex((event) => event.id === eventId);
            if (eventIndex === -1) throw new Error('The scoring event is no longer available.');
            const [event] = game.events.splice(eventIndex, 1);
            (event.payouts || []).forEach((payout) => {
              const player = game.players.find((entry) => entry.id === payout.playerId);
              if (!player) throw new Error('A game player could not be found while deleting the score.');
              player.score -= payout.delta;
            });
            store.put(game);
            transaction.objectStore(DELETION_STORE_NAME).put({
              key: `event:${eventId}`,
              type: 'event',
              id: eventId,
              gameId,
            });
          } catch (error) {
            failure = error;
            transaction.abort();
          }
        };
        request.onerror = () => {
          failure = request.error || new Error('Could not read the selected game.');
        };
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(failure || transaction.error || new Error('Could not delete the scoring event.'));
        transaction.onabort = () => reject(failure || transaction.error || new Error('Scoring event deletion was aborted.'));
      });
    },

    async recordEvent(gameId, event) {
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.get(gameId);
        let updatedGame;
        let failure;

        request.onsuccess = () => {
          try {
            const game = request.result;
            if (!game) throw new Error('The selected game is no longer available.');
            game.events = game.events || [];
            if (game.events.some((entry) => entry.id === event.id)) {
              throw new Error('This scoring event has already been recorded.');
            }
            event.payouts.forEach((payout) => {
              const player = game.players.find((entry) => entry.id === payout.playerId);
              if (!player) throw new Error('A game player could not be found while recording the score.');
              player.score += payout.delta;
            });
            game.events.push({ ...event, pending: true });
            store.put(game);
            updatedGame = game;
          } catch (error) {
            failure = error;
            transaction.abort();
          }
        };
        request.onerror = () => {
          failure = request.error || new Error('Could not read the selected game.');
        };
        transaction.oncomplete = () => resolve(updatedGame);
        transaction.onerror = () => reject(failure || transaction.error || new Error('Could not record the scoring event.'));
        transaction.onabort = () => reject(failure || transaction.error || new Error('Game event storage was aborted.'));
      });
    },

    async synchronize() {
      const [games, deletions] = await Promise.all([readAll(db), readAllDeletions(db)]);
      const deletedGameIds = new Set(deletions.filter((entry) => entry.type === 'game').map((entry) => entry.id));
      const pendingGames = games
        .filter((game) => !game.synced && !deletedGameIds.has(game.id))
        .map((game) => ({
          id: game.id,
          date: game.date,
          humanCount: game.humanCount,
          startingPoints: game.startingPoints,
          players: game.players.filter((player) => !player.isDummy).map(({ id, name }) => ({ id, name })),
        }));
      const pendingEvents = games.flatMap((game) => (
        deletedGameIds.has(game.id) ? [] : game.events || []
      ).filter((event) => event.pending).map((event) => ({
        id: event.id,
        gameId: game.id,
        recordedAt: event.recordedAt,
        winMethod: event.winMethod,
        winnerId: event.winnerId,
        discarderId: event.discarderId,
        hand: event.hand,
      })));
      const pendingGameDeletions = deletions
        .filter((entry) => entry.type === 'game')
        .map((entry) => entry.id);
      const pendingEventDeletions = deletions
        .filter((entry) => entry.type === 'event')
        .map(({ id, gameId }) => ({ id, gameId }));

      const response = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          games: pendingGames,
          events: pendingEvents,
          deletedGames: pendingGameDeletions,
          deletedEvents: pendingEventDeletions,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || `Server synchronization failed (${response.status}).`);
      if (!Array.isArray(body.games)) throw new Error('The server returned an invalid game synchronization response.');

      return mergeServerSnapshot(
        db,
        body.games,
        body.deletedGames || [],
        body.deletedEvents || [],
        deletions,
      );
    },
  };
}
