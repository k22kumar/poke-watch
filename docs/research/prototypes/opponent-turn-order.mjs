// Throwaway prototype, kept as a record (docs/research/prototypes/README.md). Nothing in the game or the tests uses it.
// A second version of the opponent: both sides share one context and swap it in turn. Its worth is the turn order: with
// ORDER=sim both bodies move, then both attack what they see, then both take what they were dealt.
//   ORDER=sim RULES=player MODE=mirror PAIRS=charmander,pikachu N=40 node --import tsx docs/research/prototypes/opponent-turn-order.mjs
// MODE: duel, det (the same seed twice), mirror (who wins when both sides are the same Pokémon), cover (every hero slot), kinds.
// ORDER: unset (side 1 first), ba (side 2 first), alt (they alternate), sim. RULES: enemy, player (the player's protection).
const R = process.cwd() + '/'; // run it from the repository root
await import(R + 'tests/setup/physics.ts'); await import(R + 'tests/setup/nav.ts');
const { createRun, step, disposeRun } = await import(R + 'src/sim/run.ts');
const { RANGE } = await import(R + 'src/mods/index.ts');
const { NO_INPUT, BTN, freshAimState } = await import(R + 'src/sim/types.ts');
const { EnemyPool, ProjectilePool, ZonePool } = await import(R + 'src/sim/pools.ts');
const { Grid } = await import(R + 'src/core/grid.ts');
const { makePlayer, recompute, learnMove } = await import(R + 'src/sim/progression.ts');
const { heroKit, PROTOTYPE } = await import(R + 'src/rules/heroes.ts');
const { SPECIES_BY_ID, weightClass } = await import(R + 'src/rules/species.ts');
const { spawnEnemy } = await import(R + 'src/sim/enemies.ts');
const { memberCombat } = await import(R + 'src/sim/balance.ts');
const { partnerRadius, partnerHeight } = await import(R + 'src/rules/sizing.ts');
const { reachOf } = await import(R + 'src/sim/attacktrace.ts');
const { slotSpec } = await import(R + 'src/sim/moves.ts');
const { testMap } = await import(R + 'tests/fixtures/testmaps.ts');
const WQ = await import(R + 'src/sim/worldquery.ts');

