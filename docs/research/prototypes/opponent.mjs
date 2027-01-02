// Throwaway prototype, kept as a record (docs/research/prototypes/README.md). Nothing in the game or the tests uses it.
// An opponent that fights with its own kit: a second Player with its own pools, wired in as one Mod; no file of src/ changes.
//   node --import tsx docs/research/prototypes/opponent.mjs          three duels, each played twice
//   node --import tsx docs/research/prototypes/opponent.mjs cover    every hero slot, cast from both sides
const R = process.cwd() + '/'; // run it from the repository root
await import(R+'tests/setup/physics.ts'); await import(R+'tests/setup/nav.ts');
const I=(p)=>import(R+p);
const { createRun, step, disposeRun } = await I('src/sim/run.ts');
const { RANGE } = await I('src/mods/index.ts');
const { NO_INPUT, BTN, freshAimState } = await I('src/sim/types.ts');
const { EnemyPool, ProjectilePool, ZonePool, PK, ZK } = await I('src/sim/pools.ts');
const { Grid } = await I('src/core/grid.ts');
const { CapLog } = await I('src/sim/caplog.ts');
const { newContactStats } = await I('src/sim/contacts.ts');
const { makePlayer, learnMove, recompute } = await I('src/sim/progression.ts');
const { heroKit, PROTOTYPE } = await I('src/rules/heroes.ts');
const { SPECIES, SPECIES_BY_ID } = await I('src/rules/species.ts');
const { spawnEnemy } = await I('src/sim/enemies.ts');
const { onHpLoss } = await I('src/sim/squad.ts');
const { playerSystem, guardWeight, deflecting } = await I('src/sim/player.ts');
const { movesSystem, aimDir, compileMove } = await I('src/sim/moves.ts');
const { projectileSystem, zoneSystem } = await I('src/sim/effects.ts');
const { launchShot, interceptPass } = await I('src/sim/capabilities.ts');
const { coatSystem } = await I('src/sim/coats.ts');
const { exposureSystem } = await I('src/sim/hazards.ts');
const { moveBodyBy } = await I('src/sim/locomotion.ts');
const { worldOf, GROUND } = await I('src/sim/worldquery.ts');
const { memberCombat } = await I('src/sim/balance.ts');
const { partnerRadius, partnerHeight, partnerFootprint } = await I('src/rules/sizing.ts');
const { testMap } = await I('tests/fixtures/testmaps.ts');
const { Eyepiece } = await I('tests/fixtures/aimscene.ts');
const { replayHash } = await I('src/sim/checksum.ts');

