function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function option(value, label) {
  const element = document.createElement('option');
  element.value = value;
  element.textContent = label;
  return element;
}

function signedPoints(points) {
  return `${points > 0 ? '+' : ''}${points}`;
}

export function initializeGameTracking({ createGameData, calculateMcrPayouts, tileImage, getHandPayload, getScoring, toast }) {
  const $ = (id) => document.getElementById(id);
  const refs = {
    sync: $('btnSyncGames'),
    clear: $('btnClear'),
    record: $('btnRecordScore'),
    winMethod: $('winMethod'),
    handScreen: $('screenHand'),
    gamesScreen: $('screenGames'),
    handStrip: $('handStrip'),
    gamesListView: $('gameListView'),
    gamesList: $('gamesList'),
    gamesBackToScorer: $('btnGamesBackToScorer'),
    gameDetailView: $('gameDetailView'),
    gameDetailBack: $('btnGameDetailBack'),
    gameDetailTitle: $('gameDetailTitle'),
    gameDetailMeta: $('gameDetailMeta'),
    gameDetailStats: $('gameDetailStats'),
    gameDetailPlayers: $('gameDetailPlayers'),
    gameDetailEvents: $('gameDetailEvents'),
    modal: $('modalRecordGame'),
    backdrop: $('backdropRecordGame'),
    close: $('btnCloseRecordGame'),
    gameSelect: $('recordGameSelect'),
    newGameButton: $('btnNewGame'),
    newGameForm: $('newGameForm'),
    playerCount: $('newGamePlayerCount'),
    gameDate: $('newGameDate'),
    startingPoints: $('newGameStartingPoints'),
    playerFields: $('newGamePlayerFields'),
    gameDetails: $('recordGameDetails'),
    scores: $('recordGameScores'),
    winner: $('recordWinner'),
    discarderRow: $('recordDiscarderRow'),
    discarder: $('recordDiscarder'),
    payoutPreview: $('recordPayoutPreview'),
    payoutTitle: $('recordPayoutTitle'),
    payoutRows: $('recordPayoutRows'),
    payoutTotal: $('recordPayoutTotal'),
    recordScore: $('btnConfirmRecordScore'),
    showEvents: $('btnShowGameEvents'),
    eventsModal: $('modalGameEvents'),
    eventsBackdrop: $('backdropGameEvents'),
    eventsClose: $('btnCloseGameEvents'),
    eventsTitle: $('gameEventsTitle'),
    eventsList: $('gameEventsList'),
    deleteModal: $('modalConfirmDelete'),
    deleteBackdrop: $('backdropConfirmDelete'),
    deleteTitle: $('confirmDeleteTitle'),
    deleteMessage: $('confirmDeleteMessage'),
    deleteCancel: $('btnCancelDelete'),
    deleteConfirm: $('btnConfirmDelete'),
  };

  let gameData = null;
  let games = [];
  let isSyncing = false;
  let syncRequested = false;
  let syncPromise = null;
  let detailGameId = null;
  let eventsGameId = null;
  let pendingDeleteAction = null;
  refs.sync.disabled = true;
  refs.record.disabled = true;

  function selectedGame() {
    return games.find((game) => game.id === refs.gameSelect.value) || null;
  }

  function closeRecordModal() {
    refs.modal.classList.remove('open');
  }

  function closeDeleteConfirmation() {
    refs.deleteModal.classList.remove('open');
    refs.deleteConfirm.disabled = false;
    pendingDeleteAction = null;
  }

  function requestDeleteConfirmation({ title, message, action }) {
    refs.deleteTitle.textContent = title;
    refs.deleteMessage.textContent = message;
    refs.deleteConfirm.disabled = false;
    pendingDeleteAction = action;
    refs.deleteModal.classList.add('open');
  }

  function renderPayoutPreview() {
    const game = selectedGame();
    const scoring = getScoring();
    const winnerId = refs.winner.value;
    const winMethod = getHandPayload().winMethod;
    const discarderId = winMethod === 'selfdraw' ? null : refs.discarder.value;
    if (!game || !scoring?.valid || !scoring.winnable || !winnerId || (winMethod !== 'selfdraw' && !discarderId)) {
      refs.payoutPreview.hidden = true;
      refs.payoutRows.replaceChildren();
      refs.payoutTotal.textContent = '';
      return;
    }

    const payouts = calculateMcrPayouts(game.players, winnerId, discarderId, winMethod, scoring.grandTotal);
    const winnerPayout = payouts.find((payout) => payout.playerId === winnerId);
    if (!winnerPayout) throw new Error('The selected winner is not in this game.');

    refs.payoutTitle.textContent = `Points paid to ${winnerPayout.playerName}`;
    refs.payoutRows.replaceChildren(...payouts
      .filter((payout) => payout.playerId !== winnerId)
      .map((payout) => {
        const row = document.createElement('div');
        row.className = 'payout-preview__row';
        const player = document.createElement('span');
        player.textContent = payout.playerName;
        const amount = document.createElement('strong');
        amount.textContent = `${Math.abs(payout.delta)} points`;
        row.append(player, amount);
        return row;
      }));
    refs.payoutTotal.textContent = `${signedPoints(winnerPayout.delta)} points`;
    refs.payoutPreview.hidden = false;
  }

  function updateDiscarderOptions() {
    const game = selectedGame();
    const selfDraw = getHandPayload().winMethod === 'selfdraw';
    refs.discarderRow.hidden = selfDraw;
    if (!game) {
      renderPayoutPreview();
      return;
    }

    const currentId = refs.discarder.value;
    const candidates = game.players.filter((player) => !player.isDummy && player.id !== refs.winner.value);
    refs.discarder.replaceChildren(...candidates.map((player) => option(player.id, player.name)));
    if (candidates.some((player) => player.id === currentId)) refs.discarder.value = currentId;
    renderPayoutPreview();
  }

  function renderSelectedGame() {
    const game = selectedGame();
    refs.gameDetails.hidden = !game;
    if (!game) return;

    const humans = game.players.filter((player) => !player.isDummy);
    refs.scores.replaceChildren(...humans.map((player) => {
      const row = document.createElement('div');
      row.className = 'game-score-row';
      const name = document.createElement('span');
      name.textContent = player.name;
      const score = document.createElement('strong');
      score.textContent = String(player.score);
      row.append(name, score);
      return row;
    }));

    const currentWinner = refs.winner.value;
    refs.winner.replaceChildren(...humans.map((player) => option(player.id, player.name)));
    if (humans.some((player) => player.id === currentWinner)) refs.winner.value = currentWinner;
    updateDiscarderOptions();
    refs.showEvents.textContent = `Show scoring events (${game.events?.length || 0})`;
  }

  function renderGames(preferredId = refs.gameSelect.value) {
    const sorted = [...games].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
    refs.gameSelect.replaceChildren(
      ...(sorted.length
        ? sorted.map((game) => option(game.id, `${game.date} · ${game.players.filter((player) => !player.isDummy).map((player) => player.name).join(' / ')}`))
        : [option('', 'No games yet — add one below')]),
    );
    if (sorted.some((game) => game.id === preferredId)) refs.gameSelect.value = preferredId;
    else if (sorted.length) refs.gameSelect.value = sorted[0].id;
    renderSelectedGame();
    renderGamesList();
    if (detailGameId) renderGameDetails(detailGameId);
  }

  function showScorer() {
    refs.gamesScreen.setAttribute('aria-hidden', 'true');
    refs.handScreen.setAttribute('aria-hidden', 'false');
    refs.handStrip.hidden = false;
    refs.clear.hidden = false;
    detailGameId = null;
  }

  function showGameList() {
    detailGameId = null;
    refs.gamesListView.hidden = false;
    refs.gameDetailView.hidden = true;
    renderGamesList();
  }

  function openGames() {
    refs.handScreen.setAttribute('aria-hidden', 'true');
    refs.gamesScreen.setAttribute('aria-hidden', 'false');
    refs.handStrip.hidden = true;
    refs.clear.hidden = true;
    showGameList();
  }

  function renderGamesList() {
    const sorted = [...games].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
    if (!sorted.length) {
      const empty = document.createElement('p');
      empty.className = 'small muted';
      empty.textContent = 'No games have been recorded yet.';
      refs.gamesList.replaceChildren(empty);
      return;
    }

    refs.gamesList.replaceChildren(...sorted.map((game) => {
      const item = document.createElement('article');
      item.className = 'game-list-item';
      const players = game.players.filter((player) => !player.isDummy);
      const openButton = document.createElement('button');
      openButton.className = 'game-list-item__open';
      openButton.type = 'button';
      const title = document.createElement('h3');
      title.textContent = players.map((player) => player.name).join(' / ');
      const meta = document.createElement('p');
      meta.className = 'small muted';
      const eventCount = game.events?.length || 0;
      meta.textContent = `${game.date} · ${game.humanCount} players · ${eventCount} scoring ${eventCount === 1 ? 'event' : 'events'}`;
      const scores = document.createElement('div');
      scores.className = 'game-list-item__scores';
      players.forEach((player) => {
        const score = document.createElement('span');
        score.textContent = `${player.name}: ${player.score}`;
        scores.appendChild(score);
      });
      openButton.append(title, meta, scores);
      openButton.addEventListener('click', () => renderGameDetails(game.id));
      const deleteButton = document.createElement('button');
      deleteButton.className = 'delete-icon';
      deleteButton.type = 'button';
      deleteButton.textContent = '🗑';
      deleteButton.title = 'Delete game';
      deleteButton.setAttribute('aria-label', `Delete game with ${players.map((player) => player.name).join(' and ')}`);
      deleteButton.addEventListener('click', () => requestDeleteConfirmation({
        title: 'Delete this game?',
        message: 'This will permanently delete the game and all of its scoring events from every synchronized device.',
        action: () => deleteGame(game.id),
      }));
      item.append(openButton, deleteButton);
      return item;
    }));
  }

  function renderGameDetails(gameId) {
    const game = games.find((entry) => entry.id === gameId);
    if (!game) return;
    detailGameId = gameId;
    refs.gamesListView.hidden = true;
    refs.gameDetailView.hidden = false;
    const players = game.players.filter((player) => !player.isDummy);
    const events = game.events || [];
    refs.gameDetailTitle.textContent = players.map((player) => player.name).join(' / ');
    refs.gameDetailMeta.textContent = `${game.date} · ${game.humanCount} human players · ${game.startingPoints} starting points per seat`;
    const stats = [
      ['Scoring events', events.length],
      ['Human players', players.length],
      ['Starting points', game.startingPoints],
    ].map(([label, value]) => {
      const stat = document.createElement('div');
      stat.className = 'game-detail-stat';
      const statLabel = document.createElement('span');
      statLabel.textContent = label;
      const statValue = document.createElement('strong');
      statValue.textContent = String(value);
      stat.append(statLabel, statValue);
      return stat;
    });
    refs.gameDetailStats.replaceChildren(...stats);

    refs.gameDetailPlayers.replaceChildren(...players.map((player) => {
      const row = document.createElement('div');
      row.className = 'game-detail-player';
      const values = document.createElement('div');
      values.className = 'game-detail-player__values';
      const name = document.createElement('strong');
      name.textContent = player.name;
      const score = document.createElement('strong');
      score.textContent = String(player.score);
      values.append(name, score);
      const playerEvents = events.filter((entry) => entry.winnerId === player.id);
      const wins = document.createElement('small');
      const netPoints = events.reduce((total, entry) => (
        total + (entry.payouts?.find((payout) => payout.playerId === player.id)?.delta || 0)
      ), 0);
      wins.textContent = `${playerEvents.length} ${playerEvents.length === 1 ? 'win' : 'wins'} · ${signedPoints(netPoints)} points net`;
      row.append(values, wins);
      return row;
    }));
    renderEventCards(refs.gameDetailEvents, game);
  }

  refs.gamesBackToScorer.addEventListener('click', showScorer);
  refs.gameDetailBack.addEventListener('click', showGameList);

  function renderNewGamePlayerFields() {
    const count = Number(refs.playerCount.value);
    const fields = Array.from({ length: count }, (_unused, index) => {
      const row = document.createElement('div');
      row.className = 'field-row';
      const label = document.createElement('label');
      const input = document.createElement('input');
      label.htmlFor = `newGamePlayer${index + 1}`;
      label.textContent = `Player ${index + 1}`;
      input.id = label.htmlFor;
      input.name = 'playerName';
      input.type = 'text';
      input.maxLength = 50;
      input.autocomplete = 'off';
      input.placeholder = `Player ${index + 1} name`;
      input.required = true;
      row.append(label, input);
      return row;
    });
    refs.playerFields.replaceChildren(...fields);
  }

  function showSyncError(error, prefix = 'Game synchronization failed') {
    console.error(`${prefix}:`, error);
    toast(`${prefix}: ${error.message || 'Unknown error'}`, 5000);
  }

  async function synchronize({ notify = true } = {}) {
    if (!gameData) return;
    if (isSyncing) {
      syncRequested = true;
      return syncPromise;
    }

    isSyncing = true;
    refs.sync.disabled = true;
    refs.sync.setAttribute('aria-busy', 'true');
    syncPromise = (async () => {
      do {
        syncRequested = false;
        games = await gameData.synchronize();
        renderGames();
        if (eventsGameId) renderOpenEventHistory(eventsGameId);
      } while (syncRequested);
    })();
    try {
      await syncPromise;
      if (notify) toast('Games synchronized.');
    } catch (error) {
      if (notify) showSyncError(error);
      throw error;
    } finally {
      isSyncing = false;
      syncPromise = null;
      syncRequested = false;
      refs.sync.disabled = false;
      refs.sync.removeAttribute('aria-busy');
    }
  }

  async function finishDeletionSync(description) {
    if (!navigator.onLine) {
      toast(`${description} deleted locally; synchronization is pending.`);
      return;
    }
    try {
      await synchronize({ notify: false });
      toast(`${description} deleted and synchronized.`);
    } catch (error) {
      showSyncError(error, `${description} deleted locally; synchronization is pending`);
    }
  }

  async function deleteGame(gameId) {
    try {
      await gameData.deleteGame(gameId);
      games = await gameData.listGames();
      if (detailGameId === gameId) showGameList();
      renderGames();
      await finishDeletionSync('Game');
    } catch (error) {
      showSyncError(error, 'Could not delete game');
    }
  }

  async function deleteScoringEvent(gameId, eventId) {
    try {
      await gameData.deleteEvent(gameId, eventId);
      games = await gameData.listGames();
      renderGames();
      if (eventsGameId) renderOpenEventHistory(eventsGameId);
      await finishDeletionSync('Scoring event');
    } catch (error) {
      showSyncError(error, 'Could not delete scoring event');
    }
  }

  refs.record.addEventListener('click', () => {
    if (!getScoring()?.winnable) {
      toast('Only a valid hand with at least 8 MCR points can be recorded.');
      return;
    }
    refs.newGameForm.hidden = true;
    renderGames();
    refs.modal.classList.add('open');
  });
  refs.close.addEventListener('click', closeRecordModal);
  refs.backdrop.addEventListener('click', closeRecordModal);
  refs.gameSelect.addEventListener('change', renderSelectedGame);
  refs.winMethod.addEventListener('change', updateDiscarderOptions);
  refs.winner.addEventListener('change', updateDiscarderOptions);
  refs.discarder.addEventListener('change', renderPayoutPreview);
  refs.newGameButton.addEventListener('click', () => {
    refs.newGameForm.hidden = !refs.newGameForm.hidden;
    if (!refs.newGameForm.hidden) {
      refs.gameDate.value = localDateString();
      renderNewGamePlayerFields();
    }
  });
  refs.playerCount.addEventListener('change', renderNewGamePlayerFields);
  refs.newGameForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!gameData) {
      toast('Local game storage is not ready.');
      return;
    }
    const humanCount = Number(refs.playerCount.value);
    const startingPoints = Number(refs.startingPoints.value);
    const names = [...refs.playerFields.querySelectorAll('input[name="playerName"]')]
      .map((input) => input.value.trim());
    if (!Number.isSafeInteger(startingPoints) || Math.abs(startingPoints) > 1_000_000_000) {
      toast('Starting points must be a whole number within the allowed range.');
      return;
    }
    if (names.length !== humanCount || names.some((name) => !name)) {
      toast('Enter a name for each human player.');
      return;
    }

    const id = crypto.randomUUID();
    const players = names.map((name) => ({
      id: crypto.randomUUID(),
      name,
      isDummy: false,
      startingPoints,
      score: startingPoints,
    }));
    if (humanCount === 2) {
      players.push(
        { id: `${id}:dummy:1`, name: 'Dummy 1', isDummy: true, startingPoints, score: startingPoints },
        { id: `${id}:dummy:2`, name: 'Dummy 2', isDummy: true, startingPoints, score: startingPoints },
      );
    }
    const game = {
      id,
      date: refs.gameDate.value,
      humanCount,
      startingPoints,
      players,
      events: [],
      createdAt: new Date().toISOString(),
      synced: false,
    };

    try {
      await gameData.saveGame(game);
      games = await gameData.listGames();
      refs.newGameForm.hidden = true;
      renderGames(id);
      toast('Game created on this device.');
      if (navigator.onLine) synchronize({ notify: false }).catch((error) => {
        showSyncError(error, 'Game saved locally; synchronization is pending');
      });
    } catch (error) {
      showSyncError(error, 'Could not create game');
    }
  });

  refs.recordScore.addEventListener('click', async () => {
    const game = selectedGame();
    const scoring = getScoring();
    const hand = getHandPayload();
    if (!game || !scoring?.valid || !scoring.winnable) {
      toast('Select a game and a valid winning hand.');
      return;
    }
    const winnerId = refs.winner.value;
    const winMethod = hand.winMethod;
    const discarderId = winMethod === 'selfdraw' ? null : refs.discarder.value;
    if (!winnerId || (winMethod !== 'selfdraw' && !discarderId)) {
      toast('Select the winner and discard player.');
      return;
    }

    const payouts = calculateMcrPayouts(game.players, winnerId, discarderId, winMethod, scoring.grandTotal);
    const event = {
      id: crypto.randomUUID(),
      gameId: game.id,
      recordedAt: new Date().toISOString(),
      winMethod,
      winnerId,
      discarderId,
      hand,
      payouts,
      winnerGain: payouts.find((payout) => payout.playerId === winnerId).delta,
      scoring: {
        baseTotal: scoring.baseTotal,
        flowerTotal: scoring.flowerTotal,
        grandTotal: scoring.grandTotal,
        fan: scoring.fan.map(({ no, name, cn, pts, detail }) => ({ no, name, cn, pts, detail })),
      },
    };

    refs.recordScore.disabled = true;
    try {
      await gameData.recordEvent(game.id, event);
      games = await gameData.listGames();
      renderGames(game.id);
      closeRecordModal();
      if (navigator.onLine) {
        try {
          await synchronize({ notify: false });
          toast('Score recorded and synchronized.');
        } catch (error) {
          showSyncError(error, 'Score recorded locally; synchronization is pending');
        }
      } else {
        toast('Score recorded offline; synchronization is pending.');
      }
    } catch (error) {
      showSyncError(error, 'Could not record score');
    } finally {
      refs.recordScore.disabled = false;
    }
  });

  function renderEventCards(container, game) {
    if (!game.events?.length) {
      const empty = document.createElement('p');
      empty.className = 'small muted';
      empty.textContent = 'No scoring events have been recorded for this game.';
      container.replaceChildren(empty);
      return;
    }

    const visiblePlayers = new Map(game.players.filter((player) => !player.isDummy).map((player) => [player.id, player]));
    const cards = [...game.events].reverse().map((entry) => {
      const card = document.createElement('article');
      card.className = 'scoring-event';
      const winner = visiblePlayers.get(entry.winnerId)?.name || 'Unknown player';
      const heading = document.createElement('h3');
      heading.textContent = `${new Date(entry.recordedAt).toLocaleString()} · ${winner} won`;
      const header = document.createElement('div');
      header.className = 'scoring-event__header';
      const deleteButton = document.createElement('button');
      deleteButton.className = 'delete-icon';
      deleteButton.type = 'button';
      deleteButton.textContent = '🗑';
      deleteButton.title = 'Delete scoring event';
      deleteButton.setAttribute('aria-label', `Delete scoring event: ${heading.textContent}`);
      deleteButton.addEventListener('click', () => requestDeleteConfirmation({
        title: 'Delete this scoring event?',
        message: 'Player scores will be recalculated without this event on every synchronized device.',
        action: () => deleteScoringEvent(game.id, entry.id),
      }));
      header.append(heading, deleteButton);
      const summary = document.createElement('p');
      summary.className = 'small';
      const discarder = entry.discarderId ? visiblePlayers.get(entry.discarderId)?.name : null;
      const discardText = discarder ? ` · discarded by ${discarder}` : '';
      summary.textContent = `${entry.winMethod}${discardText} · ${entry.scoring?.grandTotal ?? 0} MCR points`;
      const handDetails = document.createElement('div');
      handDetails.className = 'event-hand';
      const handHeading = document.createElement('p');
      handHeading.className = 'small muted';
      handHeading.textContent = 'Winning hand';
      handDetails.appendChild(handHeading);
      const handGroups = Array.isArray(entry.hand?.groups) && entry.hand.groups.length
        ? [
          ...entry.hand.groups.map((group) => ({
            label: `${group.type}${group.concealed ? ' · concealed' : ' · melded'}`,
            tiles: group.tiles,
          })),
          { label: 'Pair', tiles: entry.hand.pair },
          { label: 'Flowers', tiles: entry.hand.flowers },
        ]
        : [
          { label: 'Melded', tiles: entry.hand?.melded },
          { label: 'Concealed', tiles: entry.hand?.concealed },
          { label: 'Special hand', tiles: entry.hand?.thirteenOrphansTiles || entry.hand?.complexHand?.tiles },
          { label: 'Flowers', tiles: entry.hand?.flowers },
        ];
      handGroups.filter(({ tiles }) => Array.isArray(tiles) && tiles.length).forEach(({ label, tiles }) => {
        const row = document.createElement('div');
        row.className = 'event-hand-group';
        const groupLabel = document.createElement('span');
        groupLabel.className = 'event-hand-label';
        groupLabel.textContent = label;
        const tileList = document.createElement('div');
        tileList.className = 'event-hand-tiles';
        tiles.forEach((tile) => {
          const imageUrl = tileImage(tile);
          if (imageUrl) {
            const image = document.createElement('img');
            image.className = 'tile-chip-img';
            image.src = imageUrl;
            image.alt = tile;
            image.title = tile;
            tileList.appendChild(image);
          } else {
            const text = document.createElement('span');
            text.className = 'event-hand-tile-text';
            text.textContent = tile;
            tileList.appendChild(text);
          }
        });
        row.append(groupLabel, tileList);
        handDetails.appendChild(row);
      });
      const fanList = document.createElement('ul');
      fanList.className = 'event-fans';
      (entry.scoring?.fan || []).forEach((fan) => {
        const item = document.createElement('li');
        item.textContent = `${fan.name}: ${fan.pts}`;
        fanList.appendChild(item);
      });
      const payouts = document.createElement('p');
      payouts.className = 'small';
      payouts.textContent = (entry.payouts || [])
        .filter((payout) => visiblePlayers.has(payout.playerId))
        .map((payout) => `${visiblePlayers.get(payout.playerId).name} ${signedPoints(payout.delta)}`)
        .join(' · ');
      card.append(header, summary, handDetails, fanList, payouts);
      if (game.players.some((player) => player.isDummy)) {
        const note = document.createElement('p');
        note.className = 'small muted';
        note.textContent = 'Hidden dummy-seat payments are included in these scores.';
        card.appendChild(note);
      }
      return card;
    });
    container.replaceChildren(...cards);
  }

  function renderOpenEventHistory(gameId) {
    if (eventsGameId !== gameId || !refs.eventsModal.classList.contains('open')) return;
    const game = games.find((entry) => entry.id === gameId);
    if (!game) {
      closeEventsModal();
      return;
    }
    refs.eventsTitle.textContent = `Scoring events · ${game.date}`;
    renderEventCards(refs.eventsList, game);
  }

  function renderEvents() {
    const game = selectedGame();
    if (!game) return;
    eventsGameId = game.id;
    refs.eventsTitle.textContent = `Scoring events · ${game.date}`;
    renderEventCards(refs.eventsList, game);
    refs.eventsModal.classList.add('open');
  }

  refs.showEvents.addEventListener('click', renderEvents);
  function closeEventsModal() {
    refs.eventsModal.classList.remove('open');
    eventsGameId = null;
  }
  refs.eventsClose.addEventListener('click', closeEventsModal);
  refs.eventsBackdrop.addEventListener('click', closeEventsModal);
  refs.deleteCancel.addEventListener('click', closeDeleteConfirmation);
  refs.deleteBackdrop.addEventListener('click', closeDeleteConfirmation);
  refs.deleteConfirm.addEventListener('click', async () => {
    const action = pendingDeleteAction;
    closeDeleteConfirmation();
    if (action) await action();
  });
  refs.sync.addEventListener('click', () => synchronize().catch(() => {}));

  renderNewGamePlayerFields();
  refs.gameDate.value = localDateString();
  createGameData()
    .then(async (repository) => {
      gameData = repository;
      games = await repository.listGames();
      refs.sync.disabled = false;
      refs.record.disabled = false;
      renderGames();
      if (navigator.onLine) {
        try {
          await synchronize({ notify: false });
          toast('Games synchronized at startup.');
        } catch (error) {
          showSyncError(error, 'Local games are available; startup synchronization failed');
        }
      }
    })
    .catch((error) => {
      gameData = null;
      refs.sync.disabled = true;
      refs.record.disabled = true;
      showSyncError(error, 'Local game storage could not be opened');
    });
  window.addEventListener('online', () => {
    if (gameData && typeof gameData.synchronize === 'function') {
      synchronize({ notify: false }).catch((error) => showSyncError(error, 'Game synchronization failed'));
    }
  });
  return { openGames };
}