// ------------------------------------------------------------------ the route: a Mod, two sides, one context
const TURN = ['player', 'squad', 'grid', 'coats', 'moves', 'projectiles', 'zones'];
const STATUS = ['burn', 'poison', 'sleep', 'root', 'confuse', 'chill', 'stun', 'dot', 'coat', 'coatDeep', 'coatT', 'frozen', 'blind', 'heldT', 'ccAcc', 'ccImmune'];
function duelMod(D) {
  const sys = (name, update) => ({ name, update });
  const bind = (ctx, S) => { D.cur = S; ctx.player = S.P; ctx.players = S.players; ctx.enemies = S.E; ctx.grid = S.G; ctx.projectiles = S.Pr; ctx.zones = S.Z; ctx.input = S.input; ctx.aim = S.aim; ctx.stats = S.stats; };
  D.bind = bind;
  // the other player's stand-in takes the other player's place and health before this side's attacks run
  const place = (ctx, S) => {
    const E = S.E, e = S.standin, O = S.other.P;
    if (!E.alive[e]) return;
    // a pull or a push that moved the stand-in since the last placing goes to its owner first
    if (S.sx !== undefined) { const mx = E.x[e] - S.sx, mz = E.z[e] - S.sz; if (mx || mz) { O.x += mx; O.z += mz; S.moved++; } }
    E.px[e] = E.x[e]; E.py[e] = E.y[e]; E.pz[e] = E.z[e];
    E.x[e] = O.x; E.y[e] = O.y; E.z[e] = O.z; E.vx[e] = O.vx; E.vz[e] = O.vz; E.facing[e] = O.facing;
    S.sx = E.x[e]; S.sz = E.z[e];
  };
  const sync = (ctx, S) => {
    const E = S.E, e = S.standin, O = S.other.P;
    if (!E.alive[e]) return;
    place(ctx, S);
    E.maxHp[e] = O.maxHp; E.hp[e] = O.hp; S.hp0 = E.hp[e]; S.neg = 0;
    for (const k of STATUS) S.snap[k] = E[k][e];
    // the part of sim/enemies.ts a stand-in needs: the timers of its statuses and the damage over time
    const dt = ctx.dt;
    E.spawnT[e] += dt; if (E.flash[e] > 0) E.flash[e] -= dt;
    if (E.burn[e] > 0 || E.poison[e] > 0) { E.burn[e] -= dt; E.poison[e] -= dt; E.hp[e] -= E.dot[e] * dt; if (E.burn[e] <= 0 && E.poison[e] <= 0) E.dot[e] = 0; if (E.hp[e] <= 0) E.kill(e); }
    for (const k of ['sleep', 'root', 'stun', 'chill', 'confuse', 'heldT']) if (E[k][e] > 0) E[k][e] -= dt;
  };
  // after this side's attacks: what the stand-in took goes to the other player
  const readback = (ctx, S) => {
    const E = S.E, e = S.standin, O = S.other, Q = O.P;
    if (!E.alive[e]) { S.dealt += Q.hp; Q.hp = 0; O.ko = true; return; }
    const d = S.hp0 - E.hp[e];
    if (d !== 0) { Q.hp = Math.min(Q.maxHp, Q.hp - d); if (d > 0) { S.dealt += d; S.hitTicks++; } if (Q.hp <= 0) { Q.hp = 0; O.ko = true; } }
    if ((S.neg && d <= 0) || S.braceNow) { if (!S.braceNow) for (const k of STATUS) E[k][e] = S.snap[k]; E.kx[e] = E.kz[e] = 0; E.x[e] = S.sx; E.z[e] = S.sz; S.braceNow = false; }
    if (E.kx[e] || E.kz[e]) { Q.kx += E.kx[e]; Q.kz += E.kz[e]; E.kx[e] = E.kz[e] = 0; S.knocks++; }
    { const mx = E.x[e] - S.sx, mz = E.z[e] - S.sz; if (mx || mz) { Q.x += mx; Q.z += mz; S.moved++; S.sx = E.x[e]; S.sz = E.z[e]; } }
    O.stunned = Math.max(E.stun[e], E.sleep[e], E.frozen[e]) > 0;
    if (O.stunned) O.stunTicks++;
    if (O.stunned || E.root[e] > 0) Q.rootT = Math.max(Q.rootT, ctx.dt * 2);
    if (E.chill[e] > 0) Q.paraT = Math.max(Q.paraT, ctx.dt * 2);
    for (const k of ['burn', 'poison', 'sleep', 'root', 'confuse', 'chill', 'stun', 'frozen', 'coat']) if (E[k][e] > 0 && !(S.snap[k] > 0)) S.applied[k] = (S.applied[k] ?? 0) + 1;
  };
  return {
    id: 'duel', name: 'Duel',
    hooks: {
      // RULES=player: the player-side rules of damagePlayer on the one who is hit (no damage after a hit or in a dash, Guard)
      modifyDamage(ctx, hit) {
        const S = D.cur; if (!S || hit.enemy !== S.standin) return;
        if (D.mult !== 1) hit.amount *= D.mult; // one number for "a hero hits a hero"
        if (D.rules !== 'player') return;
        const Q = S.other.P;
        if (Q.iframes > 0 || Q.dashT > 0) { hit.amount = 0; S.neg++; S.iframed++; return; }
        if (Q.guardT >= 0) {
          const G = memberCombat(ctx, Q.m), w = hit.cls === 'physical' ? weightClass(S.P.species) : 0;
          if (Q.guardT <= G.guardWindow && w <= weightClass(Q.species)) { hit.amount = 0; Q.guardHit = true; S.neg++; S.parried++; return; }
          hit.amount *= G.braceMult; S.braced++; S.braceNow = true; // Brace: less damage and no knockback
        }
        if (hit.amount > 0) Q.iframes = ctx.rules.player.iframes;
      },
    },
    systems: (list) => {
      const by = Object.fromEntries(list.map((s) => [s.name, s]));
      D.names = list.map((s) => s.name);
      const turn = (S) => [
        sys('duel-sync', (ctx) => sync(ctx, D[S])),
        by.player, by.squad,
        by.grid, by.coats, by.moves, by.projectiles, by.zones,
        sys('duel-readback', (ctx) => readback(ctx, D[S])),
      ];
      const ta = [sys('duel-1', (ctx) => { D.a.input = D.a.stunned ? NO_INPUT : D.a.next; bind(ctx, D.a); }), ...turn('a')];
      const tb = [sys('duel-2', (ctx) => { D.b.input = D.b.stunned ? NO_INPUT : D.b.next; bind(ctx, D.b); }), ...turn('b')];
      return [
        sys('duel-in', (ctx) => { D.a.next = ctx.input; }),
        ...(process.env.ORDER === 'sim' ? [
          // two phases: both bodies move, then both attack what they see, then both take what they were dealt
          sys('duel-sim', (ctx) => {
            const dt = ctx.dt, sides = [D.a, D.b];
            for (const S of sides) { bind(ctx, S); sync(ctx, S); }
            for (const S of sides) { S.input = S.stunned ? NO_INPUT : S.next; bind(ctx, S); by.player.update(ctx, dt); by.squad.update(ctx, dt); }
            for (const S of sides) { bind(ctx, S); place(ctx, S); for (const n of ['grid', 'coats', 'moves', 'projectiles', 'zones']) by[n].update(ctx, dt); }
            for (const S of sides) { bind(ctx, S); readback(ctx, S); }
          })] : process.env.ORDER === 'ba' ? [...tb, ...ta] : process.env.ORDER === 'alt' ? [sys('duel-alt', (ctx) => { const first = ctx.tick & 1 ? ta : tb, second = ctx.tick & 1 ? tb : ta; for (const q of [...first, ...second]) q.update(ctx, ctx.dt); })] : [...ta, ...tb]),
        sys('duel-end', (ctx) => bind(ctx, D.a)),
        ...['bodies', 'weather', 'cells', 'exposure'].map((n) => by[n]).filter(Boolean),
      ];
    },
  };
}

