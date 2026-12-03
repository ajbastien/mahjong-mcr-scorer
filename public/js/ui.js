/*
 * ui.js — front-end controller for the MCR Mahjong Scorer PWA.
 *
 * Flow:
 *   1. Entry phase — the player picks tiles in "Melded" or "Concealed" mode.
 *      The hand so far is shown above the tile palette; tapping a chip removes
 *      it. Flowers are picked from the Flowers tab (they are not melded or
 *      concealed).
 *   2. Done — the flat lists are decomposed into sets. Invalid hands show
 *      errors and stay in entry.
 *   3. Result phase — the tile palette is hidden, the "How did you win?"
 *      controls and the score are shown. "Edit tiles" returns to entry.
 */

import { initializeGameTracking } from './game-tracker-ui.js';

export function init({
  scoreHand, decomposeHand, tileDef, tileKey, parseKey,
  SUITS, HONORS, FLOWERS, tileImage, createGameData, calculateMcrPayouts,
}) {
  const $ = (id) => document.getElementById(id);

  // ---------------- State ----------------
  const state = {
    melded: [],      // flat tile keys
    concealed: [],   // flat tile keys
    flowers: [],     // flat flower keys
    mode: 'melded',  // 'melded' | 'concealed'
    phase: 'entry',  // 'entry' | 'result'
    meta: {
      winMethod: 'discard',
      seatWind: 'E',
      prevalentWind: 'E',
      winningTile: null,
      waitingGroupIndex: null,
      waitingTilePos: null,
      waitType: 'auto',
    },
    decomposition: null,
    currentFan: [],
    currentScoring: null,
  };

  // ---------------- Refs ----------------
  const refs = {
    handStripTiles: $('handStripTiles'),
    handStripFlowers: $('handStripFlowers'),
    handStripEmpty: $('handStripEmpty'),

    entryPanel: $('entryPanel'),
    entryPanelTitle: $('entryPanelTitle'),
    entryCurrent: $('entryCurrent'),
    entryTotal: $('entryTotal'),
    entryErrors: $('entryErrors'),
    tileSelect: $('tileSelect'),
    btnEntryDone: $('btnEntryDone'),

    winControls: $('winControls'),
    btnEditTiles: $('btnEditTiles'),
    handReading: $('handReading'),

    resultCard: $('resultCard'),
    btnRecordScore: $('btnRecordScore'),
    fanList: $('fanList'),
    badgeWinnable: $('badgeWinnable'),
    badgeTotal: $('badgeTotal'),
    valBase: $('valBase'),
    valFlowers: $('valFlowers'),
    valMin8: $('valMin8'),

    pickerGrid: $('pickerGrid'),
    pickerHint: $('pickerHint'),

    btnClear: $('btnClear'),
    btnPickWinningTile: $('btnPickWinningTile'),
    winMethod: $('winMethod'),
    seatWind: $('seatWind'),
    prevalentWind: $('prevalentWind'),
    waitType: $('waitType'),

    modalRules: $('modalRules'),
    backdropRules: $('backdropRules'),
    btnCloseRules: $('btnCloseRules'),
    btnCloseRulesBottom: $('btnCloseRulesBottom'),
    btnMenu: $('btnMenu'),
    menuPanel: $('menuPanel'),
    menuGames: $('menuGames'),
    menuRules: $('menuRules'),
    rulesContent: $('rulesContent'),
    toast: $('toast'),

    modalClear: $('modalClear'),
    backdropClear: $('backdropClear'),
    btnClearCancel: $('btnClearCancel'),
    btnClearConfirm: $('btnClearConfirm'),

    modalWinTile: $('modalWinTile'),
    backdropWinTile: $('backdropWinTile'),
    btnCloseWinTile: $('btnCloseWinTile'),
    winTileGrid: $('winTileGrid'),
    winTileHint: $('winTileHint'),
  };
  let openGamesView = () => {};

  const modeRadios = Array.from(document.querySelectorAll('input[name="tileMode"]'));

  // ---------------- Small helpers ----------------
  function keyLabel(key) { return (tileDef(key)?.cn) || key; }
  function keyName(key) { return (tileDef(key)?.name) || key; }
  function isFlowerKey(key) { return parseKey(key).suit === 'f'; }
  function suitColor(suit) {
    if (suit === 'm') return '#cbd5e1';
    if (suit === 'p') return '#fca5a5';
    if (suit === 's') return '#86efac';
    return '#fbbf24';
  }

  function toast(msg, ms = 2200) {
    const t = refs.toast;
    t.textContent = msg;
    t.classList.add('show');
    setTimeout(() => t.classList.remove('show'), ms);
  }

  function chipEl(key, { removable = false, onRemove = null } = {}) {
    const chip = document.createElement(removable ? 'button' : 'span');
    chip.className = 'tile-chip';
    chip.dataset.key = key;
    if (removable) {
      chip.type = 'button';
      chip.classList.add('tile-chip--removable');
      chip.title = 'Tap to remove';
      chip.addEventListener('click', onRemove);
    }
    const imgSrc = tileImage ? tileImage(key) : null;
    if (imgSrc) {
      chip.classList.add('tile-chip--img');
      const img = document.createElement('img');
      img.src = imgSrc;
      img.alt = keyLabel(key);
      img.className = 'tile-chip-img';
      chip.appendChild(img);
    } else {
      chip.style.setProperty('--c', suitColor(parseKey(key).suit));
      chip.textContent = keyLabel(key);
    }
    return chip;
  }

  function tileCount(key) {
    let n = 0;
    for (const t of state.melded) if (t === key) n++;
    for (const t of state.concealed) if (t === key) n++;
    for (const t of state.flowers) if (t === key) n++;
    return n;
  }

  // ---------------- Hand strip (top of app) ----------------
  function renderHandStrip() {
    const hand = [...state.melded, ...state.concealed];
    refs.handStripTiles.innerHTML = '';
    hand.forEach((t) => refs.handStripTiles.appendChild(chipEl(t)));

    refs.handStripFlowers.innerHTML = '';
    state.flowers.forEach((t) => refs.handStripFlowers.appendChild(chipEl(t)));

    refs.handStripEmpty.style.display = (hand.length || state.flowers.length) ? 'none' : 'block';
  }

  // ---------------- Entry panel (current selection) ----------------
  function renderEntryCurrent() {
    refs.entryCurrent.innerHTML = '';

    const addRow = (label, list, listName, extraClass) => {
      const row = document.createElement('div');
      row.className = `entry-row ${extraClass || ''}`;

      const lbl = document.createElement('span');
      lbl.className = 'entry-row__label';
      lbl.textContent = label;
      row.appendChild(lbl);

      const chips = document.createElement('div');
      chips.className = 'entry-row__chips';
      if (list.length === 0) {
        const empty = document.createElement('span');
        empty.className = 'entry-row__empty';
        empty.textContent = 'none yet';
        chips.appendChild(empty);
      }
      list.forEach((key, i) => {
        chips.appendChild(chipEl(key, {
          removable: true,
          onRemove: () => {
            const removed = state[listName][i];
            state[listName].splice(i, 1);
            if (state.phase === 'result') {
              setPhase('entry');
              resetWinningTile();
            }
            afterTilesChanged([removed]);
          },
        }));
      });
      row.appendChild(chips);
      refs.entryCurrent.appendChild(row);
    };

    addRow('Melded', state.melded, 'melded', 'entry-row--melded');
    addRow('Concealed', state.concealed, 'concealed', 'entry-row--concealed');
    addRow('Flowers', state.flowers, 'flowers', 'entry-row--flowers');
  }

  function renderEntryTotal() {
    const sets = state.melded.length + state.concealed.length;
    const parts = [`${sets} tile${sets === 1 ? '' : 's'}`];
    if (state.flowers.length) parts.push(`${state.flowers.length} flower${state.flowers.length === 1 ? '' : 's'}`);
    refs.entryTotal.textContent = parts.join(' · ');
  }

  function showEntryErrors(errors) {
    if (!errors || errors.length === 0) {
      refs.entryErrors.style.display = 'none';
      refs.entryErrors.innerHTML = '';
      return;
    }
    refs.entryErrors.innerHTML = errors.map((e) => `<div>${e}</div>`).join('');
    refs.entryErrors.style.display = '';
  }

  // ---------------- Tile palette ----------------
  const tabs = Array.from(document.querySelectorAll('#tileSelect .picker-tabs .tab'));
  let activeTab = 'suits';

  tabs.forEach((t) => {
    t.addEventListener('click', () => {
      activeTab = t.dataset.tab;
      renderPicker();
    });
  });

  function paletteItems() {
    if (activeTab === 'suits') {
      return SUITS.flatMap((s) => [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => tileKey(s.id, n)));
    }
    if (activeTab === 'honors') {
      return HONORS.map((h) => tileKey('h', null, h.id));
    }
    return FLOWERS.map((f) => tileKey('f', null, f.id));
  }

  function renderPicker() {
    tabs.forEach((t) => t.classList.toggle('tab--active', t.dataset.tab === activeTab));
    refs.pickerGrid.innerHTML = '';

    if (activeTab === 'flowers') {
      refs.pickerHint.textContent = `Flowers are never melded or concealed. Tap to add/remove — ${state.flowers.length}/8 selected.`;
    } else if (state.mode === 'melded') {
      refs.pickerHint.textContent = 'Adding to MELDED tiles. Tap a tile; tap a chip above to remove it.';
    } else {
      refs.pickerHint.textContent = 'Adding to CONCEALED tiles. Tap a tile; tap a chip above to remove it.';
    }

    for (const key of paletteItems()) {
      const flower = isFlowerKey(key);
      const used = tileCount(key);
      const max = flower ? 1 : 4;
      const disabled = used >= max;

      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'picker-tile';
      b.dataset.key = key;
      b.style.cssText = 'aspect-ratio:unset; padding:4px; min-height:0; position:relative;';
      b.disabled = disabled;
      if (disabled) b.classList.add('picker-tile--used');

      const imgSrc = tileImage ? tileImage(key) : null;
      if (imgSrc) {
        b.innerHTML = `<img src="${imgSrc}" alt="${keyName(key)}" class="tile-img" loading="lazy">`;
        b.title = keyName(key);
      } else {
        b.innerHTML = `<span class="picker-tile__big" style="color:${suitColor(parseKey(key).suit)}">${keyLabel(key)}</span>
                       <span class="picker-tile__small">${keyName(key)}</span>`;
      }

      if (used > 0) {
        const badge = document.createElement('span');
        badge.className = 'picker-tile__count';
        badge.textContent = used;
        b.appendChild(badge);
        b.classList.add('picker-tile--selected');
      }

      b.addEventListener('click', () => addTile(key));
      refs.pickerGrid.appendChild(b);
    }
  }

  function addTile(key) {
    if (state.phase !== 'entry') return;

    if (isFlowerKey(key)) {
      const idx = state.flowers.indexOf(key);
      if (idx >= 0) state.flowers.splice(idx, 1);
      else {
        if (state.flowers.length >= 8) { toast('Maximum 8 flowers'); return; }
        state.flowers.push(key);
      }
    } else {
      if (tileCount(key) >= 4) { toast('Already 4 copies of this tile'); return; }
      state[state.mode].push(key);
    }
    afterTilesChanged([key]);
  }

  function afterTilesChanged(changedKeys) {
    // Adding/removing a tile must not throw the user back to the top of the
    // palette (or the page) on a phone. Update only the affected palette tiles
    // instead of rebuilding the whole grid, and keep scroll positions anchored.
    const main = document.getElementById('main');
    const scroller = document.scrollingElement || document.documentElement;
    const mainScroll = main ? main.scrollTop : 0;
    const pageScroll = window.scrollY || scroller.scrollTop || 0;
    const paletteTop = refs.tileSelect.getBoundingClientRect().top;
    const paletteScroll = refs.pickerGrid.scrollTop;

    showEntryErrors([]);
    renderEntryCurrent();
    renderEntryTotal();
    renderHandStrip();

    if (Array.isArray(changedKeys) && changedKeys.length) {
      changedKeys.forEach(updatePaletteTile);
    } else {
      renderPicker();
    }

    // Force layout so the offsets/heights below reflect the new DOM.
    void refs.pickerGrid.offsetHeight;
    const newPaletteTop = refs.tileSelect.getBoundingClientRect().top;
    const delta = newPaletteTop - paletteTop;
    refs.pickerGrid.scrollTop = paletteScroll;
    // Only one of these is the real scroller; adjusting both would double-shift.
    const bodyScrolls = scroller.scrollHeight > scroller.clientHeight + 1;
    if (bodyScrolls) window.scrollTo(0, pageScroll + delta);
    else if (main) main.scrollTop = mainScroll + delta;
  }

  function updatePaletteTile(key) {
    const used = tileCount(key);
    const max = isFlowerKey(key) ? 1 : 4;
    const disabled = used >= max;
    refs.pickerGrid.querySelectorAll(`.picker-tile[data-key="${key}"]`).forEach((b) => {
      let badge = b.querySelector('.picker-tile__count');
      if (used > 0) {
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'picker-tile__count';
          b.appendChild(badge);
        }
        badge.textContent = used;
        b.classList.add('picker-tile--selected');
      } else {
        if (badge) badge.remove();
        b.classList.remove('picker-tile--selected');
      }
      b.disabled = disabled;
      b.classList.toggle('picker-tile--used', disabled);
    });
  }

  // ---------------- Phase switching ----------------
  function setPhase(phase) {
    state.phase = phase;
    const result = phase === 'result';
    refs.tileSelect.style.display = result ? 'none' : 'block';
    refs.winControls.style.display = result ? 'block' : 'none';
    refs.btnEntryDone.style.display = result ? 'none' : 'inline-flex';
    refs.entryPanelTitle.textContent = result ? 'Your hand' : 'Add tiles';
    modeRadios.forEach((r) => { r.closest('.mode-toggle').style.display = result ? 'none' : 'flex'; });
    if (!result) {
      refs.resultCard.style.display = 'none';
      state.decomposition = null;
    }
  }

  function resetWinningTile() {
    state.meta.winningTile = null;
    state.meta.waitingGroupIndex = null;
    state.meta.waitingTilePos = null;
    refs.btnPickWinningTile.textContent = 'Pick tile';
    refs.btnPickWinningTile.classList.remove('tile-pill--selected');
  }

  // ---------------- Done / validate ----------------
  function handleDone() {
    const payload = buildPayload();
    const result = scoreHand(payload);

    if (!result.valid) {
      showEntryErrors(result.errors || ['Hand is not a valid MCR structure.']);
      return;
    }

    showEntryErrors([]);
    state.decomposition = result.decomposition || null;
    resetWinningTile();
    setPhase('result');
    renderResult(result);
    refs.winControls.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  refs.btnEntryDone.addEventListener('click', handleDone);

  refs.btnEditTiles.addEventListener('click', () => {
    setPhase('entry');
    resetWinningTile();
    renderPicker();
  });

  // ---------------- Mode radios ----------------
  modeRadios.forEach((r) => {
    r.addEventListener('change', () => {
      if (!r.checked) return;
      state.mode = r.value;
      renderPicker();
    });
  });

  // ---------------- Meta controls ----------------
  refs.winMethod.addEventListener('change', (e) => {
    state.meta.winMethod = e.target.value;
    computeScore();
  });
  refs.seatWind.addEventListener('change', (e) => { state.meta.seatWind = e.target.value || null; computeScore(); });
  refs.prevalentWind.addEventListener('change', (e) => { state.meta.prevalentWind = e.target.value || null; computeScore(); });
  refs.waitType.addEventListener('change', (e) => { state.meta.waitType = e.target.value; computeScore(); });

  // ---------------- Winning tile picker ----------------
  function openWinTilePicker() {
    const grid = refs.winTileGrid;
    grid.innerHTML = '';
    grid.style.display = 'block';
    grid.style.padding = '10px 14px';

    const d = state.decomposition;
    if (!d) {
      refs.winTileHint.textContent = 'Press Done first so the hand can be read.';
      refs.modalWinTile.classList.add('open');
      return;
    }
    refs.winTileHint.textContent = 'Tap the exact tile that completed your hand. Chows are shown separately so you can pick the right position.';

    const makeTileBtn = (key, groupIndex, tilePos) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'picker-tile';
      b.dataset.key = key;
      b.style.cssText = 'aspect-ratio:unset; padding:4px; min-height:0; position:relative;';
      const isSelected = state.meta.winningTile === key
        && state.meta.waitingGroupIndex === groupIndex
        && state.meta.waitingTilePos === tilePos;
      if (isSelected) b.style.borderColor = 'var(--accent)';
      const imgSrc = tileImage ? tileImage(key) : null;
      if (imgSrc) {
        b.innerHTML = `<img src="${imgSrc}" alt="${keyLabel(key)}" class="tile-img" loading="lazy">`;
      } else {
        const p = parseKey(key);
        b.innerHTML = `<span class="picker-tile__big" style="color:${suitColor(p.suit)}">${keyLabel(key)}</span>`;
      }
      b.addEventListener('click', () => {
        state.meta.winningTile = key;
        state.meta.waitingGroupIndex = groupIndex;
        state.meta.waitingTilePos = tilePos;
        const img = tileImage ? tileImage(key) : null;
        if (img) {
          refs.btnPickWinningTile.innerHTML = `<img src="${img}" alt="${keyLabel(key)}" style="width:28px;height:38px;object-fit:contain;border-radius:3px;vertical-align:middle">`;
        } else {
          refs.btnPickWinningTile.textContent = keyLabel(key);
        }
        refs.btnPickWinningTile.classList.add('tile-pill--selected');
        closeWinTilePicker();
        computeScore();
        toast('Winning tile set');
      });
      return b;
    };

    const addSection = (label, tiles, groupIndex) => {
      if (!tiles || tiles.length === 0) return;
      const section = document.createElement('div');
      section.style.cssText = 'margin-bottom:12px;';
      const hdr = document.createElement('div');
      hdr.style.cssText = 'font-size:12px;color:var(--muted);font-weight:700;margin-bottom:6px;text-transform:uppercase;letter-spacing:0.3px';
      hdr.textContent = label;
      section.appendChild(hdr);
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;';
      tiles.forEach((t, i) => row.appendChild(makeTileBtn(t, groupIndex, i)));
      section.appendChild(row);
      grid.appendChild(section);
    };

    if (d.thirteenOrphansTiles) {
      addSection('THIRTEEN ORPHANS — pick winning tile', d.thirteenOrphansTiles, 'thirteenOrphans');
    } else {
      if (d.complexHand?.tiles?.length) {
        addSection(`${d.complexHand.name || 'SPECIAL HAND'} — pick winning tile`, d.complexHand.tiles, 'complexHand');
      }
      (d.groups || []).forEach((g, gi) => {
        const label = g.type === 'pair'
          ? `PAIR — pick winning tile`
          : `${g.type.toUpperCase()} ${g.tiles.join('-')} (${g.concealed ? 'concealed' : 'melded'}) — pick winning tile`;
        addSection(label, g.tiles, gi);
      });
      if (d.pair) addSection('PAIR — pick winning tile', d.pair, 'pair');
    }

    refs.modalWinTile.classList.add('open');
  }

  function closeWinTilePicker() {
    refs.modalWinTile.classList.remove('open');
    refs.winTileGrid.style.display = '';
    refs.winTileGrid.style.padding = '';
  }

  refs.btnPickWinningTile.addEventListener('click', openWinTilePicker);
  refs.btnCloseWinTile.addEventListener('click', closeWinTilePicker);
  refs.backdropWinTile.addEventListener('click', closeWinTilePicker);

  // ---------------- Scoring ----------------
  function buildPayload() {
    return {
      melded: state.melded.slice(),
      concealed: state.concealed.slice(),
      flowers: state.flowers.slice(),
      winMethod: state.meta.winMethod,
      seatWind: state.meta.seatWind,
      prevalentWind: state.meta.prevalentWind,
      winningTile: state.meta.winningTile,
      winningTileGroup: state.meta.waitingGroupIndex,
      winningTilePos: state.meta.waitingTilePos,
      waitType: state.meta.waitType,
    };
  }

  function computeScore() {
    if (state.phase !== 'result') return;
    const result = scoreHand(buildPayload());
    if (result.valid && result.decomposition) state.decomposition = result.decomposition;
    renderResult(result);
  }

  function renderHandReading(decomp) {
    refs.handReading.innerHTML = '';
    if (!decomp) {
      refs.handReading.style.display = 'none';
      return;
    }
    refs.handReading.style.display = 'block';

    const addLine = (label, tiles, refFor) => {
      if (!tiles || tiles.length === 0) return;
      const row = document.createElement('div');
      row.className = 'reading-row';
      const lbl = document.createElement('span');
      lbl.className = 'reading-row__label';
      lbl.textContent = label;
      row.appendChild(lbl);
      const chips = document.createElement('div');
      chips.className = 'reading-row__chips';
      tiles.forEach((t, i) => {
        const chip = chipEl(t);
        const ref = refFor ? refFor(i) : null;
        if (ref) chip.dataset.ref = ref;
        chips.appendChild(chip);
      });
      row.appendChild(chips);
      refs.handReading.appendChild(row);
    };

    if (decomp.thirteenOrphansTiles) {
      addLine('Thirteen Orphans', decomp.thirteenOrphansTiles, (i) => `x${i}`);
    } else {
      if (decomp.complexHand?.tiles?.length) {
        addLine(decomp.complexHand.name || 'Special-hand tiles', decomp.complexHand.tiles, (i) => `x${i}`);
      }
      (decomp.groups || []).forEach((g, gi) => {
        const name = g.type === 'pair' ? 'Pair' : g.type.charAt(0).toUpperCase() + g.type.slice(1);
        addLine(
          `${name}${g.type === 'pair' ? '' : (g.concealed ? ' · concealed' : ' · melded')}`,
          g.tiles,
          (ti) => `g${gi}t${ti}`,
        );
      });
      if (decomp.pair) addLine('Pair', decomp.pair, (ti) => `p${ti}`);
    }
    addLine('Flowers', state.flowers, (i) => `f${i}`);
  }

  function renderResult(result) {
    state.currentScoring = result;
    refs.btnRecordScore.style.display = result.valid && result.winnable ? 'block' : 'none';
    if (!result.valid) {
      refs.resultCard.style.display = 'block';
      refs.badgeWinnable.textContent = 'Invalid hand';
      refs.badgeWinnable.className = 'badge badge--invalid';
      refs.badgeTotal.textContent = '—';
      refs.badgeTotal.className = 'badge';
      refs.fanList.innerHTML = `<div class="small muted">${(result.errors || []).join('; ')}</div>`;
      refs.valBase.textContent = '—';
      refs.valFlowers.textContent = '—';
      refs.valMin8.style.display = 'none';
      refs.handReading.style.display = 'none';
      state.currentFan = [];
      return;
    }

    refs.resultCard.style.display = 'block';
    renderHandReading(result.decomposition || state.decomposition);
    state.currentFan = result.fan;

    refs.badgeWinnable.textContent = result.winnable ? '✓ Valid MCR hand (8+ pts)' : '✗ Below 8 points — cannot win';
    refs.badgeWinnable.className = result.winnable ? 'badge' : 'badge badge--invalid';
    refs.badgeTotal.textContent = `${result.grandTotal} points`;
    refs.badgeTotal.className = `badge ${result.winnable ? 'badge--total' : 'badge--invalid'}`;

    refs.fanList.innerHTML = result.fan.map((f) => `
      <div class="fan-item" data-fan-no="${f.no}" role="button" tabindex="0" aria-pressed="false" title="Tap to highlight the tiles that produced this">
        <div>
          <div class="fan-item__name">${f.name} <span class="fan-item__cn">(${f.cn})</span></div>
          <div class="fan-item__detail">${f.detail} — ${f.pts} pt${f.pts !== 1 ? 's' : ''}</div>
        </div>
        <div class="fan-item__pts">${f.pts}</div>
      </div>
    `).join('') || '<div class="small muted">No scoring elements</div>';

    refs.valBase.textContent = result.baseTotal;
    refs.valFlowers.textContent = result.flowerTotal;
    refs.valMin8.style.display = result.winnable ? 'none' : 'block';
  }

  // ---------------- Fan -> tile highlighting ----------------
  function clearFanHighlight() {
    refs.fanList.querySelectorAll('.fan-item--active').forEach((el) => {
      el.classList.remove('fan-item--active');
      el.setAttribute('aria-pressed', 'false');
    });
    refs.handReading.querySelectorAll('.tile-chip--highlight, .tile-chip--dim').forEach((el) => {
      el.classList.remove('tile-chip--highlight', 'tile-chip--dim');
    });
  }

  function toggleFanHighlight(no) {
    const item = refs.fanList.querySelector(`.fan-item[data-fan-no="${no}"]`);
    const wasActive = item ? item.classList.contains('fan-item--active') : false;
    clearFanHighlight();
    if (!item || wasActive) return;

    const fan = state.currentFan.find((f) => f.no === no);
    const keys = new Set(fan && Array.isArray(fan.tiles) ? fan.tiles : []);
    const refSet = fan && Array.isArray(fan.tileRefs) ? new Set(fan.tileRefs) : null;
    item.classList.add('fan-item--active');
    item.setAttribute('aria-pressed', 'true');

    refs.handReading.querySelectorAll('.tile-chip').forEach((chip) => {
      const hit = refSet ? refSet.has(chip.dataset.ref) : keys.has(chip.dataset.key);
      if (hit) chip.classList.add('tile-chip--highlight');
      else chip.classList.add('tile-chip--dim');
    });
  }

  refs.fanList.addEventListener('click', (e) => {
    const item = e.target.closest('.fan-item');
    if (item) toggleFanHighlight(Number(item.dataset.fanNo));
  });
  refs.fanList.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const item = e.target.closest('.fan-item');
    if (!item) return;
    e.preventDefault();
    toggleFanHighlight(Number(item.dataset.fanNo));
  });

  // ---------------- Clear ----------------
  function openClearModal() { refs.modalClear.classList.add('open'); }
  function closeClearModal() { refs.modalClear.classList.remove('open'); }

  refs.btnClear.addEventListener('click', openClearModal);
  refs.btnClearCancel.addEventListener('click', closeClearModal);
  refs.backdropClear.addEventListener('click', closeClearModal);
  refs.btnClearConfirm.addEventListener('click', () => {
    state.melded = [];
    state.concealed = [];
    state.flowers = [];
    state.mode = 'melded';
    modeRadios.forEach((r) => { r.checked = r.value === 'melded'; });
    resetWinningTile();
    refs.winMethod.value = 'discard';
    refs.seatWind.value = 'E';
    refs.prevalentWind.value = 'E';
    refs.waitType.value = 'auto';
    state.meta.winMethod = 'discard';
    state.meta.seatWind = 'E';
    state.meta.prevalentWind = 'E';
    state.meta.waitType = 'auto';
    state.decomposition = null;
    showEntryErrors([]);
    setPhase('entry');
    renderEntryCurrent();
    renderEntryTotal();
    renderHandStrip();
    renderPicker();
    closeClearModal();
    toast('Hand cleared');
  });

  // ---------------- Hamburger menu ----------------
  function openMenu() {
    refs.menuPanel.hidden = false;
    refs.btnMenu.setAttribute('aria-expanded', 'true');
  }
  function closeMenu() {
    refs.menuPanel.hidden = true;
    refs.btnMenu.setAttribute('aria-expanded', 'false');
  }
  function toggleMenu() {
    if (refs.menuPanel.hidden) openMenu();
    else closeMenu();
  }

  refs.btnMenu.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleMenu();
  });
  refs.menuRules.addEventListener('click', () => {
    closeMenu();
    openRules();
  });
  refs.menuGames.addEventListener('click', () => {
    closeMenu();
    openGamesView();
  });
  document.addEventListener('click', (e) => {
    if (refs.menuPanel.hidden) return;
    if (refs.menuPanel.contains(e.target) || refs.btnMenu.contains(e.target)) return;
    closeMenu();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !refs.menuPanel.hidden) closeMenu();
  });

  refs.btnCloseRules.addEventListener('click', closeRules);
  refs.backdropRules.addEventListener('click', closeRules);
  refs.btnCloseRulesBottom.addEventListener('click', closeRules);

  function openRules() {
    closeMenu();
    fetch('/rules-coverage.html')
      .then((r) => (r.ok ? r.text() : null))
      .then((html) => {
        refs.rulesContent.innerHTML = html || '<p>Rules coverage page not found.</p>';
      })
      .catch(() => { refs.rulesContent.innerHTML = '<p>Unable to load rules coverage.</p>'; });
    refs.modalRules.classList.add('open');
  }
  function closeRules() { refs.modalRules.classList.remove('open'); }

  // ---------------- Service worker ----------------
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data?.type === 'OFFLINE_CACHE_READY') {
        toast('Core offline cache is ready', 4000);
      }
    });

    navigator.serviceWorker.register('/sw.js').catch((error) => {
      console.error('Service worker registration failed:', error);
      toast('Offline support could not be enabled. Reload while online to try again.', 5000);
    });
  }

  // ---------------- Boot ----------------
  setPhase('entry');
  renderEntryCurrent();
  renderEntryTotal();
  renderHandStrip();
  renderPicker();
  const gameTracking = initializeGameTracking({
    createGameData,
    calculateMcrPayouts,
    tileImage,
    getHandPayload: buildPayload,
    getScoring: () => state.currentScoring,
    toast,
  });
  openGamesView = gameTracking.openGames;
}
