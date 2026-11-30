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
      {type:'chow', concealed:true, tiles:['m1','m2','m3']},
      {type:'chow', concealed:true, tiles:['p2','p3','p4']},
      {type:'chow', concealed:true, tiles:['s4','s5','s6']},
      {type:'chow', concealed:true, tiles:['m6','m7','m8']},
    ],
    pair:['p8','p8'],
    winMethod:'discard',
  });

  console.log(
    'INFO | Chicken Hand test |',
    r.baseTotal,
    r.fan.map(f=>`${f.name}:${f.pts}`).join(', ')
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



console.log('\nDone.');