function makeDuel(seed, spA, spB, opts = {}) {
  const D = { rules: opts.rules ?? 'enemy', mult: opts.mult ?? +(process.env.MULT ?? 1) };
  const map = opts.range ? {} : { world: { map: testMap([], 30, [0, 0]) } };
  const ctx = createRun({ seed, species: spA, mode: RANGE, mods: [duelMod(D)], ruleOverrides: map });
  const side = (P, own) => ({
    P, players: [P], E: own ? ctx.enemies : new EnemyPool(ctx.rules.enemy.cap), G: own ? ctx.grid : new Grid(ctx.rules.world.size + 40, ctx.rules.world.gridCell, ctx.rules.enemy.cap),
    Pr: own ? ctx.projectiles : new ProjectilePool(3000), Z: own ? ctx.zones : new ZonePool(400), input: NO_INPUT, next: NO_INPUT, aim: own ? ctx.aim : freshAimState(),
    stats: own ? ctx.stats : { kills: 0, damageDealt: 0, damageTaken: 0, maxHit: 0 }, snap: {}, applied: {},
    dealt: 0, hitTicks: 0, knocks: 0, moved: 0, neg: 0, iframed: 0, parried: 0, braced: 0, ko: false, stunned: false, stunTicks: 0, prev: 0, lcg: (seed * 2654435761 + (own ? 1 : 7919)) >>> 0, guardLeft: 0,
  });
  D.a = side(ctx.player, true);
  const spb = SPECIES_BY_ID[spB];
  D.b = side(makePlayer(ctx, spb), false);
  D.a.other = D.b; D.b.other = D.a;
  ctx.enemies.clear(); ctx.bodies.clear();
  // player 2: the same steps createRun takes for player 1
  D.bind(ctx, D.b);
  recompute(ctx); D.b.P.hp = D.b.P.maxHp; D.b.P.reflex = memberCombat(ctx, D.b.P.m).reflexCharges;
  const kit = heroKit(spb, { fillE: ctx.rules.hero.fillE });
  for (const k of [kit.primary, kit.q, kit.e]) if (k && !D.b.P.learned.has(k)) learnMove(ctx, k);
  const { worldOf, GROUND } = WQ, W = worldOf(ctx), [sx, sz] = W.spawn, half = (opts.dist ?? 10) / 2, ax = opts.range ? 1 : 0;
  // on the test map the two stand on the z axis; on the shipped range along x from the spawn (open ground there)
  for (const [S, k, f] of [[D.a, -half, ax ? Math.PI / 2 : 0], [D.b, half, ax ? -Math.PI / 2 : Math.PI]]) { const P = S.P, x = sx + (ax ? k : 0), z = sz + (ax ? 0 : k); P.x = P.px = x; P.z = P.pz = z; P.y = P.py = W.surfaceAt(x, GROUND, z); P.facing = f; P.safeX = x; P.safeZ = z; P.safeY = P.y; }
  // the stand-ins: each player as an enemy in the pool only the other player's attacks see
  for (const S of [D.a, D.b]) {
    D.bind(ctx, S);
    const O = S.other.P, e = spawnEnemy(ctx, O.species.id, O.x, O.z), E = S.E;
    E.speed[e] = 0; E.dmg[e] = 0; E.spawnT[e] = 5; E.radius[e] = partnerRadius(O.species, ctx.rules); E.tall[e] = partnerHeight(O.species, ctx.rules); E.hover[e] = 0;
    E.x[e] = O.x; E.z[e] = O.z; E.y[e] = O.y; E.maxHp[e] = O.maxHp; E.hp[e] = O.hp;
    S.standin = e;
    S.want = Math.min(7, Math.max(1.2, 0.6 * reachOf(ctx, slotSpec(ctx, 0))));
    S.G.rebuild(E.hi, E.x, E.z, E.alive);
  }
  D.bind(ctx, D.a);
  D.ctx = ctx;
  return D;
}

