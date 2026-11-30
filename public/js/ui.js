/*
 * ui.js — front-end controller for the MCR Mahjong Scorer PWA.
 * Manages: hand entry, graphical tile picker, scoring calls, results rendering.
 */

export function init({ scoreHand, TILE_DEFS, tileDef, tileKey, parseKey, SUITS, HONORS, FLOWERS, tileImage }) {
  const $ = (id) => document.getElementById(id);

  // ---------------- State ----------------
  const state = {
    groups: [],   // {type:'chow'|'pung'|'kong', concealed:boolean, tiles:[key,...]}
    pair: null,   // [key, key] | null
    flowers: [],  // [key,...]
    meta: {
      winMethod: 'discard',
      seatWind: 'E',
      prevalentWind: 'E',
      waitingTile: null,   // key
      waitingGroupIndex: null, // index in state.groups, or 'pair'
      waitingTilePos: null,
      waitType: 'auto',
    },
    editingEntryId: null,  // {type, localId, tiles, concealed} being edited in picker
  };

  // ---------------- Refs ----------------
  const refs = {
    entries: $('entries'),
    handStripTiles: $('handStripTiles'),
    handStripFlowers: $('handStripFlowers'),
    handStripEmpty: $('handStripEmpty'),
    resultCard: $('resultCard'),
    fanList: $('fanList'),
    badgeWinnable: $('badgeWinnable'),
    badgeTotal: $('badgeTotal'),
    valBase: $('valBase'),
    valFlowers: $('valFlowers'),
    valMin8: $('valMin8'),
    screenHand: $('screenHand'),
    screenPicker: $('screenPicker'),
    pickerTitle: $('pickerTitle'),
    pickerSub: $('pickerSub'),
    pickerGrid: $('pickerGrid'),
    pickerHint: $('pickerHint'),
    btnBackToHand: $('btnBackToHand'),
    btnPickerDone: $('btnPickerDone'),
    btnPickerDoneFooter: $('btnPickerDoneFooter'),
    pickerFooter: $('pickerFooter'),
    btnAddPungConcealed: $('btnAddPungConcealed'),
    btnAddPungMelded: $('btnAddPungMelded'),
    btnAddKongConcealed: $('btnAddKongConcealed'),
    btnAddKongMelded: $('btnAddKongMelded'),
    btnAddChowConcealed: $('btnAddChowConcealed'),
    btnAddChowMelded: $('btnAddChowMelded'),
    btnAddPair: $('btnAddPair'),
    btnAddFlower: $('btnAddFlower'),
    btnClear: $('btnClear'),
    btnPickWinningTile: $('btnPickWinningTile'),
    winMethod: $('winMethod'),
    seatWind: $('seatWind'),
    prevalentWind: $('prevalentWind'),
    waitType: $('waitType'),
    rowSeatPrev: $('rowSeatPrev'),
    rowWait: $('rowWait'),
    rowWinningTile: $('rowWinningTile'),
    modalRules: $('modalRules'),
    backdropRules: $('backdropRules'),
    btnCloseRules: $('btnCloseRules'),
    btnCloseRulesBottom: $('btnCloseRulesBottom'),
    navScore: $('navScore'),
    navRules: $('navRules'),
    rulesContent: $('rulesContent'),
    toast: $('toast'),
    // winning tile modal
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

  // ---------------- Helpers ----------------
  function keyLabel(key) { return tileDef(key).cn || key; }
  function keyName(key) { return tileDef(key).name || key; }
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

  function navigate(screen) {
    // Move focus out of any screen we're about to hide to avoid aria-hidden focus warning
    if (screen === 'hand' && refs.screenPicker.contains(document.activeElement)) {
      document.activeElement.blur();
    }
    if (screen === 'picker' && refs.screenHand.contains(document.activeElement)) {
      document.activeElement.blur();
    }

    refs.screenHand.setAttribute('aria-hidden', screen !== 'hand');
    refs.screenPicker.setAttribute('aria-hidden', screen !== 'picker');
    refs.screenHand.style.display = screen === 'hand' ? 'block' : 'none';
    refs.screenPicker.style.display = screen === 'picker' ? 'flex' : 'none';
    if (screen === 'picker') renderPicker();
  }

  // ---------------- Rendering ----------------
  function renderHandStrip() {
    const tiles = [];
    for (const g of state.groups) tiles.push(...g.tiles);
    if (state.pair) tiles.push(...state.pair);

    refs.handStripTiles.innerHTML = tiles.map(t => {
      const imgSrc = tileImage ? tileImage(t) : null;
      const label = keyLabel(t);
      if (imgSrc) {
        return `<span class="tile-chip tile-chip--img"><img src="${imgSrc}" alt="${label}" class="tile-chip-img"></span>`;
      }
      return `<span class="tile-chip" style="--c:${suitColor(parseKey(t).suit)}">${label}</span>`;
    }).join('') || '';

    refs.handStripFlowers.innerHTML = state.flowers.map(f => {
      const imgSrc = tileImage ? tileImage(f) : null;
      const label = keyLabel(f);
      if (imgSrc) {
        return `<span class="tile-chip tile-chip--img"><img src="${imgSrc}" alt="${label}" class="tile-chip-img"></span>`;
      }
      return `<span class="tile-chip" style="background:#34d399;color:#064e3b">${label}</span>`;
    }).join('') || '';

    refs.handStripEmpty.style.display = (tiles.length || state.flowers.length) ? 'none' : 'block';
  }

  function entryBadge(type, concealed) {
    const map = { chow: 'CHOW', pung: 'PUNG', kong: 'KONG', pair: 'PAIR', flower: 'FLOWER' };
    let label = map[type] || type;
    if (type !== 'pair' && type !== 'flower') label += concealed ? ' • concealed' : ' • melded';
    return label;
  }
  function entryClass(type) { return `entry--${type}`; }

  function renderEntries() {
    refs.entries.innerHTML = '';
    let idx = 0;
    for (const g of state.groups) {
      refs.entries.appendChild(makeEntryEl(idx++, g.type, g.tiles, g.concealed));
    }
    if (state.pair) {
      refs.entries.appendChild(makeEntryEl(idx++, 'pair', state.pair, true));
    }
    for (let i = 0; i < state.flowers.length; i++) {
      refs.entries.appendChild(makeEntryEl(idx++, 'flower', [state.flowers[i]], true));
    }
    renderHandStrip();
  }

  function makeEntryEl(localId, type, tiles, concealed) {
    const el = document.createElement('div');
    el.className = `entry ${entryClass(type)}`;
    el.dataset.localId = localId;

    const badge = document.createElement('span');
    badge.className = 'entry__badge';
    badge.textContent = entryBadge(type, concealed);
    el.appendChild(badge);

    const tilesWrap = document.createElement('div');
    tilesWrap.className = 'entry__tiles';
    tiles.forEach(t => {
      const chip = document.createElement('span');
      chip.className = 'tile-chip';
      const imgSrc = tileImage ? tileImage(t) : null;
      if (imgSrc) {
        chip.classList.add('tile-chip--img');
        chip.innerHTML = `<img src="${imgSrc}" alt="${keyLabel(t)}" class="tile-chip-img">`;
      } else {
        chip.style.setProperty('--c', suitColor(parseKey(t).suit));
        chip.textContent = keyLabel(t);
      }
      tilesWrap.appendChild(chip);
    });
    el.appendChild(tilesWrap);

    const remove = document.createElement('button');
    remove.className = 'entry__remove';
    remove.setAttribute('aria-label', `Remove ${type}`);
    remove.innerHTML = '&times;';
    remove.addEventListener('click', () => {
      if (type === 'flower') {
        const pairOffset = state.pair ? 1 : 0;
        state.flowers.splice(localId - state.groups.length - pairOffset, 1);
      } else if (type === 'pair') {
        state.pair = null;
      } else {
        state.groups.splice(localId, 1);
      }
      renderEntries();
      computeScore();
    });
    el.appendChild(remove);

    const edit = document.createElement('button');
    edit.className = 'entry__remove';
    edit.innerHTML = '&#9998;';
    edit.setAttribute('aria-label', `Edit ${type}`);
    edit.addEventListener('click', () => {
      state.editingEntryId = { type, localId, tiles: [...tiles], concealed };
      navigate('picker');
    });
    el.appendChild(edit);

    return el;
  }

  // ---------------- Picker ----------------
  const tabs = Array.from(document.querySelectorAll('.picker-tabs .tab'));
  let activeTab = 'suits';

  tabs.forEach(t => {
    t.addEventListener('click', () => {
      activeTab = t.dataset.tab;
      renderPicker();
    });
  });

  function renderPicker() {
    tabs.forEach(t => {
      t.classList.toggle('tab--active', t.dataset.tab === activeTab);
    });
    refs.pickerGrid.innerHTML = '';

    const e = state.editingEntryId;
    const isFlowerMulti = e && e.type === 'flower-multi';
    refs.btnPickerDone.style.display = isFlowerMulti ? 'inline-block' : 'none';
    refs.pickerFooter.style.display = isFlowerMulti ? 'block' : 'none';

    if (e && e.type === 'chow') {
      refs.pickerTitle.textContent = 'Pick chow start';
      refs.pickerSub.textContent = 'Tap the lowest number tile (1-7) of the sequence';
    } else if (e && e.type === 'pair') {
      refs.pickerTitle.textContent = 'Pick pair tile';
      refs.pickerSub.textContent = 'Tap the tile to make a pair';
    } else if (e && e.type === 'flower' || e && e.type === 'flower-multi') {
      refs.pickerTitle.textContent = 'Pick flowers';
      refs.pickerSub.textContent = 'Tap to select/deselect, then Done';
    } else {
      refs.pickerTitle.textContent = 'Pick a tile';
      refs.pickerSub.textContent = 'Tap a tile to add it';
    }

    let items;
    if (activeTab === 'suits') {
      items = SUITS.flatMap(s => [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => ({ key: tileKey(s.id, n), suit: s.id, num: n })));
    } else if (activeTab === 'honors') {
      items = HONORS.map(h => ({ key: tileKey('h', null, h.id), suit: 'h', id: h.id }));
    } else {
      items = FLOWERS.map(f => ({ key: tileKey('f', null, f.id), suit: 'f', id: f.id }));
    }

    if (!items || items.length === 0) {
      refs.pickerHint.textContent = 'No tiles available for this category.';
      return;
    }

    // Category-specific hint
    if (activeTab === 'suits') {
      if (e && e.type === 'chow') {
        refs.pickerHint.textContent = 'Chow: pick the FIRST (lowest) tile of the sequence (1-7). Example: tap 3 to get 3-4-5.';
      } else if (e && e.type === 'pair') {
        refs.pickerHint.textContent = 'Tap the pair tile.';
      } else {
        refs.pickerHint.textContent = 'Tap a tile to fill the set.';
      }
    } else if (activeTab === 'honors') {
      refs.pickerHint.textContent = 'Tap a wind or dragon tile.';
    } else {
      refs.pickerHint.textContent = isFlowerMulti
        ? `Tap flowers to select/deselect (up to 8). Selected: ${state.flowers.length}. Press Done when finished.`
        : 'Tap a flower or season.';
    }

    items.forEach(it => {
      const b = document.createElement('button');
      b.className = 'picker-tile';
      b.style.cssText = 'aspect-ratio:unset; padding:4px; min-height:0;';
      const imgSrc = tileImage ? tileImage(it.key) : null;
      const label = keyLabel(it.key);
      const name = keyName(it.key);
      const isSelectedFlower = isFlowerMulti && state.flowers.includes(it.key);
      if (isSelectedFlower) {
        b.style.borderColor = 'var(--accent)';
        b.style.boxShadow = '0 0 0 3px rgba(124,58,237,0.35)';
      }
      if (imgSrc) {
        b.innerHTML = `<img src="${imgSrc}" alt="${name}" class="tile-img" loading="lazy">`;
        b.title = name;
      } else {
        const d = parseKey(it.key);
        b.innerHTML = `<span class="picker-tile__big" style="color:${suitColor(d.suit)}">${label}</span>
                       <span class="picker-tile__small">${name}</span>`;
      }
      b.addEventListener('click', () => pickTile(it.key));
      refs.pickerGrid.appendChild(b);
    });
  }

  function pickTile(key) {
    const e = state.editingEntryId;
    if (!e) { toast('Nothing selected to edit'); return; }

    // Copy limits: max 4 of any suit/honor tile, flowers unique
    const allTiles = [];
    for (const g of state.groups) allTiles.push(...g.tiles);
    if (state.pair) allTiles.push(...state.pair);
    allTiles.push(...state.flowers);

    const same = allTiles.filter(t => t === key).length;
    if (!parseKey(key).suit.startsWith('f') && same >= 4) {
      toast('Already 4 copies of this tile'); return;
    }
    if (parseKey(key).suit.startsWith('f') && same >= 1) { toast('Flower already used'); return; }

    // Apply the picked tile based on entry type
    if (e.type === 'flower-multi') {
      const idx = state.flowers.indexOf(key);
      if (idx >= 0) {
        state.flowers.splice(idx, 1);
      } else {
        if (state.flowers.length >= 8) { toast('Maximum 8 flowers'); return; }
        state.flowers.push(key);
      }
      renderEntries();
      renderPicker(); // refresh to show selection state
      computeScore();
      return; // stay on picker
    } else if (e.type === 'flower') {
      const pairOffset = state.pair ? 1 : 0;
      state.flowers[e.localId - state.groups.length - pairOffset] = key;
    } else if (e.type === 'pair') {
      state.pair = [key, key];
    } else {
      const g = state.groups[e.localId];
      if (g.type === 'pung') {
        g.tiles = [key, key, key];
      } else if (g.type === 'kong') {
        g.tiles = [key, key, key, key];
      } else if (g.type === 'chow') {
        const d = parseKey(key);
        if (d.suit === 'h' || d.suit === 'f' || d.num > 7) { toast('Chow needs a suit tile 1-7'); return; }
        g.tiles = [tileKey(d.suit, d.num), tileKey(d.suit, d.num + 1), tileKey(d.suit, d.num + 2)];
      }
    }

    state.editingEntryId = null;
    renderEntries();
    navigate('hand');
    computeScore();
    toast('Tile added');
  }

  // ---------------- Actions: add entries ----------------
  function addSet(type, concealed) {
    if (type === 'kong' && state.groups.filter(g => g.type === 'kong').length >= 4) {
      toast('Max 4 kongs'); return;
    }
    state.groups.push({ type, concealed, tiles: [] });
    state.editingEntryId = { type, localId: state.groups.length - 1, tiles: [], concealed };
    activeTab = 'suits';
    navigate('picker');
  }

  refs.btnAddPungConcealed.addEventListener('click', () => addSet('pung', true));
  refs.btnAddPungMelded.addEventListener('click', () => addSet('pung', false));
  refs.btnAddKongConcealed.addEventListener('click', () => addSet('kong', true));
  refs.btnAddKongMelded.addEventListener('click', () => addSet('kong', false));
  refs.btnAddChowConcealed.addEventListener('click', () => addSet('chow', true));
  refs.btnAddChowMelded.addEventListener('click', () => addSet('chow', false));
  refs.btnAddPair.addEventListener('click', () => {
    if (state.pair) { toast('Pair already set'); return; }
    state.pair = [null, null];
    state.editingEntryId = { type: 'pair', localId: 0, tiles: [], concealed: true };
    activeTab = 'suits';
    navigate('picker');
  });
  refs.btnAddFlower.addEventListener('click', () => {
    state.editingEntryId = { type: 'flower-multi', localId: 0, tiles: [], concealed: true };
    activeTab = 'flowers';
    navigate('picker');
  });

  // ---------------- Meta controls ----------------
  refs.winMethod.addEventListener('change', (e) => {
    state.meta.winMethod = e.target.value;
    refs.rowWinningTile.style.display = e.target.value === 'discard' || e.target.value === 'robkong' ? 'flex' : 'none';
    computeScore();
  });
  refs.seatWind.addEventListener('change', (e) => { state.meta.seatWind = e.target.value || null; computeScore(); });
  refs.prevalentWind.addEventListener('change', (e) => { state.meta.prevalentWind = e.target.value || null; computeScore(); });
  refs.waitType.addEventListener('change', (e) => { state.meta.waitType = e.target.value; computeScore(); });

  // Winning tile: pick from tiles already in hand, showing groups separately
  function openWinTilePicker() {
    const grid = refs.winTileGrid;
    grid.innerHTML = '';
    grid.style.display = 'block'; // override grid layout for grouped view
    grid.style.padding = '10px 14px';

    const hasTiles = state.groups.some(g => g.tiles.length > 0) || (state.pair && state.pair.length > 0);
    if (!hasTiles) {
      refs.winTileHint.textContent = 'No tiles in hand yet. Add sets first.';
      refs.modalWinTile.classList.add('open');
      return;
    }
    refs.winTileHint.textContent = 'Tap the exact tile that completed your hand. Chows are shown separately so you can pick the right position.';

    const makeTileBtn = (key, groupIndex, tilePos) => {
      const b = document.createElement('button');
      b.className = 'picker-tile';
      b.style.cssText = 'aspect-ratio:unset; padding:4px; min-height:0; position:relative;';
      const isSelected = state.meta.waitingTile === key && state.meta.waitingGroupIndex === groupIndex && state.meta.waitingTilePos === tilePos;
      if (isSelected) b.style.borderColor = 'var(--accent)';
      const imgSrc = tileImage ? tileImage(key) : null;
      if (imgSrc) {
        b.innerHTML = `<img src="${imgSrc}" alt="${keyLabel(key)}" class="tile-img" loading="lazy">`;
      } else {
        const d = parseKey(key);
        b.innerHTML = `<span class="picker-tile__big" style="color:${suitColor(d.suit)}">${keyLabel(key)}</span>`;
      }
      b.addEventListener('click', () => {
        state.meta.waitingTile = key;
        state.meta.waitingGroupIndex = groupIndex;
        state.meta.waitingTilePos = tilePos;
        const imgSrc2 = tileImage ? tileImage(key) : null;
        if (imgSrc2) {
          refs.btnPickWinningTile.innerHTML = `<img src="${imgSrc2}" alt="${keyLabel(key)}" style="width:28px;height:38px;object-fit:contain;border-radius:3px;vertical-align:middle">`;
        } else {
          refs.btnPickWinningTile.textContent = keyLabel(key);
        }
        refs.btnPickWinningTile.classList.add('tile-pill--selected');
        closeWinTilePicker();
        navigate('hand');
        computeScore();
        toast('Winning tile set');
      });
      return b;
    };

    const addGroupSection = (label, tiles, groupIndex) => {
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

    state.groups.forEach((g, gi) => {
      const label = `${g.type.toUpperCase()}${g.concealed ? ' (concealed)' : ' (melded)'} — pick winning tile`;
      addGroupSection(label, g.tiles, gi);
    });
    if (state.pair && state.pair.length > 0) {
      addGroupSection('PAIR — pick winning tile', state.pair, 'pair');
    }

    refs.modalWinTile.classList.add('open');
  }

  function closeWinTilePicker() {
    refs.modalWinTile.classList.remove('open');
    refs.winTileGrid.style.display = ''; // reset to CSS default
    refs.winTileGrid.style.padding = '';
  }

  refs.btnPickWinningTile.addEventListener('click', openWinTilePicker);
  refs.btnCloseWinTile.addEventListener('click', closeWinTilePicker);
  refs.backdropWinTile.addEventListener('click', closeWinTilePicker);

  // ---------------- Compute score ----------------
  async function computeScore() {
    state.meta.seatWind = refs.seatWind.value || null;
    state.meta.prevalentWind = refs.prevalentWind.value || null;
    state.meta.waitType = refs.waitType.value;

    const payload = {
      groups: state.groups.map(g => ({ type: g.type, concealed: g.concealed, tiles: g.tiles.slice() })),
      pair: state.pair ? state.pair.slice() : null,
      flowers: state.flowers.slice(),
      winMethod: state.meta.winMethod,
      seatWind: state.meta.seatWind,
      prevalentWind: state.meta.prevalentWind,
      winningTile: state.meta.waitingTile,
      waitType: state.meta.waitType,
    };

    let result;
    try {
      const resp = await fetch('/api/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      result = await resp.json();
    } catch (err) {
      result = scoreHand(payload);
    }

    renderResult(result);
  }

  function renderResult(result) {
    refs.resultCard.style.display = result.valid ? 'block' : 'none';

    if (!result.valid) {
      refs.badgeWinnable.textContent = 'Invalid hand';
      refs.badgeWinnable.className = 'badge badge--invalid';
      refs.badgeTotal.textContent = '—';
      refs.fanList.innerHTML = `<div class="small muted">${result.errors.join('; ')}</div>`;
      refs.valBase.textContent = '—'; refs.valFlowers.textContent = '—';
      refs.valMin8.style.display = 'none';
      return;
    }

    refs.badgeWinnable.textContent = result.winnable ? '✓ Valid MCR hand (8+ pts)' : '✗ Below 8 points — cannot win';
    refs.badgeWinnable.className = result.winnable ? 'badge' : 'badge badge--invalid';
    refs.badgeTotal.textContent = `${result.grandTotal} points`;
    refs.badgeTotal.className = `badge ${result.winnable ? 'badge--total' : 'badge--invalid'}`;

    const fanItems = result.fan.map(f => `
      <div class="fan-item">
        <div>
          <div class="fan-item__name">${f.name} <span class="fan-item__cn">(${f.cn})</span></div>
          <div class="fan-item__detail">${f.detail} — ${f.pts} pt${f.pts !== 1 ? 's' : ''}</div>
        </div>
        <div class="fan-item__pts">${f.pts}</div>
      </div>
    `).join('');
    refs.fanList.innerHTML = fanItems || '<div class="small muted">No scoring elements</div>';

    refs.valBase.textContent = result.baseTotal;
    refs.valFlowers.textContent = result.flowerTotal;
    refs.valMin8.style.display = result.winnable ? 'none' : 'block';
  }

  // ---------------- Clear ----------------
  function openClearModal() { refs.modalClear.classList.add('open'); }
  function closeClearModal() { refs.modalClear.classList.remove('open'); }

  refs.btnClear.addEventListener('click', openClearModal);
  refs.btnClearCancel.addEventListener('click', closeClearModal);
  refs.backdropClear.addEventListener('click', closeClearModal);
  refs.btnClearConfirm.addEventListener('click', () => {
    state.groups = []; state.pair = null; state.flowers = [];
    state.meta.waitingTile = null;
    state.meta.waitingGroupIndex = null;
    state.meta.waitingTilePos = null;
    refs.btnPickWinningTile.textContent = 'Pick tile';
    refs.btnPickWinningTile.classList.remove('tile-pill--selected');
    renderEntries();
    refs.resultCard.style.display = 'none';
    closeClearModal();
    toast('Hand cleared');
  });

  // ---------------- Back / nav ----------------
  const donePicker = () => {
    state.editingEntryId = null;
    navigate('hand');
    computeScore();
  };
  refs.btnPickerDone.addEventListener('click', donePicker);
  refs.btnPickerDoneFooter.addEventListener('click', donePicker);
  refs.btnBackToHand.addEventListener('click', donePicker);
  refs.navScore.addEventListener('click', () => {
    closeRules();
    closeWinTilePicker();
    closeClearModal();
    if (refs.screenPicker.getAttribute('aria-hidden') === 'false') {
      state.editingEntryId = null;
      navigate('hand');
    }
    if (refs.resultCard.style.display !== 'none') {
      refs.resultCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      refs.screenHand.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
  refs.navRules.addEventListener('click', () => openRules());
  refs.btnCloseRules.addEventListener('click', closeRules);
  refs.backdropRules.addEventListener('click', closeRules);
  refs.btnCloseRulesBottom.addEventListener('click', closeRules);

  function openRules() {
    fetch('/rules-coverage.html')
      .then(r => r.ok ? r.text() : null)
      .then(html => {
        if (html) refs.rulesContent.innerHTML = html;
        else refs.rulesContent.innerHTML = '<p>Rules coverage page not found.</p>';
      })
      .catch(() => { refs.rulesContent.innerHTML = '<p>Unable to load rules coverage.</p>'; });
    refs.modalRules.classList.add('open');
  }
  function closeRules() { refs.modalRules.classList.remove('open'); }

  // ---------------- Service worker ----------------
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }

  // ---------------- Boot ----------------
  renderEntries();
  refs.rowWinningTile.style.display = (state.meta.winMethod === 'discard' || state.meta.winMethod === 'robkong') ? 'flex' : 'none';
  computeScore();
  // Seat/prevalent wind always visible (affect scoring regardless of win method)
}