//PROTO-BEGIN
const AIL = ['kx','kz','burn','poison','sleep','root','confuse','chill','stun','dot','frozen','ccAcc','ccImmune','coat','coatDeep','coatT','coatIcd'];
/** one mod: no file of src/sim changes. opts: { species2, iframes, guard, drive(side, duel) -> InputFrame } */
function duelMod(opts) {
  const D = { sides: null, opts, log: { parry: 0, brace: 0, deflect: 0, iframe: 0, dodge: 0, cancel: 0, hits: 0 } };
  const makeSide = (ctx, n) => ({ n, ctx, P: ctx.player, foe: null, st: -1, hp0: 0, x0: 0, z0: 0, pend: null });
  /** the body of side S's opponent in S's own enemy pool: what S's attacks, aim and collision see */
  function mirror(S) {
    const E = S.ctx.enemies, i = S.st, P = S.foe.P, r = S.ctx.rules;
    E.px[i] = E.x[i]; E.py[i] = E.y[i]; E.pz[i] = E.z[i];
    E.x[i] = P.x; E.y[i] = P.y; E.z[i] = P.z; E.vx[i] = P.vx; E.vz[i] = P.vz; E.facing[i] = P.facing; E.kx[i] = E.kz[i] = 0;
    E.radius[i] = partnerRadius(P.species, r); E.tall[i] = partnerHeight(P.species, r); E.foot[i] = partnerFootprint(P.species, r);
    E.species[i] = SPECIES.indexOf(P.species); E.spawnT[i] = 1; E.hover[i] = 0; E.maxHp[i] = P.maxHp; E.hp[i] = P.hp;
    S.hp0 = E.hp[i]; S.x0 = E.x[i]; S.z0 = E.z[i];
  }
  /** a blocked hit leaves no knockback, status or coat: put back what the stand-in had before it */
  function undo(S) { if (S.pend) { const E = S.ctx.enemies; for (const k in S.pend) E[k][S.st] = S.pend[k]; S.pend = null; } }
  const snap = (S, keys) => { const o = {}; for (const k of keys) o[k] = S.ctx.enemies[k][S.st]; S.pend = o; };
  /** the defender's own rules on a hit, at the one hook every player attack passes (sim/combat.ts damageEnemy) */
  function onHit(ctx, h) {
    const S = D.sides?.find((s) => s.ctx === ctx); if (!S || h.enemy !== S.st) return;
    undo(S);
    const T = S.foe.P, C = memberCombat(S.foe.ctx, T.m);
    if (T.dashT > 0 && T.reflexDash) { D.log.dodge++; h.amount = 0; snap(S, AIL); return; }
    if (opts.iframes && T.iframes > 0) { D.log.iframe++; h.amount = 0; snap(S, AIL); return; }
    if (T.guardT >= 0) {
      if (T.guardT <= C.guardWindow && guardWeight(ctx) <= guardWeight(S.foe.ctx)) {
        D.log.parry++; T.guardHit = true; h.amount = 0; snap(S, AIL);
        S.foe.ctx.events.push({ t: 'parry', x: T.x, z: T.z, enemy: -1 });
        return;
      }
      D.log.brace++; h.amount *= C.braceMult; snap(S, ['kx', 'kz']);
      S.foe.ctx.events.push({ t: 'brace', x: T.x, z: T.z, amount: h.amount });
    }
    if (h.amount > 0) D.log.hits++;
    if (opts.iframes && h.amount > 0) T.iframes = S.ctx.rules.player.iframes;
  }
  /** a timed Guard sends the other side's shot back: it moves to the guard's own pool */
  function deflect(S) {
    const A = S.ctx.projectiles, F = S.foe, B = F.ctx.projectiles, T = F.P;
    if (!deflecting(F.ctx)) return;
    const ph = partnerHeight(T.species, S.ctx.rules), pr = partnerRadius(T.species, S.ctx.rules);
    for (let i = 0; i < A.hi; i++) {
      if (!A.alive[i] || A.kind[i] === PK.lob || A.kind[i] === PK.orbit || A.heldT[i] > 0 || A.weight[i] > guardWeight(F.ctx)) continue;
      const dx = T.x - A.x[i], dz = T.z - A.z[i], rr = A.radius[i] + pr + 0.9;
      if (dx * dx + dz * dz > rr * rr || Math.abs(T.y + ph / 2 - A.y[i]) > 1 + ph / 2) continue;
      const j = copyShot(A, i, B); if (j < 0) continue;
      B.src[j] = SPECIES.indexOf(S.P.species);
      const [ux, uz] = aimDir(F.ctx, -dx, -dz);
      launchShot(F.ctx, j, ux, uz); A.kill(i); T.guardHit = true; D.log.deflect++;
      F.ctx.events.push({ t: 'deflect', x: B.x[j], z: B.z[j], element: 'plain' });
    }
  }
  function copyShot(A, i, B) {
    const j = B.spawn(); if (j < 0) return -1;
    for (const k of Object.keys(A)) if (ArrayBuffer.isView(A[k]) && A[k].length === A.cap && k !== 'alive') B[k][j] = A[k][i];
    return j;
  }
  /** the other side's shots as hostile ghosts while S casts: Push, Hold and shot-against-shot then work as written */
  function withGhosts(S, run) {
    const A = S.foe.ctx.projectiles, B = S.ctx.projectiles, g = [];
    for (let i = 0; i < A.hi; i++) if (A.alive[i] && !(A.heldT[i] > 0) && A.kind[i] !== PK.lob && A.kind[i] !== PK.orbit) {
      const j = copyShot(A, i, B); if (j < 0) continue;
      B.kind[j] = PK.hostile; B.traj[j] = 0; B.src[j] = SPECIES.indexOf(S.foe.P.species); g.push([i, j, B.pierce[j]]);
    }
    run(); interceptPass(S.ctx);
    for (const [i, j] of g) {
      if (B.alive[j] && B.kind[j] === PK.hostile) { A.pierce[i] = B.pierce[j]; B.kill(j); } // untouched
      else { A.kill(i); D.log.cancel++; } // cancelled, or now S's own
    }
  }
  /** the conditions S's attacks put on the stand-in, as the input and the speed of the real opponent */
  function conditions(F, inp) {
    const S = F.foe, E = S.ctx.enemies, i = S.st, P = F.P, dt = F.ctx.dt;
    const down = E.sleep[i] > 0 || E.stun[i] > 0 || E.frozen[i] > 0;
    if (down || E.root[i] > 0) P.rootT = Math.max(P.rootT, dt * 1.5);
    if (E.chill[i] > 0) P.paraT = Math.max(P.paraT, dt * 1.5);
    if (E.confuse[i] > 0) { const a = Math.sin(F.ctx.time * 3) * Math.PI; inp = { ...inp, mx: Math.sin(a), mz: Math.cos(a) }; }
    return down ? { ...inp, btn: 0, press: 0, dash: false, jump: false } : inp;
  }
  /** timers and damage over time of the stand-in (sim/enemies.ts does this for real enemies) */
  function tickStand(S, dt) {
    const E = S.ctx.enemies, i = S.st; if (!E.alive[i]) return;
    if (E.burn[i] > 0 || E.poison[i] > 0) { E.burn[i] -= dt; E.poison[i] -= dt; E.hp[i] -= E.dot[i] * dt; if (E.burn[i] <= 0 && E.poison[i] <= 0) E.dot[i] = 0; }
    for (const k of ['sleep', 'root', 'stun', 'chill', 'confuse', 'flash']) if (E[k][i] > 0) E[k][i] -= dt;
  }
  /** what S did to the stand-in this tick goes to the real opponent */
  function settle(S) {
    undo(S);
    const E = S.ctx.enemies, i = S.st, F = S.foe, T = F.P, r = S.ctx.rules;
    const lost = S.hp0 - (E.alive[i] ? E.hp[i] : Math.min(0, E.hp[i])), vx = E.x[i] - S.x0, vz = E.z[i] - S.z0;
    T.kx += E.kx[i]; T.kz += E.kz[i];
    if (vx || vz) moveBodyBy(worldOf(F.ctx), T, vx, 0, vz, r.player.stepHeight, E.foot[i], E.tall[i]);
    if (lost < 0) T.hp = Math.min(T.maxHp, T.hp - lost);
    else if (lost > 0 && !T.m.fainted) {
      T.hp = Math.max(0, T.hp - lost); T.hurtFlash = 0.25; F.ctx.stats.damageTaken += lost;
      F.ctx.events.push({ t: 'playerHurt', amount: lost, x: T.x, z: T.z });
      onHpLoss(F.ctx, lost);
    }
  }
  const swapTeams = (ctx) => { const B = ctx.bodies; for (let b = 0; b < B.hi; b++) if (B.team[b]) B.team[b] = 3 - B.team[b]; };
  function start(ctx) {
    const c2 = Object.create(ctx), rules = ctx.rules;
    Object.assign(c2, { player: makePlayer({ rules }, SPECIES_BY_ID[opts.species2]), enemies: new EnemyPool(4), projectiles: new ProjectilePool(600), zones: new ZonePool(100),
      grid: new Grid(rules.world.size + 40, rules.world.gridCell, 4), events: [], input: NO_INPUT, aim: freshAimState(), stats: { kills: 0, damageDealt: 0, damageTaken: 0, maxHit: 0 },
      state: 'play', stateTimer: 0, recap: null, targets: null, objective: null, caplog: new CapLog(rules.caps.logSize), contactStats: newContactStats() });
    c2.players = [c2.player]; recompute(c2); c2.player.hp = c2.player.maxHp;
    const kit = heroKit(c2.player.species, { fillE: rules.hero.fillE });
    for (const k of [kit.primary, kit.q, kit.e]) if (k && !c2.player.learned.has(k)) learnMove(c2, k);
    const P = ctx.player, Q = c2.player;
    Q.x = Q.px = P.x; Q.z = Q.pz = P.z + 10; Q.y = Q.py = worldOf(ctx).surfaceAt(Q.x, GROUND, Q.z); Q.facing = Math.PI;
    const A = makeSide(ctx, 1), B = makeSide(c2, 2); A.foe = B; B.foe = A; D.sides = [A, B];
    for (const S of D.sides) S.st = spawnEnemy(S.ctx, S.foe.P.species.id, S.foe.P.x, S.foe.P.z);
  }
  const duelSystem = (shared, own) => ({ name: 'duel', update(ctx, dt) {
    if (!D.sides) start(ctx);
    const [A, B] = D.sides;
    B.ctx.events.length = 0;
    for (const S of D.sides) mirror(S);
    for (const S of D.sides) S.ctx.input = conditions(S, opts.drive(S, D));
    for (const S of D.sides) {
      const c = S.ctx, run = (n) => own[n].update(c, dt);
      if (S === B) { swapTeams(ctx); if (ctx.weather.t > 0) ctx.weather.t += dt; }
      S.ctx.grid.rebuild(c.enemies.hi, c.enemies.x, c.enemies.z, c.enemies.alive);
      run('player'); run('squad'); run('evolution');
      tickStand(S, dt); coatSystem.update(c, dt);
      withGhosts(S, () => { if (c.state === 'play') run('moves'); });
      deflect(S);
      run('projectiles'); withGhosts(S, () => run('zones'));
      if (S === B) swapTeams(ctx);
    }
    for (const s of shared) s.update(ctx, dt);
    const keep = B.ctx.enemies; B.ctx.enemies = NONE; exposureSystem.update(B.ctx, dt); B.ctx.enemies = keep; // water and lava for player 2
    for (const S of D.sides) settle(S);
  } });
  const NONE = new EnemyPool(1);
  D.mod = { id: 'duel', name: 'Duel', hooks: { modifyDamage: onHit },
    systems: (list) => { const own = Object.fromEntries(list.map((s) => [s.name, s])); return [duelSystem(list.filter((s) => ['bodies', 'weather', 'cells', 'exposure'].includes(s.name)), own)]; } };
  return D;
}
//PROTO-END