// ------------------------------------------------------------------ the driver both players share
const fr = Math.fround;
function aimRay(P, Q, rules) {
  const dx = Q.x - P.x, dz = Q.z - P.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
  const ox = P.x - ux * 4, oy = P.y + 2.2, oz = P.z - uz * 4;
  const tx = Q.x - ox, ty = Q.y + partnerHeight(Q.species, rules) * 0.5 - oy, tz = Q.z - oz, L = Math.hypot(tx, ty, tz) || 1;
  return { ox: fr(ox), oy: fr(oy), oz: fr(oz), dx: fr(tx / L), dy: fr(ty / L), dz: fr(tz / L) };
}
function botInput(ctx, S, tick, sign) {
  const P = S.P, Q = S.other.P, dx = Q.x - P.x, dz = Q.z - P.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
  let mx = 0, mz = 0;
  if (d > S.want + 0.4) { mx = ux; mz = uz; } else if (d < S.want - 0.4) { mx = -ux; mz = -uz; }
  const st = process.env.STRAFE ?? 'par';
  const s = st === 'none' ? 0 : ((Math.floor(tick / 100) & 1) ? 1 : -1) * (st === 'point' ? 1 : sign) * 0.6; mx += -uz * s; mz += ux * s;
  let btn = BTN.basic | BTN.a | BTN.b;
  if (process.env.NOGUARD) { /* no Guard */ }
  else if (S.guardLeft > 0) { S.guardLeft--; btn |= BTN.guard; }
  else if (tick % 75 === 0) { S.lcg = (Math.imul(S.lcg, 1664525) + 1013904223) >>> 0; if (S.lcg >>> 30 === 0) S.guardLeft = 24; }
  const aim = aimRay(P, Q, ctx.rules), press = btn & ~S.prev; S.prev = btn;
  return { ...NO_INPUT, mx, mz, btn, press, aim, aimX: Q.x, aimZ: Q.z, aimDev: 'mouse' };
}
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
const mix = (h, v) => { f32[0] = v; return (Math.imul(h ^ u32[0], 16777619)) >>> 0; };

