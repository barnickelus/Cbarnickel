#!/usr/bin/env node
// Runs the island's history (tools/isle-sim.js) once, on the island the gallery draws, and writes what's left of it
// today, with the years to come, to isle.json. The site reads that; it never runs the history itself.
//
//   node tools/isle-bake.cjs            (writes isle.json; needs Playwright's Chromium)
//   node tools/isle-bake.cjs --dry      (prints what came of it, writes nothing)
//
// It serves the repo, opens the gallery, breaches the lobby's west wall (the wall people blow out first), and runs
// the history in that page, in that breach's beach frame.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const DRY = process.argv.includes('--dry');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg' };

(async () => {
  const srv = http.createServer((q, r) => {
    let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
    const f = path.join(ROOT, p);
    fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' }); r.end(b); });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await browser.newPage({ viewport: { width: 800, height: 600 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  // (no isle.json yet, or an old one: the page mustn't plant from it while the history is run)
  await pg.route(/isle\.json/, r => r.abort());
  await pg.addInitScript(() => { try { localStorage.setItem('theme', 'duomo'); } catch (e) {} });
  await pg.goto(`http://127.0.0.1:${srv.address().port}/index.html?perf=low`);
  for (let i = 0; i < 400; i++) { if (await pg.evaluate(() => { const e = document.getElementById('enter-btn'); return e && !e.disabled; })) break; await pg.waitForTimeout(500); }
  await pg.evaluate(() => document.getElementById('enter-btn').click()); await pg.waitForTimeout(1200);
  await pg.evaluate(() => { const s = document.getElementById('skip-intro'); if (s) s.click(); }); await pg.waitForTimeout(1500);
  await pg.evaluate(() => {
    camera.position.set(MIRROR_PX - 1.2, 1.6, MIRROR_Z); startMirrorCross();
    const t0 = mirrorCross.start; for (let i = 1; i <= 10; i++) updateMirrorFX(t0 + i * 140, 0.14);
    for (let i = 0; i < 3; i++) animate();
    pickUpLauncher();
    const wall = wallMeshes.find(w => w.userData.axis === 'x' && Math.abs(w.userData.at + 9) < 0.01 && Math.abs(w.position.z) <= 6 && w.geometry.parameters.height > 5);
    rocketImpact({ object: wall, point: worldRoot.localToWorld(new THREE.Vector3(-8.92, 1.3, 0)), face: { normal: new THREE.Vector3(1, 0, 0) }, distance: 3 });
    for (const h of arsenal.holes) if (h.breach) { h.grow = 1; if (!h.cut) cutWallBreach(h); }
    retireArsenalFx(); clearTimeout(arsenal.cathedralTimer); buildCathedral();
  });
  await pg.addScriptTag({ content: fs.readFileSync(path.join(__dirname, 'isle-sim.js'), 'utf8') });
  if (process.env.SWEEP) {
    // (trying the numbers: a summary of each)
    for (const prm of JSON.parse(process.env.SWEEP)) {
      const r = await pg.evaluate((prm) => {
        const h = activeBreach(), SI = palmSite(h);
        const r = isleSimulate(Object.assign({ D: SI.D, ok: SI.ok, groveN: SI.groveN, trunkH: palmTrunkH, anchors: SI.anch, oldest: { s: 5.7, m: -40.7 } }, prm));
        let g = 0, y = 0, n = 0, dead = 0;
        for (const p of r.P) { if (p.b <= 0 && p.d > 0) { if (-p.b < 1) n++; else if (0 < p.tT) y++; else g++; } else if (p.d <= 0) dead++; }
        return { grown: g, young: y, nut: n, dead, rec: r.P.length, series: r.stats.series.map(a => a.slice(0, 3).join('/')).join(' ') };
      }, prm);
      console.log(JSON.stringify(prm), JSON.stringify(r));
    }
    await browser.close(); srv.close(); return;
  }
  const out = await pg.evaluate(() => {
    const h = activeBreach(), SI = palmSite(h), t0 = performance.now();
    const r = isleSimulate({ D: SI.D, ok: SI.ok, groveN: SI.groveN, trunkH: palmTrunkH, anchors: SI.anch, oldest: { s: 5.7, m: -40.7 } });
    const ms = performance.now() - t0;
    const q = (x, k) => x === Infinity || x === -Infinity ? null : Math.round(x * k) / k;
    const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); };
    // each palm: where (decimetres), sprouted, made its trunk, died (tenths of a year; none: not yet); then, if it
    // made a trunk, its vigour, lean (which way, hundredths of a radian; how far, hundredths of its height) and
    // flags (1 the birds roost in it, 2 the oldest, 4 × (1 + i) the i-th before the breach); then, if anything is
    // left of it, how it died (1 standing, 2 snapped, 3 thrown down), when its trunk fell, the stump's height
    // (decimetres), which way it fell (hundredths), how long the stump and the trunk last (years)
    const I = (x, k) => x === Infinity || x === -Infinity ? null : Math.round(x * k);
    const palms = r.P.map(p => {
      const a = [I(p.s, 10), I(p.m, 10), I(p.b, 10), I(p.tT, 10), I(p.d, 10)];
      if (p.tT !== Infinity) a.push(I(p.vigOut, 100), I(((p.la % 6.2832) + 6.2832) % 6.2832, 100), I(p.lf, 100), (p.flag ? 1 : 0) | (p.oldest ? 2 : 0) | (p.anchor !== undefined ? (p.anchor + 1) << 2 : 0));
      if (Math.abs(p.mode) > 0) a.push(Math.abs(p.mode), I(p.f, 10), I(p.hs, 10), I(((p.fa % 6.2832) + 6.2832) % 6.2832, 100), Math.round(p.sd), Math.round(p.ld));
      return a;
    });
    // each shrub: where, sprouted, died, which (0 naupaka, 1 heliotrope), its vigour
    const shrubs = r.S.map(q2 => [I(q2.s, 10), I(q2.m, 10), I(q2.b, 10), I(q2.d, 10), q2.type, I(q2.v, 100)]);
    const F = r.fields;
    // what it comes to, today
    const today = { grown: 0, young: 0, nut: 0, snag: 0, stump: 0, log: 0, shrub: 0, ages: [] };
    for (const p of r.P) {
      if (p.b <= 0 && p.d > 0) { if (-p.b < 1) today.nut++; else if (0 < p.tT) today.young++; else { today.grown++; today.ages.push(-p.tT + 5); } }
      else if (p.d <= 0 && Math.abs(p.mode) > 0) {
        if (p.f > 0) today.snag++;
        else { if (p.hs > 0 && p.f + p.sd > 0) today.stump++; if (p.f + p.ld > 0) today.log++; }
      }
    }
    for (const s of r.S) if (s.b <= 0 && s.d > 0) today.shrub++;
    today.ages.sort((a, b) => a - b);
    const qa = (f) => +today.ages[Math.floor((today.ages.length - 1) * f)].toFixed(1);
    today.ages = [qa(0), qa(0.25), qa(0.5), qa(0.75), qa(0.9), qa(1)];
    const hist = (u8) => { const h = new Array(8).fill(0); for (const v of u8) h[v >> 5]++; return h; };
    return { ms: Math.round(ms), stats: r.stats, today, n: { palms: palms.length, shrubs: shrubs.length },
      ground: { humus: hist(F.humus), cover: hist(F.cover), rubble: hist(F.rubble) },
      storms: r.storms.filter(s => s.t > -100).map(s => [+s.t.toFixed(1), +s.S.toFixed(2)]),
      json: { v: 1, epoch: '2026-12-16', y1: r.Y1, palms, shrubs,
        ground: { res: F.res, s0: F.s0, m0: F.m0, w: F.W, h: F.H, humus: b64(F.humus), cover: b64(F.cover), rubble: b64(F.rubble) },
        storms: r.storms.map(s => [Math.round(s.t * 10) / 10, Math.round(s.S * 100) / 100]) } };
  });
  console.log(JSON.stringify({ ms: out.ms, n: out.n, today: out.today, stats: out.stats, ground: out.ground }));
  console.log("storms", JSON.stringify(out.storms));
  if (errs.length) console.log('page errors:', errs.slice(0, 5));
  if (!DRY) {
    const txt = JSON.stringify(out.json).replace(/\],\[/g, '],\n[');
    fs.writeFileSync(path.join(ROOT, 'isle.json'), txt);
    console.log('isle.json', (txt.length / 1024).toFixed(1) + ' KB');
  }
  await browser.close(); srv.close();
})();
