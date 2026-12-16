/* The island's history: some three and a half centuries of it, run once, offline (tools/isle-bake.cjs runs it in
   the gallery's own page, so it stands on the very island the beach shader draws), and kept as the island's state
   today, with the years to come, in isle.json. The site never runs it: it reads where things stand at the date.

   Everything in the beach's frame: s out from the breach to sea, m along the shore. A year at a step.

   The palms. A grown palm drops some fifty nuts a year from its crown; they fall about its foot and roll, down the
   beach to the sea where the sand slopes. Crabs and rats take most; of the rest, those that sprout and live are the
   ones in light: under a closed crown a seedling starves, and a young palm that lives on in shade waits there,
   years longer before it makes a trunk. Nuts that reach the sea drift, and some come ashore again along the top of
   the beach; now and then one comes in from far off. A grown palm with taller crowns over its own grows less and
   may die; so may one standing too close to a bigger one. They grow old and die from sixty or so, now and then of
   rot in the bud or a strike of lightning, and the dead stand: the crown drops, the trunk stands a few years, the
   top breaking off, then falls, leaving a stump or none. Storms come every ten years or so, most of them small:
   the tall and the exposed snap or are thrown down, near the shore roots and all, the sea taking the sand from
   under them; a big one throws coral rubble up the beach, strips the vines off it and the soil from near the
   shore, and drowns the seedlings. Fallen trunks rot where they lie: hard and grey at first, then soft, split and
   sunk, then a ridge of fibre in the sand, and gone; stumps too.
   Forty-four years and some months ago came the great one: the sea ran over the island and every palm on it died,
   that day or in the years after (a few of their trunks lie rotting still). The oldest palm now
   standing sprouted the season after it, from a nut that had lain in the sand through it; the five before the
   breach are young. The island has filled in again since, from nuts like that one and from the sea.

   The rest of its life. Under the palms the fronds and husks they drop rot (the crabs drag them down and turn the
   sand over), and over the centuries what's left makes a dark soil where groves have long stood; a log rotting
   makes its own; the seabirds that roost in the tallest trees by the shore add their guano. Out in the open, and
   along the top of the beach, beach morning glory and grass take the sand where there is light and it lies still;
   the shrubs (naupaka, bright and round; the silver heliotrope, taller) come up on the edge of the groves and in
   gaps, and die back in shade, in storms, or old. The coral the storms throw up lies along the back of the beach,
   sinking slowly into sand and green.

   Returns { palms, shrubs, fields, storms, stats }: each palm that is alive or has anything of it left today or in
   the years to come, as when it sprouted, made a trunk, died and how, when its trunk fell and which way, its stump
   and how long each lasts; the shrubs likewise; the soil, the ground cover and the rubble as they lie today, on a
   grid. */