function duel(seed, spA, spB, opts = {}) {
  const D = makeDuel(seed, spA, spB, opts), ctx = D.ctx, limit = (opts.limit ?? 120) * 60;
  let h = 2166136261, t = 0, evs = 0;
  const t0 = performance.now();
  for (; t < limit && !D.a.ko && !D.b.ko; t++) {
    D.b.next = botInput(ctx, D.b, t, -1);
    evs += step(ctx, botInput(ctx, D.a, t, 1)).length;
    for (const S of [D.a, D.b]) { h = mix(h, S.P.x); h = mix(h, S.P.z); h = mix(h, S.P.hp); }
  }
  const ms = performance.now() - t0;
  const pct = (S) => Math.round((100 * S.P.hp) / S.P.maxHp);
  const out = {
    pair: `${spA} v ${spB}`, winner: D.a.ko && D.b.ko ? 'both down' : D.b.ko ? spA + ' (P1)' : D.a.ko ? spB + ' (P2)' : 'time', seconds: +(t / 60).toFixed(2),
    hp: [pct(D.a), pct(D.b)], dealt: [Math.round(D.a.dealt), Math.round(D.b.dealt)], hash: h.toString(16), evs, usPerTick: Math.round((ms * 1000) / t),
    want: [+D.a.want.toFixed(1), +D.b.want.toFixed(1)], kits: [D.a.P.moves.map((m) => m.key + ':' + m.spec.archetype).join(','), D.b.P.moves.map((m) => m.key + ':' + m.spec.archetype).join(',')],
    side: [D.a, D.b].map((S) => ({ hitTicks: S.hitTicks, knocks: S.knocks, moved: S.moved, iframed: S.iframed, parried: S.parried, braced: S.braced, applied: S.applied, stunnedTicks: S.stunTicks })),
    names: D.names,
  };
  disposeRun(ctx);
  return out;
}

// ------------------------------------------------------------------ coverage: one slot, a still target
const TARGET = process.env.TARGET ?? 'charmeleon';
function castInput(ctx, S, slot, tick) {
  const P = S.P, Q = S.other.P, bit = [BTN.basic, BTN.a, BTN.b][slot];
  return { ...NO_INPUT, btn: bit, press: tick === 0 ? bit : 0, aim: aimRay(P, Q, ctx.rules), aimX: Q.x, aimZ: Q.z, aimDev: 'mouse' };
}
function coverDuel(caster, slot, dist, casterIsP2) {
  const D = casterIsP2 ? makeDuel(5, TARGET, caster, { dist }) : makeDuel(5, caster, TARGET, { dist });
  const ctx = D.ctx, C = casterIsP2 ? D.b : D.a, casts = [];
  let after = -1, t = 0;
  for (; t < 360; t++) {
    const inp = castInput(ctx, C, slot, t);
    if (casterIsP2) { D.b.next = inp; step(ctx, NO_INPUT); } else { D.b.next = NO_INPUT; step(ctx, inp); }
    for (const ev of ctx.events) if (ev.t === 'cast') casts.push(ev.archetype);
    if (C.dealt > 0 && after < 0) after = t;
    if (after >= 0 && t > after + 30) break;
    if (D.a.ko || D.b.ko) break;
  }
  const out = { dealt: C.dealt, casts: casts.length, at: after };
  disposeRun(ctx);
  return out;
}
// the shipped game: player 1 against an ordinary enemy that stands still (the reference for "does this slot hurt anything")
function coverBase(caster, slot, dist) {
  const ctx = createRun({ seed: 5, species: caster, mode: RANGE, ruleOverrides: { world: { map: testMap([], 30, [0, 0]) } } });
  ctx.enemies.clear(); ctx.bodies.clear();
  const P = ctx.player, tsp = SPECIES_BY_ID[TARGET];
  P.x = P.px = 0; P.z = P.pz = -dist / 2; P.y = P.py = 0; P.facing = 0;
  const e = spawnEnemy(ctx, TARGET, 0, dist / 2), E = ctx.enemies;
  E.speed[e] = 0; E.dmg[e] = 0; E.spawnT[e] = 5; E.radius[e] = partnerRadius(tsp, ctx.rules); E.tall[e] = partnerHeight(tsp, ctx.rules); E.hover[e] = 0; E.hp[e] = E.maxHp[e] = 1e6;
  E.x[e] = E.px[e] = 0; E.z[e] = E.pz[e] = dist / 2; E.y[e] = E.py[e] = 0;
  ctx.grid.rebuild(E.hi, E.x, E.z, E.alive);
  const S = { P, other: { P: { get x() { return E.x[e]; }, get y() { return E.y[e]; }, get z() { return E.z[e]; }, species: tsp } } };
  let after = -1, casts = 0, t = 0;
  for (; t < 360; t++) {
    for (const ev of step(ctx, castInput(ctx, S, slot, t))) if (ev.t === 'cast') casts++;
    if (E.hp[e] < 1e6 - 1e-3 && after < 0) after = t;
    if (after >= 0 && t > after + 30) break;
  }
  const out = { dealt: 1e6 - E.hp[e], casts, at: after };
  disposeRun(ctx);
  return out;
}

