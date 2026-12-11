// Test helpers for driving Flame Lab from the browser console (not used by the game).
window.F = (tx, ty) => [tx + 30, ty + 72]; // finger position for a match tip at (tx,ty)
window.go = i => { G.start(i); document.getElementById('introGo').click(); };
window.byKey = k => G.objects.filter(o => o.key === k);
window.strike = () => G.run(2.5, t => { if (G.tool.lit) return null; const x = 50 + Math.abs(((t * 8) % 2) - 1) * 100; return F(x, 583); });
window.drag = (o, cx, bottom) => {
  G.selectTool('hand'); const sx = o.x + o.w / 2, sy = o.y + o.h / 2, ex = cx, ey = bottom - o.h / 2;
  G.run(0.6, t => { const f = Math.min(1, t / 0.4); return [sx + (ex - sx) * f, sy + (ey - sy) * f]; }); G.run(0.5, null);
};
window.burningKeys = () => G.objects.filter(o => o.burning).map(o => o.key[0]).join('');
window.trialFire = (withTwigs) => {
  go(2);
  byKey('newspaper').sort((a,b)=>a.x-b.x).forEach((o, i) => drag(o, 570 + i * 58, 650));
  if (withTwigs) for (let k = 0; k < 4; k++) { const tw = byKey('twig').find(o => o.x > 800); if (tw) drag(tw, 600, 600); }
  byKey('log').forEach(o => drag(o, 600, 560));
  G.selectTool('match'); strike();
  const np = byKey('newspaper').sort((a,b)=>a.x-b.x)[0]; G.run(1.5, t => F(np.x + 10, np.y + np.h - 5));
  const out = [];
  for (let s = 0; s < 25; s++) {
    G.run(1, null);
    out.push((s + 1) + 's ' + burningKeys() + ' T' + byKey('log').map(o => o.temp.toFixed(2) + '/' + o.env.toFixed(2)).join(' '));
    if (G.goalDone) break;
  }
  return out;
};
'helpers loaded';

window.state = () => G.objects.filter(o=>!o.T.static).map(o=>o.key.slice(0,5)+(o.burning?"🔥":"")+" T"+o.temp.toFixed(2)+" E"+o.env.toFixed(2)).join(" | ");
window.trialFlint = () => {
  go(3);
  const tin = byKey('tinder')[0];
  G.selectTool('flint');
  // scrape left-right fast above the tinder (steel tip offset 0,-48)
  let t0 = 0;
  G.run(6, t => { if (tin.burning) return null; const x = tin.x + tin.w / 2 + Math.sin(t * 25) * 60; return [x, tin.y - 60 + 48]; });
  const r = { tinder: tin.burning, tinTemp: tin.temp.toFixed(2) };
  // add twigs and logs on top
  for (let k = 0; k < 4; k++) { const tw = byKey('twig').find(o => o.x > 800); if (tw) drag(tw, 600, 660); }
  byKey('log').forEach(o => drag(o, 600, 600));
  const out = [];
  for (let s = 0; s < 20; s++) { G.run(1, null); out.push((s + 1) + 's ' + burningKeys()); if (G.goalDone) break; }
  r.out = out.join(' ; ');
  return r;
};
window.snap = () => { document.getElementById('win').classList.add('hidden'); document.getElementById('intro').classList.add('hidden'); G.render(); return 'rendered'; };
window.load = () => 'ok';
window.trialMarsh = () => {
  go(4); const m = byKey('marshmallow')[0]; const fire = byKey('log')[0];
  // hold marshmallow above fire
  G.selectTool('hand');
  const sx = m.x + m.w / 2, sy = m.y + m.h / 2, ex = 600, ey = 560;
  let hit = null; const out = [];
  G.run(14, t => { const f = Math.min(1, t / 0.5); if (G.goalDone && !hit) hit = t; return [sx + (ex - sx) * f, sy + (ey - sy) * f]; });
  out.push('goalAt ' + (hit && hit.toFixed(1)) + ' toast ' + m.toast.toFixed(2) + ' burning ' + m.burning + ' T' + m.temp.toFixed(2));
  return out.join(' ');
};
window.trialPop = () => {
  go(5); const out = [];
  for (let s = 0; s < 8; s++) { G.run(5, null); out.push((s + 1) * 5 + 's popped ' + G.stats.popped + ' pan ' + byKey('pan')[0].temp.toFixed(2) + ' k ' + (byKey('kernel')[0] ? byKey('kernel')[0].temp.toFixed(2) : '-') + ' ' + burningKeys()); if (G.goalDone) break; }
  return out.join(' ; ');
};
window.trialLab = () => {
  go(6); const burner = byKey('burner')[0]; const res = [];
  const keys = ['paper', 'rock', 'ice', 'spoon', 'apple', 'sock', 'duck', 'balloon', 'kernel', 'coin', 'teddy'];
  for (const k of keys) {
    const o = G.spawn(k, 600, burner.y);
    G.run(5, null);
    res.push(k + ':' + (G.stats.tested[k] || '?'));
  }
  return res.join(' ') + ' | goal ' + G.goalDone;
};
window.trialBonfire = () => {
  go(7); G.selectTool('lighter');
  const np = byKey('newspaper').sort((a, b) => a.x - b.x)[0];
  G.run(2, t => [np.x + 10, np.y + np.h + 58 - 4]);
  const out = [];
  for (let s = 0; s < 12; s++) { G.run(5, null); out.push((s + 1) * 5 + 's pw ' + G.stats.power.toFixed(1) + ' max ' + G.stats.maxPower.toFixed(1) + ' ' + burningKeys()); if (G.goalDone) break; }
  return out.join(' ; ');
};
window.trialFireworks = () => {
  go(8); G.selectTool('lighter');
  for (const r of byKey('rocket').slice(0, 5)) G.run(0.8, t => [r.x + r.w / 2, r.y + r.h + 58 - 6]);
  G.run(5, null);
  return 'launched ' + G.stats.launched + ' goal ' + G.goalDone;
};
window.trialCastle = () => {
  go(9); G.selectTool('torch'); const out = [];
  G.run(4, t => [470, 700]);
  for (let s = 0; s < 16; s++) { G.run(10, null); out.push((s + 1) * 10 + 's ' + G.LEVELS[9].label() + ' blocks ' + byKey('block').length + ' burning ' + G.objects.filter(o => o.burning).length); if (G.goalDone) break; }
  return out.join(' ; ');
};