function isleSimulate(env) {
  'use strict';
  const { D, ok, anchors, oldest, trunkH, groveN } = env;
  // the years (0 is today), and the great storm
  const Y0 = env.Y0 || -360, Y1 = env.Y1 || 40, YG = -44.6, YO = -44, PE = env.PE || 0.08, SE = env.SE || 0.04, KC = env.KC || 0.18, XE = env.XE || 2.2, SB = env.SB || 0.4, LT = env.LT || 0.3, DR = env.DR || 25;
  // the random numbers (seeded: the same island every time it's run)
  let st = (env.seed || 20261216) | 0;
  const R = () => { st = (st + 0x6D2B79F5) | 0; let t = Math.imul(st ^ (st >>> 15), 1 | st); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const gauss = () => { let u = 0; for (let i = 0; i < 4; i++) u += R(); return (u - 2) * 1.7; };
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const sm = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

  // ── the grid the light and the ground are worked on: 2 m, over the island and a little round it
  const G = { s0: -176, m0: -306, res: 2, W: 116, H: 325 };
  const NC = G.W * G.H, cellOf = (s, m) => {
    const i = Math.floor((s - G.s0) / G.res), j = Math.floor((m - G.m0) / G.res);
    return i < 0 || j < 0 || i >= G.W || j >= G.H ? -1 : j * G.W + i;
  };
  const cS = (c) => G.s0 + ((c % G.W) + 0.5) * G.res, cM = (c) => G.m0 + (Math.floor(c / G.W) + 0.5) * G.res;
  const Dg = new Float32Array(NC), land = new Uint8Array(NC), site = new Float32Array(NC), front = new Float32Array(NC);
  for (let c = 0; c < NC; c++) {
    const s = cS(c), m = cM(c), d = D(s, m);
    Dg[c] = d; land[c] = d < 0 ? 1 : 0;
    // how well a palm does there: the freshwater under the island and a deeper sand (the grove noise), worse in the
    // salt spray and the bare coral near the shore
    site[c] = clamp(0.35 + 0.9 * (groveN(s, m) - 0.35), 0.15, 1) * (0.55 + 0.45 * sm(-22, -9, -d));
    // the ocean side (the beach by the breach, facing the reef and the swell): storms come from there
    front[c] = sm(-90, -10, s);
  }
  const light = new Float32Array(NC), humus = new Float32Array(NC), litter = new Float32Array(NC), cover = new Float32Array(NC), rubble = new Float32Array(NC);
  for (let c = 0; c < NC; c++) if (land[c]) { cover[c] = 0.15; humus[c] = 0; }

  // ── the palms: every one that ever sprouted (what's needed of it)
  const P = [];   // { s, m, b, tT, d, vig, la, lf, dev, mode, f, hs, fa, sd, ld, Lsum, Ln, flag, fix, cause }
  let live = [];
  const hashCell = 4, grid = new Map();
  const key = (s, m) => Math.floor(s / hashCell) * 8192 + Math.floor(m / hashCell);
  const rebuildHash = () => {
    grid.clear();
    for (const p of live) { const k = key(p.s, p.m); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(p); }
  };
  const near = (s, m, r, fn) => {
    const n = Math.ceil(r / hashCell), ci = Math.floor(s / hashCell), cj = Math.floor(m / hashCell);
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
      const a = grid.get(i * 8192 + j);
      if (a) for (const q of a) { const ds = q.s - s, dm = q.m - m; if (ds * ds + dm * dm < r * r && fn(q, Math.sqrt(ds * ds + dm * dm))) return true; }
    }
    return false;
  };
  // the lean: out over the water near the coast (down the slope of the distance to it), any way and little inland
  const leanOf = (s, m) => {
    const d = D(s, m), gs = D(s + 1, m) - D(s - 1, m), gm = D(s, m + 1) - D(s, m - 1), coast = sm(-45, -8, d);
    return { la: Math.atan2(-gm, -gs) + (R() - 0.5) * (1.0 + 2.6 * (1 - coast)), lf: 0.03 + 0.07 * R() + coast * (0.08 + 0.22 * R()) };
  };
  const sprout = (s, m, b, extra) => {
    const L = leanOf(s, m);
    const p = Object.assign({ s, m, b, tT: Infinity, d: Infinity, vig: 0.86 + 0.28 * R(), la: L.la, lf: L.lf, dev: 0, mode: 0,
      f: Infinity, hs: 0, fa: 0, sd: 0, ld: 0, Lsum: 0, Ln: 0, flag: R() < 0.5 ? 1 : 0, fix: false, cause: '' }, extra || {});
    P.push(p); live.push(p);
    return p;
  };
  // a palm's stage and size at time t
  const ageAt = (p, t) => t < p.tT ? 0 : 5 + (t - p.tT);                    // the trunk's age (0: none yet)
  const HAt = (p, t) => { const a = ageAt(p, t); return a ? p.vig * trunkH(a) : 0; };
  const crownR = (p, t) => {
    if (t - p.b < 1) return 0;
    if (t < p.tT) { const j = clamp((t - p.b - 1) / Math.max(1, p.tT - p.b - 1), 0, 1); return 0.35 + 1.25 * j; }
    const u = clamp((ageAt(p, t) - 5) / 9, 0, 1); return 1.4 + 1.6 * u;
  };

  // ── the shrubs
  const S = [];   // { s, m, b, d, type, v }
  let liveS = [];

  // ── the storms: a tenth of years, mostly small; the great one fixed
  const storms = [];
  for (let y = Y0; y < Y1; y++) {
    if (y === Math.floor(YG)) { storms.push({ t: YG, S: 1, az: Math.PI + 0.15, great: true }); continue; }
    // (none in the year after the great one, and none so big that the young island is wiped twice)
    if (y > Math.floor(YG) && y < Math.floor(YG) + 3) continue;
    if (R() < 0.1) { const Sv = Math.pow(R(), 2.2) * (y > YG ? 0.85 : 1); storms.push({ t: y + R(), S: Sv, az: Math.PI + (R() - 0.5) * 1.4 }); }
  }
  const stormIn = (y) => storms.find(q => q.t >= y && q.t < y + 1);

  // ── a death: how it falls and what it leaves
  const kill = (p, t, cause, st) => {
    p.d = t; p.cause = cause; p.doomed = false;
    if (t < p.tT) { p.mode = 0; return; }                                   // a seedling or a young one: nothing left
    const H = HAt(p, t), dc = D(p.s, p.m);
    if (st) {
      const nearShore = sm(-16, -6, dc);
      if (R() < 0.3 + 0.55 * nearShore * st.S) {                              // thrown down, roots and all (the sea under it)
        p.mode = 3; p.f = t; p.hs = 0;
        // near the shore it goes out to sea, the sand gone from under it; else with the wind
        p.fa = nearShore > 0.5 && R() < 0.6 ? Math.atan2(-(D(p.s, p.m + 1) - D(p.s, p.m - 1)), -(D(p.s + 1, p.m) - D(p.s - 1, p.m))) + Math.PI + (R() - 0.5) * 0.8 : st.az + (R() - 0.5) * 1.0;
      } else {                                                                 // snapped: the top goes with the wind
        p.mode = 2; p.f = t; p.hs = clamp((0.12 + 0.45 * R() * R()) * H, 0.4, 7); p.fa = st.az + (R() - 0.5) * 0.9;
      }
    } else {                                                                   // dies standing: the crown drops, the trunk stands
      p.mode = 1; p.f = t + 0.5 + 4.5 * Math.pow(R(), 1.5);
      p.hs = R() < 0.45 ? 0 : 0.3 + 1.4 * R();
      p.fa = (p.lf > 0.08 ? p.la : R() * 6.283) + (R() - 0.5) * 1.2;
    }
    p.sd = p.hs > 0 ? 6 + 12 * R() : 0;                                      // how long the stump lasts
    p.ld = 6 + 14 * R();                                                     // and the fallen trunk
    p.Hd = H;
  };

  // ── the years
  let drift = 0, today = null;
  const stats = { born: 0, storms: storms.length };
  // the first few, drifted in to a bare cay
  for (let k = 0; k < 18; k++) {
    for (let tries = 0; tries < 50; tries++) {
      const s = -150 + R() * 180, m = -280 + R() * 600, d = D(s, m);
      if (d < -8 && ok(s, m, 2, d)) { const p = sprout(s, m, Y0 - 30 * R()); p.tT = p.b + 5 + 3 * R(); break; }
    }
  }
  for (let y = Y0; y < Y1; y++) {
    rebuildHash();
    // the light at the ground: every crown over it takes its share
    light.fill(1);
    const crowns = [];
    for (const p of live) {
      const r = crownR(p, y + 0.5);
      if (!r) continue;
      const grown = y + 0.5 >= p.tT, H = grown ? HAt(p, y + 0.5) : 0;
      const cs = p.s + (grown ? Math.cos(p.la) * p.lf * H : 0), cm = p.m + (grown ? Math.sin(p.la) * p.lf * H : 0);
      crowns.push(p.C = { p, cs, cm, r, H, k: grown ? (p.doomed ? 0.22 : 0.55) : 0.4 });   // (a battered crown lets the light through)
    }
    for (const q of liveS) {
      const r = shrubR(q, y + 0.5);
      crowns.push({ p: null, cs: q.s, cm: q.m, r, H: shrubH(q, r), k: 0.6 });
    }
    for (const C of crowns) {
      const n = Math.ceil(C.r / G.res);
      const ci = Math.floor((C.cs - G.s0) / G.res), cj = Math.floor((C.cm - G.m0) / G.res);
      for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) {
        if (i < 0 || j < 0 || i >= G.W || j >= G.H) continue;
        const ds = G.s0 + (i + 0.5) * G.res - C.cs, dm = G.m0 + (j + 0.5) * G.res - C.cm, q = (ds * ds + dm * dm) / (C.r * C.r);
        if (q < 1) light[j * G.W + i] *= 1 - C.k * (1 - q);
        // what falls from it: fronds and husks under a palm, leaves under a shrub
        if (q < 1.6 && C.p) litter[j * G.W + i] += (C.H > 0 ? 0.08 : 0.025) * (1 - q / 1.6);
        else if (q < 1) litter[j * G.W + i] += 0.03 * (1 - q);
      }
    }
    // each grown palm's own light: the crowns of taller ones near it over its own
    const lightAt = (s, m) => { const c = cellOf(s, m); return c < 0 ? 1 : light[c]; };
    for (const p of live) if (p.C && crownR(p, y + 0.5) === 0) p.C = null;
    for (const C of crowns) {
      if (!C.p || !C.H) continue;
      let Lc = 1;
      near(C.cs, C.cm, C.r + 12, (q) => {
        // (a taller crown over its own takes most; one as tall, sharing the light, some; a lower one a little)
        const E = q.C;
        if (!E || E === C || !E.H) return false;
        const dd = Math.hypot(E.cs - C.cs, E.cm - C.cm), o = (E.r + C.r * 0.6 - dd) / (C.r * 1.6);
        if (o > 0) Lc *= 1 - (E.H > C.H + 1 ? 0.55 : E.H > C.H - 1 ? 0.3 : 0.1) * Math.min(1, o);
        return Lc < 0.05;
      });
      C.p.Lc = Lc; C.p.Lsum += Lc; C.p.Ln++;
    }
    const st = stormIn(y);

    // ── the ground: litter rots (the crabs taking it down), leaving a little soil; the soil wears slowly; the logs
    // rotting add theirs; the ground cover grows where it's light and still
    for (let c = 0; c < NC; c++) {
      if (!land[c]) { litter[c] = 0; continue; }
      const rot = litter[c] * 0.6;
      litter[c] -= rot;
      humus[c] = humus[c] * 0.988 + rot * 0.12;
      // (none near the water, where the sand is on the move: wider on the ocean side)
      const d = Dg[c], still = sm(-(4 + 3 * front[c]), -(10 + 6 * front[c]), d);
      const K = clamp(1.35 * light[c] - 0.3, 0, 1) * still * (0.35 + 0.65 * site[c]) * (1 - 0.6 * clamp(rubble[c], 0, 1));
      cover[c] += cover[c] < K ? 0.15 * cover[c] * (1 - cover[c] / Math.max(K, 1e-3)) + 0.004 : -0.15 * (cover[c] - K);
      rubble[c] *= 0.996 - 0.006 * cover[c];
    }
    for (const p of P) {
      if (p.mode < 1 || p.d > y + 1) continue;
      const fallT = p.f;
      // a trunk on the ground, rotting: its share into the soil along it while it lasts
      if (fallT <= y + 1 && y < fallT + p.ld) {
        const len = Math.max(0, p.Hd - p.hs), b0 = [p.s + Math.cos(p.fa) * p.hs * 0, p.m];
        for (let k = 0.5; k < len; k += 2) {
          const c = cellOf(b0[0] + Math.cos(p.fa) * k, b0[1] + Math.sin(p.fa) * k);
          if (c >= 0 && land[c]) humus[c] += 0.05;
        }
      }
      if (y > Math.max(p.f + p.ld, p.f + p.sd) + 2) p.mode = -p.mode;          // (all gone: no longer looked at)
    }
    // the seabirds' roosts: the tallest trees near the shore, a few, their guano into the soil under them
    for (const C of crowns) if (C.p && C.H > 13 && Dg[Math.max(0, cellOf(C.p.s, C.p.m))] > -30 && C.p.flag) {
      const c = cellOf(C.cs, C.cm); if (c >= 0) { humus[c] += 0.15; for (const o of [1, -1, G.W, -G.W]) if (land[c + o]) humus[c + o] += 0.06; }
    }

    // ── a storm
    if (st) {
      stats['storm' + Math.round(st.t)] = +st.S.toFixed(2);
      for (const p of live) {
        if (p.fix) continue;
        const t = st.t, c = Math.max(0, cellOf(p.s, p.m)), H = HAt(p, t), ex = sm(-30, -5, Dg[c]) * (0.5 + 0.5 * front[c]);
        if (st.great) {
          // the great one: the sea over the island. Every palm dies of it, but some not at once: battered, salted,
          // their crowns half gone, they die standing over the years after
          if (t < p.tT || R() < 0.9) kill(p, t + (t < p.tT ? 0.2 * R() : 0), 'great', t < p.tT ? null : st);
          else { p.d = t + 1 + 24 * Math.pow(R(), 1.6); p.doomed = true; }
          continue;
        }
        const pr = t < p.tT ? st.S * st.S * 0.4 * ex : st.S * st.S * (0.03 + 0.35 * Math.pow(H / 22, 1.6) + 0.3 * ex);
        if (R() < pr) kill(p, t, 'storm', t < p.tT ? null : st);
      }
      for (const q of liveS) if (R() < st.S * (0.15 + 0.7 * sm(-30, -5, D(q.s, q.m)))) q.d = st.t;
      // the sea over the shore: the vines and the soil off the beach top, coral thrown up the beach
      for (let c = 0; c < NC; c++) {
        if (!land[c]) continue;
        const ex = sm(-26, -4, Dg[c]) * (0.4 + 0.6 * front[c]);
        if (ex <= 0) continue;
        cover[c] *= 1 - st.S * ex * 0.9; humus[c] *= 1 - st.S * ex * 0.7;
        const ridge = Math.exp(-Math.pow((Dg[c] + 7 + 3 * st.S) / (2.5 + 3 * st.S), 2));
        if (st.S > 0.35) rubble[c] += st.S * st.S * ridge * (0.4 + 0.6 * front[c]);
      }
      drift += st.S * 60;
      live = live.filter(p => p.d > y + 1 || p.doomed);
    }
    if (st && st.great) {
      light.fill(1);
      for (const C of crowns) {
        if (!C.p || !C.p.doomed) continue;
        const n = Math.ceil(C.r / G.res), ci = Math.floor((C.cs - G.s0) / G.res), cj = Math.floor((C.cm - G.m0) / G.res);
        for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) {
          if (i < 0 || j < 0 || i >= G.W || j >= G.H) continue;
          const ds = G.s0 + (i + 0.5) * G.res - C.cs, dm = G.m0 + (j + 0.5) * G.res - C.cm, q = (ds * ds + dm * dm) / (C.r * C.r);
          if (q < 1) light[j * G.W + i] *= 1 - 0.22 * (1 - q);
        }
      }
    }
    // those the great one doomed, as their time comes
    for (const p of live) if (p.doomed && p.d < y + 1) { p.doomed = false; kill(p, p.d, 'after', null); }
    live = live.filter(p => p.d > y + 1);

    // ── the nuts: from each grown palm in fruit, where they land and what comes of them
    const tN = y + 0.5;
    const tries = [];
    for (const C of crowns) {
      const p = C.p;
      if (!p || !C.H) continue;
      const A = ageAt(p, tN);
      if (A < 7 || p.doomed) continue;
      const n = 50 * Math.min(1, (A - 7) / 6) * (0.3 + 0.7 * (p.Lc ?? 1)) * (A > 60 ? Math.max(0.2, 1 - (A - 60) / 30) : 1);
      // (crabs and rats take most; a few are kept to try. The year of the great storm, the sea took most of those)
      for (let k = Math.round(n * 0.25 * (st && st.great ? SB : 1)); k > 0; k--) {
        const a = R() * 6.283, r = Math.sqrt(R()) * C.r * 0.7;
        let s = C.cs + Math.cos(a) * r, m = C.cm + Math.sin(a) * r;
        // rolling, down the slope of the beach where there is one
        const d0 = D(s, m), roll = 0.4 + 2.5 * R() * (1 + 2 * sm(-14, -3, d0));
        const gs = D(s + 1, m) - D(s - 1, m), gm = D(s, m + 1) - D(s, m - 1), gl = Math.hypot(gs, gm) || 1, ra = R() * 6.283;
        const ws = sm(-16, -4, d0);
        s += roll * ((1 - ws) * Math.cos(ra) + ws * gs / gl); m += roll * ((1 - ws) * Math.sin(ra) + ws * gm / gl);
        tries.push([s, m, 0]);
      }
    }
    // the drifted ones: coming ashore along the top of the beach (a few from far off, more after a storm)
    drift = drift * 0.6 + DR;
    for (let k = Math.round(drift * 0.8); k > 0; k--) {
      for (let q = 0; q < 20; q++) {
        const s = -150 + R() * 182, m = -280 + R() * 600, d = D(s, m);
        if (d < -3 && d > -9) { tries.push([s, m, 1]); break; }
      }
    }
    const dead = new Set();
    for (const [s, m, fromSea] of tries) {
      const d = D(s, m);
      if (d > -1.5) { if (!fromSea && R() < 0.4) drift += 0.25; continue; }                 // into the sea: drifting
      const c = cellOf(s, m);
      if (c < 0 || !land[c]) continue;
      const Lg = light[c];
      // it sprouts and lives only with light, in a good spot, and not hard by a trunk
      const pe = PE * Math.pow(Lg, XE) * site[c] * (fromSea ? 1.6 : 1) * (1 - 0.3 * sm(0.2, 0.8, humus[c] * 4));            // (more crabs in the dark soil)
      if (R() > pe) continue;
      if (!ok(s, m, d > -6 ? 0 : 2, d)) continue;
      if (near(s, m, 1.1, () => true)) continue;
      let b = y + R();
      if (b < YO + 0.05 && y >= Math.floor(YG)) b = YO + 0.05 + 0.9 * R();                    // (none before the oldest)
      sprout(s, m, b);
      stats.born++;
      if (y >= -47 && y <= -30) (stats.byYear = stats.byYear || {})[y] = (stats.byYear[y] || 0) + 1;
    }
    // ── growing: the young make a trunk when they've had light enough (and if they stand where a grown one may)
    for (const p of live) {
      if (p.tT !== Infinity || p.fix) continue;
      if (y + 1 - p.b < 1) continue;
      const c = Math.max(0, cellOf(p.s, p.m)), Lg = Math.min(1, light[c] / 0.6);    // (its own leaves not counted)
      p.dev += 0.2 + 0.8 * Math.min(1, Lg * 1.15);
      if (p.dev >= 4 && Lg > LT) {                                          // (in deep shade it waits)
        const d = Dg[c];
        if (!ok(p.s, p.m, 2, d)) { kill(p, y + R(), 'shore', null); continue; }
        p.tT = Math.max(p.b + 5, y + R());                                  // (never before five)
      }
    }
    // ── dying, year by year: the young in shade or crowded or washed by the waves; the grown in shade, crowded,
    // old, or of rot or lightning
    for (const p of live) {
      if (p.fix || p.doomed || p.d < Infinity) continue;
      const t = y + 0.5, c = Math.max(0, cellOf(p.s, p.m)), d = Dg[c], Lg = Math.min(1, light[c] / (t < p.b + 1 || t >= p.tT ? 1 : 0.6));
      let pr;
      if (t < p.b + 1) pr = 0.08 + 0.5 * (1 - Lg) * (1 - Lg);
      else if (t < p.tT) {
        pr = 0.02 + 0.22 * (1 - Lg) * (1 - Lg) + (d > -6 ? 0.35 : 0) + (1 - site[c]) * 0.05;
        if (near(p.s, p.m, 1.4, (q) => q !== p && ageAt(q, t) > 0)) pr += 0.2;
      } else {
        const A = ageAt(p, t), Lc = p.Lc ?? 1;
        pr = 0.004 + KC * (1 - Lc) * (1 - Lc) + 0.05 * Math.pow(Math.max(0, A - 55) / 30, 2) + 0.002 * HAt(p, t) / 10 + (1 - site[c]) * 0.006;
        if (near(p.s, p.m, 2.2, (q) => q !== p && HAt(q, t) > HAt(p, t) + 1)) pr += 0.04;
      }
      if (R() < pr) kill(p, y + R(), 'age', null);
    }
    live = live.filter(p => p.d > y + 1 || p.doomed);

    // ── the shrubs: coming up in the light at the grove's edge and in gaps, dying back in shade or old
    for (let k = 0; k < 400; k++) {
      const s = -150 + R() * 182, m = -280 + R() * 600, c = cellOf(s, m);
      if (c < 0 || !land[c]) continue;
      const d = Dg[c], Lg = light[c];
      const pe = SE * sm(0.45, 0.85, Lg) * (0.35 + 0.65 * Math.exp(-Math.pow((d + 12) / 7, 2))) * (d < -5 ? 1 : 0);
      if (R() > pe || !ok(s, m, 2, d)) continue;
      if (liveS.some(q => Math.hypot(q.s - s, q.m - m) < 2.6)) continue;
      if (near(s, m, 1.6, () => true)) continue;
      const q = { s, m, b: y + R(), d: Infinity, type: R() < (d > -14 ? 0.45 : 0.15) ? 1 : 0, v: 0.75 + 0.6 * R() };
      S.push(q); liveS.push(q);
    }
    for (const q of liveS) {
      if (q.d < Infinity) continue;
      const c = Math.max(0, cellOf(q.s, q.m)), a = y + 0.5 - q.b;
      // (its own shade not counted: the light about it)
      const pr = 0.03 + 0.35 * sm(0.55, 0.2, Math.min(1, light[c] / 0.4)) + (a > 35 ? 0.06 : 0);
      if (R() < pr) q.d = y + R();
    }
    liveS = liveS.filter(q => q.d > y + 1);

    // ── the fixed ones: the oldest, the season after the great storm; the five before the breach, in their years
    if (y === Math.floor(YO)) {
      const p = sprout(oldest.s, oldest.m, YO, { vig: 1.08, fix: true });
      p.tT = YO + 5; p.oldest = true;
    }
    for (const a of anchors) if (y === Math.floor(-a.A0)) {
      // (any that came up where it stands give way)
      for (const q of live) if (Math.hypot(q.s - a.s, q.m - a.m) < 2.2 && !q.fix) kill(q, -a.A0 - 0.01, 'anchor', null);
      live = live.filter(p => p.d > y + 1);
      const p = sprout(a.s, a.m, -a.A0, { vig: 1, fix: true, la: Math.PI / 2 * Math.sign(a.lean), lf: Math.abs(a.lean) * 0.22, anchor: a.i });
      p.tT = p.b + 5;
    }
    if (y % 20 === 0 || y === -46 || y === -40) (stats.series = stats.series || []).push([y, live.filter(p => y >= p.tT).length, live.filter(p => y < p.tT).length, liveS.length]);
    if (y === -1) {
      stats.snapshot = { live: live.length, grown: live.filter(p => p.tT < 0).length, shrubs: liveS.length };
      today = { humus: humus.slice(), cover: cover.slice(), rubble: rubble.slice() };
    }
  }

  // ── what's kept: what is alive, or of which anything is left, from today on
  const out = [];
  for (const p of P) {
    p.vigOut = p.fix ? p.vig : p.vig * (0.82 + 0.18 * (p.Ln ? p.Lsum / p.Ln : 1));
    const endT = p.mode > 0 || p.mode < 0 ? Math.max(p.f + p.ld, p.f + p.sd) : p.d;
    if (endT < 0 || p.b > Y1) continue;
    if (p.b > 0 && p.d - p.b < 1.2 && !(Math.abs(p.mode) > 0)) continue;     // (seedlings to come that won't last)
    out.push(p);
  }
  // the ground today, on a coarser grid (4 m): the soil, the cover, the rubble, each a byte
  const W4 = G.W / 2, H4 = Math.ceil(G.H / 2), f = { res: 4, s0: G.s0, m0: G.m0, W: W4, H: H4, humus: new Uint8Array(W4 * H4), cover: new Uint8Array(W4 * H4), rubble: new Uint8Array(W4 * H4) };
  for (let j = 0; j < H4; j++) for (let i = 0; i < W4; i++) {
    let h = 0, cv = 0, rb = 0, n = 0;
    for (let dj = 0; dj < 2; dj++) for (let di = 0; di < 2; di++) {
      const jj = 2 * j + dj, ii = 2 * i + di; if (jj >= G.H) continue;
      const c = jj * G.W + ii; h += today.humus[c]; cv += today.cover[c]; rb += today.rubble[c]; n++;
    }
    const o = j * W4 + i;
    f.humus[o] = Math.round(255 * (1 - Math.exp(-h / n / 0.6)));
    f.cover[o] = Math.round(255 * clamp(cv / n, 0, 1));
    f.rubble[o] = Math.round(255 * (1 - Math.exp(-rb / n / 0.5)));
  }
  return { P: out, S: S.filter(q => q.d > 0 && q.b < Y1), fields: f, storms, stats, Y1 };

  function shrubR(q, t) { const a = Math.max(0, t - q.b); return q.v * (q.type ? 1.1 : 1) * (0.3 + 0.7 * (1 - Math.exp(-a / 5))); }
  function shrubH(q, r) { return q.type ? 0.35 + 0.85 * r : 0.25 + 0.6 * r; }
}
if (typeof module !== 'undefined') module.exports = { isleSimulate };