// ------------------------------------------------------------------ main
const MODE = process.env.MODE ?? 'duel', RULES = process.env.RULES ?? 'enemy';
console.log('MODE', MODE, 'RULES', RULES);
if (MODE === 'duel' || MODE === 'det') {
  const pairs = (process.env.PAIRS ?? 'charmander:squirtle,squirtle:charmander,bulbasaur:charmander,pikachu:geodude,tauros:mewtwo,charizard:blastoise').split(',').map((p) => p.split(':'));
  const seed = +(process.env.SEED ?? 3);
  for (const [a, b] of pairs) {
    const r = duel(seed, a, b, { rules: RULES, range: !!process.env.RANGEMAP });
    if (MODE === 'det') { const r2 = duel(seed, a, b, { rules: RULES, range: !!process.env.RANGEMAP }); console.log(r.pair, 'seed', seed, r.winner, r.seconds, 's hash', r.hash, '| again', r2.winner, r2.seconds, 's hash', r2.hash, r.hash === r2.hash && r.seconds === r2.seconds ? 'SAME' : 'DIFFERENT'); continue; }
    if (process.env.VERBOSE) console.log(JSON.stringify(r)); else console.log(`${r.pair} | ${r.winner} | ${r.seconds} s | hp% ${r.hp} | dealt ${r.dealt} | want ${r.want} | ${r.usPerTick} us/tick | hash ${r.hash}\n   P1 ${r.kits[0]} ${JSON.stringify(r.side[0])}\n   P2 ${r.kits[1]} ${JSON.stringify(r.side[1])}`);
  }
}
if (MODE === 'cover') {
  const from = +(process.env.FROM ?? 0), to = +(process.env.TO ?? PROTOTYPE.length), DIST = [5, 1.8, 10];
  const rows = [];
  for (const id of PROTOTYPE.slice(from, to)) {
    const kit = heroKit(SPECIES_BY_ID[id], { fillE: true }), keys = [kit.primary, kit.q, kit.e];
    // the run learns a key once: the slot index is its place among the distinct keys
    const learned = []; for (const k of keys) if (k && !learned.includes(k)) learned.push(k);
    for (let slot = 0; slot < learned.length; slot++) {
      const r = { id, slot, key: learned[slot] };
      for (const [name, fn] of [['base', (d) => coverBase(id, slot, d)], ['p1', (d) => coverDuel(id, slot, d, false)], ['p2', (d) => coverDuel(id, slot, d, true)]]) {
        let best = { dealt: 0, casts: 0 }, at = 0;
        for (const d of DIST) { let x; try { x = fn(d); } catch (err) { x = { dealt: 0, casts: 0, err: String(err).slice(0, 120) }; } if (x.err) best.err = x.err; if (x.dealt > best.dealt || x.casts > best.casts) { best = { ...best, ...x }; at = d; } if (x.dealt > 0) break; }
        r[name] = +best.dealt.toFixed(1); r[name + 'C'] = best.casts; r[name + 'D'] = at; if (best.err) r[name + 'E'] = best.err;
      }
      rows.push(r);
    }
  }
  const { compileMove } = await import(R + 'src/sim/moves.ts');
  const { defaultRules } = await import(R + 'src/rules/defaults.ts');
  for (const r of rows) { const s = compileMove(defaultRules, r.key); console.log(['ROW', r.id, r.slot, r.key, s.archetype, s.cls, r.base, r.p1, r.p2, r.baseC, r.p1C, r.p2C, r.baseD, r.p1D, r.p2D, r.baseE ?? r.p1E ?? r.p2E ?? ''].join('\t')); }
}
if (MODE === 'mirror') {
  // side bias: the same Pokémon on both sides, many seeds
  for (const id of (process.env.PAIRS ?? 'charmander,pikachu,squirtle,geodude').split(',')) {
    let p1 = 0, p2 = 0, both = 0, time = 0, secs = 0;
    const n = +(process.env.N ?? 40);
    for (let seed = 1; seed <= n; seed++) { const r = duel(seed, id, id, { rules: RULES, limit: 60 }); secs += r.seconds; if (r.winner === 'both down') both++; else if (r.winner === 'time') time++; else if (r.winner.includes('P1')) p1++; else p2++; }
    console.log('MIRROR', id, 'seeds', n, 'P1 wins', p1, 'P2 wins', p2, 'both down', both, 'time', time, 'mean s', (secs / n).toFixed(2));
  }
}
if (MODE === 'kinds') {
  // every attack kind the sim implements, one move each, cast by player 1 and by player 2 (caster: charmander's body)
  const { ARCHETYPES, classify, compileMove } = await import(R + 'src/sim/moves.ts');
  const { MOVE_BY_KEY } = await import(R + 'src/rules/moves.ts');
  const inKits = new Set(PROTOTYPE.flatMap((id) => { const k = heroKit(SPECIES_BY_ID[id], { fillE: true }); return [k.primary, k.q, k.e].filter(Boolean).map((m) => classify(MOVE_BY_KEY[m])); }));
  const kinds = Object.keys(ARCHETYPES);
  console.log('kinds', kinds.length, kinds.join(','), '| in kits', [...inKits].join(','));
  for (const kind of kinds) {
    const keys = Object.keys(MOVE_BY_KEY).filter((k) => classify(MOVE_BY_KEY[k]) === kind).slice(0, +(process.env.PER ?? 2));
    for (const key of keys) {
      const res = [];
      for (const p2 of [false, true]) {
        let best = { dealt: 0, casts: 0, buff: 0, heal: 0 };
        for (const dist of [5, 1.8, 10]) {
          const D = p2 ? makeDuel(5, TARGET, 'charmander', { dist }) : makeDuel(5, 'charmander', TARGET, { dist });
          const ctx = D.ctx, C = p2 ? D.b : D.a;
          C.P.moves.length = 0; C.P.moves.push({ key, level: 1, cd: 0, spec: compileMove(ctx.rules, key) });
          C.P.hp = C.P.maxHp * 0.5;
          let casts = 0, buff = 0, hp0 = C.P.hp, zones = 0, w = '';
          try {
            for (let t = 0; t < 360; t++) {
              const inp = castInput(ctx, C, 0, t);
              if (p2) { D.b.next = inp; step(ctx, NO_INPUT); } else { D.b.next = NO_INPUT; step(ctx, inp); }
              for (const ev of ctx.events) if (ev.t === 'cast') casts++;
              if (C.P.buffT > 0) buff = 1;
              if (ctx.weather.element) w = ctx.weather.element;
            }
          } catch (err) { best.err = String(err).slice(0, 100); }
          const x = { dealt: C.dealt, casts, buff, heal: C.P.hp - hp0, w, dist };
          disposeRun(ctx);
          if (x.dealt > best.dealt || (!best.dealt && x.casts > best.casts)) best = { ...best, ...x };
          if (x.dealt > 0) break;
        }
        res.push(best);
      }
      console.log(['KIND', kind, inKits.has(kind) ? 'kit' : 'no-kit', key, MOVE_BY_KEY[key].cls, 'P1', res[0].dealt.toFixed(1), 'casts', res[0].casts, 'buff', res[0].buff, 'heal', res[0].heal.toFixed(1), res[0].w ?? '', 'P2', res[1].dealt.toFixed(1), 'casts', res[1].casts, 'buff', res[1].buff, 'heal', res[1].heal.toFixed(1), res[1].w ?? '', res[0].err ?? res[1].err ?? ''].join(' '));
    }
  }
}
