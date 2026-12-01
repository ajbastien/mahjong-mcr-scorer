import { scoreHand } from './public/js/scorer.js';

function t(name, input, expectWinnable, expectMinPts) {
  const r = scoreHand(input);
  const ok = r.valid && r.winnable === expectWinnable && (!expectMinPts || r.baseTotal >= expectMinPts);
  const fanStr = r.fan ? r.fan.map(f=>f.name+':'+f.pts).join(', ') : '(invalid)';
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${name} | valid=${r.valid} winnable=${r.winnable} base=${r.baseTotal} total=${r.grandTotal} fan=${fanStr}`);
  if (!ok) console.log('   errors:', JSON.stringify(r.errors||[]), 'fan:', fanStr);
}

function hasFan(r, name) {
  return r.valid && (r.fan || []).some(f => f.name === name);
}

function fanPoints(r, name) {
  const f = (r.fan || []).find(f => f.name === name);
  return f ? f.pts : 0;
}

function check(name, condition, details='') {
  console.log(`${condition ? 'PASS' : 'FAIL'} | ${name}${details ? ' | ' + details : ''}`);
}

// 1. Simple winning hand (>=8 pts)
t('Simple winning hand', {
  groups:[
    {type:'chow',concealed:true,tiles:['m1','m2','m3']},
    {type:'chow',concealed:true,tiles:['p4','p5','p6']},
    {type:'chow',concealed:true,tiles:['s7','s8','s9']},
    {type:'chow',concealed:true,tiles:['m4','m5','m6']},
  ],
  pair:['p5','p5'],
  winMethod:'selfdraw',
}, true, 8);

// 2. Big Four Winds = 88
t('Big Four Winds', {
  groups:[
    {type:'pung',concealed:true,tiles:['hE','hE','hE']},
    {type:'pung',concealed:true,tiles:['hS','hS','hS']},
    {type:'pung',concealed:true,tiles:['hW','hW','hW']},
    {type:'pung',concealed:true,tiles:['hN','hN','hN']},
  ],
  pair:['m5','m5'],
  winMethod:'selfdraw',
}, true, 88);

t('Big Three Winds', {
  groups:[
    {type:'pung',concealed:true,tiles:['hE','hE','hE']},
    {type:'pung',concealed:true,tiles:['hS','hS','hS']},
    {type:'pung',concealed:true,tiles:['hW','hW','hW']},
    {type:'pung',concealed:false,tiles:['m1','m1','m1']},
  ],
  pair:['m5','m5'],
  winMethod:'selfdraw',
}, true, 12);

// 3. Seven Pairs = 24 (7 pair-groups)
t('Seven Pairs', {
  groups:[
    {type:'pair',concealed:true,tiles:['m1','m1']},
    {type:'pair',concealed:true,tiles:['m2','m2']},
    {type:'pair',concealed:true,tiles:['m3','m3']},
    {type:'pair',concealed:true,tiles:['m4','m4']},
    {type:'pair',concealed:true,tiles:['m5','m5']},
    {type:'pair',concealed:true,tiles:['m6','m6']},
    {type:'pair',concealed:true,tiles:['m7','m7']},
  ],
  pair:null,
  winMethod:'selfdraw',
}, true, 24);

// 3b. Seven Pairs (6 pair-groups + separate pair field)
t('Seven Pairs alt', {
  groups:[
    {type:'pair',concealed:true,tiles:['m1','m1']},
    {type:'pair',concealed:true,tiles:['m2','m2']},
    {type:'pair',concealed:true,tiles:['m3','m3']},
    {type:'pair',concealed:true,tiles:['m4','m4']},
    {type:'pair',concealed:true,tiles:['m5','m5']},
    {type:'pair',concealed:true,tiles:['m6','m6']},
  ],
  pair:['m7','m7'],
  winMethod:'selfdraw',
}, true, 24);

{
  const r = scoreHand({
    groups:[
      {type:'pair',concealed:true,tiles:['m1','m1']},
      {type:'pair',concealed:true,tiles:['m2','m2']},
      {type:'pair',concealed:true,tiles:['m3','m3']},
      {type:'pair',concealed:true,tiles:['m4','m4']},
      {type:'pair',concealed:true,tiles:['m5','m5']},
      {type:'pair',concealed:true,tiles:['m6','m6']},
    ],
    pair:['m7','m7'],
    winMethod:'selfdraw',
  });

  check(
    'Seven Pairs implies Fully Concealed Hand',
    !hasFan(r,'Fully Concealed Hand')
  );


  // console.log(
  //   r.fan.map(f => `${f.name}(${f.no}):${f.pts}`).join(', ')
  // );

}

// 4. All Pungs = 6
t('All Pungs', {
  groups:[
    {type:'pung',concealed:true,tiles:['m1','m1','m1']},
    {type:'pung',concealed:true,tiles:['m9','m9','m9']},
    {type:'pung',concealed:true,tiles:['p1','p1','p1']},
    {type:'pung',concealed:true,tiles:['p9','p9','p9']},
  ],
  pair:['hZ','hZ'],
  winMethod:'selfdraw',
}, true, 6);

// 5. Flowers excluded from min (base>=8, +2 flowers)
t('Flowers excluded from min', {
  groups:[
    {type:'chow',concealed:true,tiles:['m1','m2','m3']},
    {type:'chow',concealed:true,tiles:['m4','m5','m6']},
    {type:'chow',concealed:true,tiles:['m7','m8','m9']},
    {type:'chow',concealed:true,tiles:['p1','p2','p3']},
  ],
  pair:['p4','p4'],
  flowers:['f1','f2'],
  winMethod:'selfdraw',
}, true, 8);

// 6. Too few tiles -> invalid
const r6 = scoreHand({
  groups:[{type:'chow',concealed:true,tiles:['m1','m2','m3']}],
  pair:['m4','m4'],
  winMethod:'selfdraw',
});
console.log(`${!r6.valid ? 'PASS' : 'FAIL'} | Too few tiles | valid=${r6.valid} errors=${JSON.stringify(r6.errors)}`);

// 7. Chicken hand = 8 only when base is exactly 0; this hand scores 6 -> not winnable (correct)
t('Six-point hand (not winnable)', {
  groups:[
    {type:'chow',concealed:true,tiles:['m1','m2','m3']},
    {type:'chow',concealed:true,tiles:['m4','m5','m6']},
    {type:'pung',concealed:true,tiles:['p7','p7','p7']},
    {type:'pung',concealed:true,tiles:['s8','s8','s8']},
  ],
  pair:['s9','s9'],
  winMethod:'discard',
}, false, 0);

// 8. Thirteen Orphans = 88
t('Thirteen Orphans', {
  groups:[],
  pair:null,
  flowers:[],
  winMethod:'selfdraw',
  thirteenOrphansTiles:['m1','m9','p1','p9','s1','s9','hE','hS','hW','hN','hZ','hF','hB','hB'],
}, true, 88);

// 9. Big Three Dragons = 88
t('Big Three Dragons', {
  groups:[
    {type:'pung',concealed:true,tiles:['hZ','hZ','hZ']},
    {type:'pung',concealed:true,tiles:['hF','hF','hF']},
    {type:'pung',concealed:true,tiles:['hB','hB','hB']},
    {type:'chow',concealed:true,tiles:['m1','m2','m3']},
  ],
  pair:['m4','m4'],
  winMethod:'selfdraw',
}, true, 88);

{
  const r = scoreHand({
    groups:[
      {type:'pung', concealed:true, tiles:['hE','hE','hE']},
      {type:'pung', concealed:true, tiles:['hB','hB','hB']},
      {type:'pung', concealed:true, tiles:['hW','hW','hW']},
      {type:'pung', concealed:true, tiles:['hN','hN','hN']},
    ],
    pair:['hZ','hZ'],
    winMethod:'discard',
    waitType:'none'
  });

  check(
    'All Honors detected',
    hasFan(r,'All Honors')
  );

  check(
    'All Honors suppresses All Terminals and Honors',
    !hasFan(r,'All Terminals and Honors')
  );
}

{
  const r = scoreHand({
    groups:[
      {type:'pung', concealed:true, tiles:['hZ','hZ','hZ']},
      {type:'pung', concealed:true, tiles:['hF','hF','hF']},
      {type:'pung', concealed:true, tiles:['hB','hB','hB']},
      {type:'chow', concealed:false, tiles:['m1','m2','m3']},
    ],
    pair:['p5','p5'],
    winMethod:'discard',
    waitType:'none'
  });

  check(
    'Big Three Dragons Detected',
    hasFan(r,'Big Three Dragons')
  );

  check(
    'Big Three Dragons suppresses Dragon Pung',
    !hasFan(r,'Dragon Pung')
  );

  check(
    'Big Three Dragons suppresses Little Three Dragons',
    !hasFan(r,'Little Three Dragons')
  );

  check(
    'Big Three Dragons suppresses Two Dragon Pungs',
    !hasFan(r,'Two Dragon Pungs')
  );
}

// 10. Seat + Prevalent wind (both E, pung of E)
t('Seat + Prevalent wind', {
  groups:[
    {type:'pung',concealed:true,tiles:['hE','hE','hE']},
    {type:'chow',concealed:true,tiles:['m1','m2','m3']},
    {type:'chow',concealed:true,tiles:['m4','m5','m6']},
    {type:'chow',concealed:true,tiles:['m7','m8','m9']},
  ],
  pair:['p5','p5'],
  winMethod:'selfdraw',
  seatWind:'E', prevalentWind:'E',
}, true, 8);

// 11. All Green = 88
t('All Green', {
  groups:[
    {type:'pung',concealed:true,tiles:['s2','s2','s2']},
    {type:'pung',concealed:true,tiles:['s3','s3','s3']},
    {type:'pung',concealed:true,tiles:['s4','s4','s4']},
    {type:'pung',concealed:true,tiles:['hF','hF','hF']},
  ],
  pair:['s6','s6'],
  winMethod:'selfdraw',
}, true, 88);

// 12. Four Kongs = 88
t('Four Kongs', {
  groups:[
    {type:'kong',concealed:true,tiles:['m1','m1','m1','m1']},
    {type:'kong',concealed:true,tiles:['m9','m9','m9','m9']},
    {type:'kong',concealed:true,tiles:['p1','p1','p1','p1']},
    {type:'kong',concealed:true,tiles:['p9','p9','p9','p9']},
  ],
  pair:['hZ','hZ'],
  winMethod:'selfdraw',
}, true, 88);

// 13. Full Flush = 24
t('Full Flush', {
  groups:[
    {type:'chow',concealed:true,tiles:['m1','m2','m3']},
    {type:'chow',concealed:true,tiles:['m4','m5','m6']},
    {type:'chow',concealed:true,tiles:['m7','m8','m9']},
    {type:'pung',concealed:true,tiles:['m1','m1','m1']},
  ],
  pair:['m2','m2'],
  winMethod:'selfdraw',
}, true, 24);

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:false, tiles:['m1','m2','m3']},
      {type:'chow', concealed:true, tiles:['m4','m5','m6']},
      {type:'pung', concealed:false, tiles:['m7','m7','m7']},
      {type:'pung', concealed:true, tiles:['m9','m9','m9']},
    ],
    pair:['m5','m5'],
    winMethod:'discard',
    waitType:'none'
  });

  check(
    'Full Flush detected',
    hasFan(r,'Full Flush')
  );

  check(
    'Full Flush suppresses No Honors',
    !hasFan(r,'No Honors')
  );

  check(
    'Full Flush suppresses One Voided Suit',
    !hasFan(r,'One Voided Suit')
  );

  check(
    'Full Flush suppresses All Simples',
    !hasFan(r,'All Simples')
  );
}

// 14. Kong hand (structure valid, >14 tiles due to kong) should be valid
t('One Kong hand', {
  groups:[
    {type:'kong',concealed:true,tiles:['m5','m5','m5','m5']},
    {type:'chow',concealed:true,tiles:['m1','m2','m3']},
    {type:'chow',concealed:true,tiles:['m6','m7','m8']},
    {type:'pung',concealed:true,tiles:['p1','p1','p1']},
  ],
  pair:['p9','p9'],
  winMethod:'selfdraw',
}, true, 0);

// 15. Self-drawn point
t('Self-drawn point', {
  groups:[
    {type:'chow',concealed:true,tiles:['m1','m2','m3']},
    {type:'chow',concealed:true,tiles:['m4','m5','m6']},
    {type:'chow',concealed:true,tiles:['m7','m8','m9']},
    {type:'chow',concealed:true,tiles:['p1','p2','p3']},
  ],
  pair:['p4','p4'],
  winMethod:'selfdraw',
}, true, 8);

{
  const r = scoreHand({
    groups: [
      {type:'pung', concealed:true, tiles:['m5','m5','m5']},
      {type:'pung', concealed:true, tiles:['p5','p5','p5']},
      {type:'pung', concealed:true, tiles:['s5','s5','s5']},
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
    ],
    pair:['p2','p2'],
    winMethod:'selfdraw',
  });

  check('Triple Pung detected',
    hasFan(r,'Triple Pung'));
}

{
  const r = scoreHand({
    groups: [
      {type:'pung', concealed:true, tiles:['m5','m5','m5']},
      {type:'pung', concealed:true, tiles:['m6','m6','m6']},
      {type:'pung', concealed:true, tiles:['m7','m7','m7']},
      {type:'chow', concealed:true, tiles:['p1','p2','p3']},
    ],
    pair:['s2','s2'],
    winMethod:'selfdraw',
  });

  check('No false Triple Pung',
    !hasFan(r,'Triple Pung'));
}

{
  const r = scoreHand({
    groups: [
      {type:'pung', concealed:true, tiles:['m3','m3','m3']},
      {type:'pung', concealed:true, tiles:['p4','p4','p4']},
      {type:'pung', concealed:true, tiles:['s5','s5','s5']},
      {type:'chow', concealed:true, tiles:['m7','m8','m9']},
    ],
    pair:['hZ','hZ'],
    winMethod:'selfdraw',
  });

  check('Mixed Shifted Pungs detected',
    hasFan(r,'Mixed Shifted Pungs'));
}

{
  const r = scoreHand({
    groups: [
      {type:'pung', concealed:true, tiles:['m5','m5','m5']},
      {type:'pung', concealed:true, tiles:['p5','p5','p5']},
      {type:'pung', concealed:true, tiles:['s5','s5','s5']},
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
    ],
    pair:['hE','hE'],
    winMethod:'selfdraw',
  });

  check('No false Mixed Shifted Pungs',
    !hasFan(r,'Mixed Shifted Pungs'));
}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
      {type:'chow', concealed:true, tiles:['m7','m8','m9']},
      {type:'pung', concealed:true, tiles:['p1','p1','p1']},
      {type:'pung', concealed:true, tiles:['s9','s9','s9']},
    ],
    pair:['hE','hE'],
    winMethod:'selfdraw',
  });

  check('Outside Hand with terminal chows',
    hasFan(r,'Outside Hand'));
}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:true, tiles:['m2','m3','m4']},
      {type:'chow', concealed:true, tiles:['m3','m4','m5']},
      {type:'chow', concealed:true, tiles:['p4','p5','p6']},
      {type:'chow', concealed:true, tiles:['s5','s6','s7']},
    ],
    pair:['p6','p6'],
    winMethod:'discard',
  });

  check('All Simples worth exactly 1 point',
    fanPoints(r,'All Simples') === 1,
    `got=${fanPoints(r,'All Simples')}`);
}

{
  const r = scoreHand({
    groups:[
      {type:'kong', concealed:true, tiles:['m1','m1','m1','m1']},
      {type:'kong', concealed:true, tiles:['p1','p1','p1','p1']},
      {type:'chow', concealed:true, tiles:['s1','s2','s3']},
      {type:'chow', concealed:true, tiles:['s4','s5','s6']},
    ],
    pair:['hE','hE'],
    winMethod:'selfdraw',
  });

  check('Concealed Kong scores 4 for two kongs',
    fanPoints(r,'Concealed Kong') === 4,
    `got=${fanPoints(r,'Concealed Kong')}`);
}

{
  const r = scoreHand({
    groups:[
      {type:'kong', concealed:false, tiles:['m1','m1','m1','m1']},
      {type:'kong', concealed:false, tiles:['p1','p1','p1','p1']},
      {type:'chow', concealed:true, tiles:['s1','s2','s3']},
      {type:'chow', concealed:true, tiles:['s4','s5','s6']},
    ],
    pair:['hE','hE'],
    winMethod:'discard',
  });

  check('Melded Kong scores 2 for two kongs',
    fanPoints(r,'Melded Kong') === 2,
    `got=${fanPoints(r,'Melded Kong')}`);
}

{
  const r = scoreHand({
    groups:[
      // melded chow
      {type:'chow', concealed:false, tiles:['m2','m3','m4']},

      // concealed chow
      {type:'chow', concealed:true, tiles:['p5','p6','p7']},

      // melded chow
      {type:'chow', concealed:false, tiles:['s3','s4','s5']},

      // concealed pung (only one)
      {type:'pung', concealed:true, tiles:['s6','s6','s6']},
    ],

    // honor pair
    pair:['hN','hN'],
    winMethod:'discard',
  });

  check(
    'Chicken Hand awarded',
    hasFan(r,'Chicken Hand')
  );
  check(
    'Chicken Hand awarded Point value of 8',
    r.baseTotal == 8
  );
}

{
  const r = scoreHand({
    groups:[
      {type:'pung', concealed:true, tiles:['hE','hE','hE']},
      {type:'pung', concealed:true, tiles:['hS','hS','hS']},
      {type:'pung', concealed:true, tiles:['hW','hW','hW']},
      {type:'pung', concealed:true, tiles:['hN','hN','hN']},
    ],
    pair:['m5','m5'],
    winMethod:'selfdraw',
  });

  check(
    'Triple Pung not awarded for honors',
    !hasFan(r,'Triple Pung')
  );
}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
      {type:'chow', concealed:true, tiles:['p1','p2','p3']},
      {type:'chow', concealed:true, tiles:['s4','s5','s6']},
      {type:'chow', concealed:true, tiles:['s7','s8','s9']},
    ],
    pair:['hE','hE'],
    winningTile:'m3',
    winMethod:'discard'
  });

  check(
    'True Edge Wait (3 completing 123)',
    hasFan(r,'Edge Wait')
  );
}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:true, tiles:['m3','m4','m5']},
      {type:'chow', concealed:true, tiles:['p1','p2','p3']},
      {type:'chow', concealed:true, tiles:['s4','s5','s6']},
      {type:'chow', concealed:true, tiles:['s7','s8','s9']},
    ],
    pair:['hE','hE'],
    winningTile:'m3',
    winMethod:'discard'
  });

  check(
    'No Edge Wait on 345',
    !hasFan(r,'Edge Wait')
  );
}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:true, tiles:['m7','m8','m9']},
      {type:'chow', concealed:true, tiles:['p1','p2','p3']},
      {type:'chow', concealed:true, tiles:['s4','s5','s6']},
      {type:'chow', concealed:true, tiles:['s1','s2','s3']},
    ],
    pair:['hE','hE'],
    winningTile:'m7',
    winMethod:'discard'
  });

  check(
    'True Edge Wait (7 completing 789)',
    hasFan(r,'Edge Wait')
  );
}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:true, tiles:['m7','m8','m9']},
      {type:'chow', concealed:true, tiles:['p1','p2','p3']},
      {type:'chow', concealed:true, tiles:['s4','s5','s6']},
      {type:'chow', concealed:true, tiles:['s1','s2','s3']},
    ],
    pair:['hE','hE'],
    winningTile:'m9',
    winMethod:'discard'
  });

  check(
    'No Edge Wait on winning 9 in 789',
    !hasFan(r,'Edge Wait')
  );
}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:true, tiles:['m2','m3','m4']},
      {type:'chow', concealed:true, tiles:['p1','p2','p3']},
      {type:'chow', concealed:true, tiles:['s4','s5','s6']},
      {type:'chow', concealed:true, tiles:['s7','s8','s9']},
    ],
    pair:['hE','hE'],
    winningTile:'m3',
    winMethod:'discard'
  });

  check(
    'True Closed Wait',
    hasFan(r,'Closed Wait')
  );
}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:true, tiles:['m2','m3','m4']},
      {type:'chow', concealed:true, tiles:['p1','p2','p3']},
      {type:'chow', concealed:true, tiles:['s4','s5','s6']},
      {type:'chow', concealed:true, tiles:['s7','s8','s9']},
    ],
    pair:['hE','hE'],
    winningTile:'m2',
    winMethod:'discard'
  });

  check(
    'No Closed Wait on chow end',
    !hasFan(r,'Closed Wait')
  );
}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
      {type:'chow', concealed:true, tiles:['p1','p2','p3']},
      {type:'chow', concealed:true, tiles:['s4','s5','s6']},
      {type:'chow', concealed:true, tiles:['s7','s8','s9']},
    ],
    pair:['hE','hE'],
    winningTile:'hE',
    winMethod:'discard',
    winningTileGroup: 'pair'
  });

  check(
    'Single Wait',
    hasFan(r,'Single Wait')
  );
}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
      {type:'chow', concealed:false, tiles:['m4','m5','m6']},
      {type:'chow', concealed:true, tiles:['m7','m8','m9']},
      {type:'chow', concealed:true, tiles:['p1','p2','p3']},
    ],
    pair:['s2','s2'],
    winMethod:'selfdraw'
  });

  check(
    'Pure Straight detected',
    hasFan(r,'Pure Straight')
  );
  check(
    'Pure Straight detected and no Short Straight',
    !hasFan(r,'Short Straight')
  );
  check(
    'Pure Straight detected and no Two Terminal Chows',
    !hasFan(r,'Two Terminal Chows')
  );
  // console.log(
  //   r.fan.map(f => `${f.name}:${f.pts}`).join(', ')
  // );

}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
      {type:'chow', concealed:false, tiles:['m4','m5','m6']},
      {type:'chow', concealed:true, tiles:['p1','p2','p3']},
      {type:'chow', concealed:false, tiles:['p4','p5','p6']},
    ],
    pair:['hE','hE'],
    winMethod:'selfdraw',
  });

  check(
    'Two Short Straights score 2 points',
    fanPoints(r, 'Short Straight') === 2,
    `got=${fanPoints(r, 'Short Straight')}`
  );
}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
      {type:'chow', concealed:false, tiles:['m4','m5','m6']},
      {type:'chow', concealed:true, tiles:['m7','m8','m9']},
      {type:'pung', concealed:true, tiles:['p3','p3','p3']},
    ],
    pair:['s2','s2'],
    winMethod:'selfdraw'
  });

  check(
    'Pure Straight detected',
    hasFan(r,'Pure Straight')
  );
  check(
    'Pure Straight detected and no Short Straight',
    !hasFan(r,'Short Straight')
  );
  check(
    'Pure Straight detected and no Two Terminal Chows',
    !hasFan(r,'Two Terminal Chows')
  );
  // console.log(
  //   r.fan.map(f => `${f.name}:${f.pts}`).join(', ')
  // );

}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
      {type:'chow', concealed:false, tiles:['m4','m5','m6']},
      {type:'chow', concealed:true, tiles:['m7','m8','m9']},
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
    ],
    pair:['s2','s2'],
    winMethod:'selfdraw'
  });

  check(
    'Pure Straight detected',
    hasFan(r,'Pure Straight')
  );
  check(
    'Pure Straight detected and has Short Straight',
    hasFan(r,'Short Straight')
  );
  check(
    'Pure Straight detected and no Two Terminal Chows',
    !hasFan(r,'Two Terminal Chows')
  );
  // console.log(
  //   r.fan.map(f => `${f.name}(${f.no}):${f.pts}`).join(', ')
  // );

}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
      {type:'chow', concealed:true, tiles:['p4','p5','p6']},
      {type:'chow', concealed:true, tiles:['m7','m8','m9']},
      {type:'pung', concealed:true, tiles:['s5','s5','s5']},
    ],
    pair:['hE','hE'],
    winMethod:'selfdraw'
  });

  check(
    'No false Pure Straight',
    !hasFan(r,'Pure Straight')
  );
}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
      {type:'chow', concealed:true, tiles:['p4','p5','p6']},
      {type:'chow', concealed:true, tiles:['s7','s8','s9']},
      {type:'pung', concealed:true, tiles:['hZ','hZ','hZ']},
    ],
    pair:['m5','m5'],
    winMethod:'selfdraw'
  });

  check(
    'Mixed Straight detected',
    hasFan(r,'Mixed Straight')
  );
}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
      {type:'chow', concealed:true, tiles:['m4','m5','m6']},
      {type:'chow', concealed:true, tiles:['s7','s8','s9']},
      {type:'pung', concealed:true, tiles:['hZ','hZ','hZ']},
    ],
    pair:['m5','m5'],
    winMethod:'selfdraw'
  });

  check(
    'No false Mixed Straight',
    !hasFan(r,'Mixed Straight')
  );
}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
      {type:'chow', concealed:true, tiles:['m7','m8','m9']},
      {type:'chow', concealed:true, tiles:['p1','p2','p3']},
      {type:'chow', concealed:true, tiles:['p7','p8','p9']},
    ],
    pair:['s5','s5'],
    winMethod:'selfdraw'
  });

  check(
    'Three-Suited Terminal Chows detected',
    hasFan(r,'Three-Suited Terminal Chows')
  );

  check(
    'Three-Suited Terminal Chows suppresses All Chows',
    !hasFan(r,'All Chows')
  );
  check(
    'Three-Suited Terminal Chows suppresses Two Terminal Chows',
    !hasFan(r,'Two Terminal Chows')
  );
  check(
    'Three-Suited Terminal Chows suppresses No Honors',
    !hasFan(r,'No Honors')
  );
  check(
    'Three-Suited Terminal Chows suppresses Full Flush',
    !hasFan(r,'Full Flush')
  );

  // console.log(
  //   r.fan.map(f => `${f.name}(${f.no}):${f.pts}`).join(', ')
  // );

}


{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
      {type:'chow', concealed:true, tiles:['p4','p5','p6']},
      {type:'chow', concealed:true, tiles:['s7','s8','s9']},
      {type:'chow', concealed:true, tiles:['m4','m5','m6']},
    ],
    pair:['p5','p5'],
    winMethod:'selfdraw'
  });

  check(
    'No false Three-Suited Terminal Chows',
    !hasFan(r,'Three-Suited Terminal Chows')
  );

}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
      {type:'chow', concealed:true, tiles:['m7','m8','m9']},
      {type:'chow', concealed:true, tiles:['m7','m8','m9']},
    ],
    pair:['m5','m5'],
    winMethod:'selfdraw'
  });

  check(
    'Pure Terminal Chows detected',
    hasFan(r,'Pure Terminal Chows')
  );
}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
      {type:'chow', concealed:true, tiles:['m7','m8','m9']},
      {type:'chow', concealed:true, tiles:['p7','p8','p9']},
    ],
    pair:['m5','m5'],
    winMethod:'selfdraw'
  });

  check(
    'No false Pure Terminal Chows',
    !hasFan(r,'Pure Terminal Chows')
  );
}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:false, tiles:['m1','m2','m3']},
      {type:'pung', concealed:false, tiles:['p1','p1','p1']},
      {type:'chow', concealed:true, tiles:['m7','m8','m9']},
      {type:'pung', concealed:true, tiles:['s1','s1','s1']},
    ],
    pair:['p9','p9'],
    winMethod:'selfdraw'
  });

  check(
    'Double Pung detected',
    hasFan(r,'Double Pung')
  );

  check(
    'Outside Hand detected',
    hasFan(r,'Outside Hand')
  );

  check(
    'No Honors detected',
    hasFan(r,'No Honors')
  );
  
 
  check(
    'Two Terminal Chows detected',
    hasFan(r,'Two Terminal Chows')
  );
  
  check('Two Pung of Terminals or Honors',
    fanPoints(r,'Pung of Terminals or Honors') === 2,
    `got=${fanPoints(r,'Pung of Terminals or Honors')}`);

  // console.log(
  //   r.fan.map(f => `${f.name}(${f.no}):${f.pts}`).join(', ')
  // );

}

{
  const r = scoreHand({
    groups:[
      {type:'pung', concealed:true, tiles:['m1','m1','m1']},
      {type:'pung', concealed:false, tiles:['p1','p1','p1']},
      {type:'pung', concealed:true, tiles:['s2','s2','s2']},
      {type:'pung', concealed:false, tiles:['m2','m2','m2']},
    ],
    pair:['hE','hE'],
    winMethod:'selfdraw',
  });

  check(
    'Two Double Pungs score 4 points',
    fanPoints(r, 'Double Pung') === 4,
    `got=${fanPoints(r, 'Double Pung')}`
  );

  // console.log(
  //   r.fan.map(f => `${f.name}:${f.pts}`).join(', ')
  // );

}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
      {type:'chow', concealed:true, tiles:['m7','m8','m9']},
      {type:'chow', concealed:true, tiles:['p1','p2','p3']},
      {type:'chow', concealed:true, tiles:['p7','p8','p9']},
    ],
    pair:['hE','hE'],
    winMethod:'selfdraw',
  });
  const fan = r.fan.find(f => f.name === 'Two Terminal Chows');

  check(
    'Two Two Terminal Chow pairs score 2 points',
    fan?.pts === 2,
    `got=${fan?.pts || 0}`
  );
  check(
    'Two Terminal Chow pairs highlight all matching chows',
    fan?.tileRefs?.length === 12,
    `got=${fan?.tileRefs?.length || 0} tile references`
  );
}

{
  const r = scoreHand({
    groups:[
      {type:'pung', concealed:true, tiles:['hE','hE','hE']},
      {type:'pung', concealed:true, tiles:['m1','m1','m1']},
      {type:'chow', concealed:true, tiles:['m2','m3','m4']},
      {type:'chow', concealed:true, tiles:['m5','m6','m7']},
    ],
    pair:['hZ','hZ'],
    winMethod:'discard'
  });

  check(
    'Half Flush detected',
    hasFan(r,'Half Flush')
  );

  check(
    'Half Flush suppresses One Voided Suit',
    !hasFan(r,'One Voided Suit')
  );
}

{
  const r = scoreHand({
    groups:[
      {type:'pung', concealed:true, tiles:['hZ','hZ','hZ']},
      {type:'pung', concealed:true, tiles:['hF','hF','hF']},
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
      {type:'chow', concealed:true, tiles:['m4','m5','m6']},
    ],
    pair:['hB','hB'],
    winMethod:'discard'
  });

  check(
    'Little Three Dragons detected',
    hasFan(r,'Little Three Dragons')
  );

  check(
    'Little Three Dragons suppresses Two Dragon Pungs',
    !hasFan(r,'Two Dragon Pungs')
  );
}

{
  const r = scoreHand({
    groups:[
      {type:'pung', concealed:true, tiles:['m1','m1','m1']},
      {type:'pung', concealed:true, tiles:['m2','m2','m2']},
      {type:'pung', concealed:true, tiles:['p3','p3','p3']},
      {type:'pung', concealed:true, tiles:['s4','s4','s4']},
    ],
    pair:['hE','hE'],
    winMethod:'discard'
  });

  check(
    'Four Concealed Pungs detected',
    hasFan(r,'Four Concealed Pungs')
  );

  check(
    'Four Concealed Pungs suppresses All Pungs',
    !hasFan(r,'All Pungs')
  );

  check(
    'Four Concealed Pungs suppresses Three Concealed Pungs',
    !hasFan(r,'Three Concealed Pungs'),
    r.fan.map(f => `${f.name}:${f.pts}`).join(', ')
  );

}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:true, tiles:['s2','s3','s4']},
      {type:'chow', concealed:false, tiles:['s2','s3','s4']},
      {type:'chow', concealed:true, tiles:['s2','s3','s4']},
      {type:'chow', concealed:true, tiles:['s2','s3','s4']},
    ],
    pair:['s8','s8'],
    winMethod:'discard'
  });

  check(
    'All Green detected',
    hasFan(r,'All Green')
  );

  check(
    'All Green suppresses Full Flush',
    !hasFan(r,'Full Flush')
  );

  if (hasFan(r,'Quadruple Chow')) {
    check(
      'Quadruple Chow suppresses Pure Triple Chow',
      !hasFan(r,'Pure Triple Chow'),
      r.fan.map(f => `${f.name}(${f.no}):${f.pts}`).join(', ')
    );
  }

}

{
  const r = scoreHand({
    groups:[
      {type:'pung', concealed:false, tiles:['s1','s1','s1']},
      {type:'pung', concealed:false, tiles:['s8','s8','s8']},
      {type:'pung', concealed:false, tiles:['s9','s9','s9']},
      {type:'pung', concealed:false, tiles:['m8','m8','m8']},
    ],
    pair:['s5','s5'],
    winMethod:'discard',
    waitType:'single'
  });

  check(
    'Melded Hand',
    hasFan(r,'Melded Hand'),
    r.fan.map(f => `${f.name}(${f.no}):${f.pts}`).join(', ')
  );
}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
      {type:'chow', concealed:true, tiles:['p4','p5','p6']},
      {type:'chow', concealed:true, tiles:['p4','p5','p6']},
    ],
    pair:['hE','hE'],
    winMethod:'selfdraw',
  });

  check(
    'Two Pure Double Chows score 2 points',
    fanPoints(r, 'Pure Double Chow') === 2,
    `got=${fanPoints(r, 'Pure Double Chow')}`
  );
}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:false, tiles:['s3','s4','s5']},
      {type:'pung', concealed:false, tiles:['p5','p5','p5']},
      {type:'chow', concealed:false, tiles:['m4','m5','m6']},
      {type:'pung', concealed:false, tiles:['m5','m5','m5']},
    ],
    pair:['s5','s5'],
    winMethod:'discard',
    waitType:'single'
  });

  check(
    'All Fives detected',
    hasFan(r,'All Fives'),
    r.fan.map(f => `${f.name}(${f.no}):${f.pts}`).join(', ')
  );

  check(
    'All Fives suppresses All Simples',
    !hasFan(r,'All Simples'),
  );

  check(
    'All Fives suppresses No Honors',
    !hasFan(r,'No Honors'),
  );

}

{
  const r = scoreHand({
    groups:[
      {type:'pung', concealed:true, tiles:['m1','m1','m1']},
      {type:'chow', concealed:false, tiles:['m1','m2','m3']},
      {type:'pung', concealed:true, tiles:['p1','p1','p1']},
      {type:'chow', concealed:false, tiles:['p1','p2','p3']},
    ],
    pair:['hE','hE'],
    winMethod:'discard',
  });

  check(
    'Two Tile Hogs score 4 points',
    fanPoints(r, 'Tile Hog') === 4,
    `got=${fanPoints(r, 'Tile Hog')}`
  );

  // console.log(
  //   r.fan.map(f => `${f.name}:${f.pts}`).join(', ')
  // );

}

{
  const r = scoreHand({
    groups:[
      {type:'chow', concealed:false, tiles:['s3','s4','s5']},
      {type:'chow', concealed:false, tiles:['p3','p4','p5']},
      {type:'chow', concealed:false, tiles:['m4','m5','m6']},
      {type:'chow', concealed:false, tiles:['p4','p5','p6']},
    ],
    pair:['s1','s1'],
    winMethod:'discard',
    waitType:'single'
  });

  check(
    'Mixed Double Chow detected',
    hasFan(r,'Mixed Double Chow'),
    r.fan.map(f => `${f.name}(${f.no}):${f.pts}`).join(', ')
  );

}


console.log('\nDone.');