// ------------------------------------------------ measuring code
/** the camera ray of the game's rig, its direction turned so that the crosshair is on the opponent's middle */
const eyes = new WeakMap();
function rayAt(S, lead = 0) {
  let e = eyes.get(S); if (!e) eyes.set(S, e = new Eyepiece(S.ctx));
  const P = S.P, T = S.foe.P, tx = T.x + T.vx * lead, tz = T.z + T.vz * lead, ty = T.y + partnerHeight(T.species, S.ctx.rules) / 2;
  const a = e.ray(Math.atan2(tx - P.x, tz - P.z), 6);
  const dx = tx - a.ox, dy = ty - a.oy, dz = tz - a.oz, L = Math.hypot(dx, dy, dz), f = Math.fround;
  S.flat = [tx, tz]; // the flat aim point: thrown moves use it, not the ray
  return { ox: a.ox, oy: a.oy, oz: a.oz, dx: f(dx / L), dy: f(dy / L), dz: f(dz / L) };
}
const frame = (S, ray, btn, press, mx = 0, mz = 0) => ({ ...NO_INPUT, mx, mz, btn, press, aim: ray, aimX: S.flat[0], aimZ: S.flat[1], aimDev: 'mouse' });
const MELEE = new Set(['strike', 'dash', 'cone', 'spin', 'nova', 'aura', 'trail']);
/** the duelist: keep a distance, circle, aim, hold the three moves, sometimes guard */
function duelist(S) {
  const P = S.P, T = S.foe.P, c = S.ctx, s = P.moves[0].spec;
  const dx = T.x - P.x, dz = T.z - P.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
  const keep = MELEE.has(s.archetype) ? partnerRadius(P.species, c.rules) + partnerRadius(T.species, c.rules) + 0.6 : Math.min(9, s.range * 0.6);
  const f = d > keep + 0.5 ? 1 : d < keep - 0.5 ? -1 : 0, side = Math.sin(c.tick / 47 + S.n * 2.1) > 0 ? 0.6 : -0.6;
  const g = S.nog ? 1e9 : (c.tick + S.n * 71) % 190;
  const ray = rayAt(S, s.speed > 0 && !MELEE.has(s.archetype) ? d / s.speed : 0);
  const btn = BTN.basic | BTN.a | BTN.b | (g < 12 ? BTN.guard : 0);
  return frame(S, ray, btn, 0, ux * f - uz * side, uz * f + ux * side);
}
function coverage(part, parts) {
  const NC = { damage: { critChance: 0 } }, BITS = [BTN.basic, BTN.a, BTN.b];
  const pos = (P, x, z, f) => { P.x = P.px = x; P.z = P.pz = z; P.vx = P.vz = 0; P.facing = f; };
  const btnOf = (t, slot) => (t >= 20 && t < 200 ? BITS[slot] : 0);
  function one(id, slot, who, foe, dist) { // who: 1 or 2 the caster's side; 0 = today, against an ordinary enemy
    let first = 0, lost = 0, cast = false, n = 0, err = '';
    if (who === 0) {
      const ctx = createRun({ seed: 1, species: id, mode: RANGE, ruleOverrides: { ...FLAT, ...NC } }); pos(ctx.player, 0, 0, 0);
      const e = spawnEnemy(ctx, foe, 0, dist), E = ctx.enemies; E.speed[e] = 0; E.dmg[e] = 0; E.attackCd[e] = 1e9; E.z[e] = E.pz[e] = dist; E.x[e] = 0;
      const S = { ctx, P: ctx.player, foe: { P: { get x() { return E.x[e]; }, get y() { return E.y[e]; }, get z() { return E.z[e]; }, vx: 0, vz: 0, species: SPECIES_BY_ID[foe] } } };
      for (n = 0; n < 420 && !first; n++) { const b = btnOf(n, slot); for (const ev of step(ctx, frame(S, rayAt(S), b, n === 20 ? b : 0))) { if (ev.t === 'cast') cast = true; if (ev.t === 'hit' && ev.amount > 0 && !first) first = ev.amount; } }
      disposeRun(ctx); return { first, ok: first > 0, cast, n };
    }
    const drive = (S) => { const b = S.n === who ? btnOf(n, slot) : 0; return frame(S, rayAt(S), b, n === 20 ? b : 0); };
    const { D, ctx } = newDuel(who === 1 ? id : foe, who === 1 ? foe : id, { iframes: false, drive, rules: NC });
    step(ctx); const C = D.sides[who - 1], T = C.foe; pos(C.P, 0, 0, 0); pos(T.P, 0, dist, Math.PI);
    for (n = 1; n < 420 && !(lost > 0); n++) { const h = T.P.hp; step(ctx); if (T.P.hp < h - 0.01) lost += h - T.P.hp; for (const ev of C.ctx.events) { if (ev.t === 'cast') cast = true; if (ev.t === 'hit' && ev.amount > 0 && !first) first = ev.amount; } }
    disposeRun(ctx); return { first, ok: lost > 0, cast, n };
  }
  const best = (id, slot, who, spec) => { let cast = false; for (const foe of ['tauros', 'squirtle']) for (const d of [1.9, Math.max(2.5, Math.min(8, spec.range * 0.55))]) { const r = one(id, slot, who, foe, d); cast ||= r.cast; if (r.ok) return { ...r, foe, d }; } return { ok: false, cast }; };
  const x = createRun({ seed: 1, species: 'charmander', mode: RANGE, ruleOverrides: FLAT }), rules = x.rules; let N = 0, cmp = 0, same = 0; const ok = [0, 0, 0], fail = {}, diff = [], kinds = {};
  for (let h = part; h < PROTOTYPE.length; h += parts) { const id = PROTOTYPE[h], k = heroKit(SPECIES_BY_ID[id], { fillE: true }); [k.primary, k.q, k.e].forEach((key, slot) => { if (!key) return; N++; const s = compileMove(rules, key);
    const r = [0, 1, 2].map((w) => best(id, slot, w, s)); r.forEach((q, i) => { if (q.ok) ok[i]++; }); const K = (kinds[s.archetype] ??= [0, 0, 0, 0]); K[0]++; r.forEach((q, i) => { if (q.ok) K[i + 1]++; });
    if (r.every((q) => q.ok) && r[0].d === r[1].d && r[1].d === r[2].d && r[0].foe === r[1].foe && r[1].foe === r[2].foe) { cmp++; if (Math.abs(r[1].first - r[2].first) < 0.01 && Math.abs(r[0].first - r[1].first) < 0.01) same++; else diff.push(`${id}.${key}(${s.archetype}) ${r.map((q) => q.first.toFixed(1)).join('/')}`); }
    if (!r.every((q) => q.ok)) { const g = `${s.archetype} ${s.cls} dmg${s.dmg > 0 ? s.dmg.toFixed(0) : 0} power${s.power} hit[today,p1,p2]=${r.map((q) => +q.ok).join('')} cast=${r.map((q) => +q.cast).join('')}`; (fail[g] ??= []).push(id + '.' + key); } }); }
  return { part, N, ok, cmp, same, kinds, diff, fail };
}
const FLAT = { world: { map: testMap([], 40, [0, -5]) } };
function newDuel(a, b, { seed = 1, iframes = true, drive = duelist, flat = true, rules = {} } = {}) {
  const D = duelMod({ species2: b, iframes, drive });
  const ctx = createRun({ seed, species: a, mode: RANGE, mods: [D.mod], ruleOverrides: flat ? { ...FLAT, ...rules } : rules });
  return { D, ctx };
}
function playDuel(a, b, o = {}) {
  const { D, ctx } = newDuel(a, b, o); const max = (o.max ?? 120) * 60; const t0 = performance.now(); let t = 0; let h = 0;
  for (; t < max; t++) { step(ctx); if (o.hash && t % 60 === 0) h = (Math.imul(h, 31) + replayHash(ctx) + replayHash(D.sides[1].ctx)) >>> 0; const f = D.sides.map((s) => s.P.m.fainted); if (f[0] || f[1]) break; }
  const [A, B] = D.sides, r = { pair: a + ' v ' + b, win: A.P.m.fainted && B.P.m.fainted ? 'draw' : B.P.m.fainted ? a : A.P.m.fainted ? b : 'none', s: +((t + 1) / 60).toFixed(2), hp: [+A.P.hp.toFixed(1), +B.P.hp.toFixed(1)], max: [+A.P.maxHp.toFixed(0), +B.P.maxHp.toFixed(0)], log: { ...D.log }, h, msTick: +((performance.now() - t0) / (t + 1)).toFixed(3) };
  disposeRun(ctx); return r;
}

// ------------------------------------------------ what to run
if (process.argv[2] === 'cover') console.log(JSON.stringify(coverage(0, 1)));
else for (const [a, b] of [['charmander', 'squirtle'], ['charizard', 'blastoise'], ['tauros', 'tauros']]) { const x = playDuel(a, b, { hash: true }), y = playDuel(a, b, { hash: true }); console.log(x.pair, '| winner', x.win, '|', x.s, 's | same again:', x.h === y.h, '|', JSON.stringify(x.log)); }
