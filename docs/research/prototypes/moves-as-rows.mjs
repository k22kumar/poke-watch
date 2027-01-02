// Throwaway prototype, kept as a record (docs/research/prototypes/README.md). Nothing in the game or the tests uses it.
// Six moves as rows of data, and the small runner that reads them: wired in as one Mod; no file of src/ changes.
//   node --import tsx docs/research/prototypes/moves-as-rows.mjs

// ---------------------------------------------------------------- setup
const R = process.cwd() + '/'; // run it from the repository root
await import(R + 'tests/setup/physics.ts'); await import(R + 'tests/setup/nav.ts');
const { createRun, step, disposeRun } = await import(R + 'src/sim/run.ts');
const { RANGE } = await import(R + 'src/mods/index.ts');
const { ARCHETYPES, compileMove } = await import(R + 'src/sim/moves.ts');
const { MOVE_BY_KEY, archetypeOverrides } = await import(R + 'src/rules/moves.ts');
const { damageEnemy, healPlayer } = await import(R + 'src/sim/combat.ts');
const { fanTurn } = await import(R + 'src/sim/attacktrace.ts');

// ---------------------------------------------------------------- runner
// ---- blocks: what a row may name. c = the cast, f = the effect's row entry, h = the hit (moment `hit` only)
const BLOCKS = {
  hop: (c, f) => c.caster.hop(-c.dx, -c.dz, f.back),
  grow: (c, f) => { c.spec = { ...c.spec, dmg: c.spec.dmg * f.steps[Math.min(c.mem.streak, f.steps.length - 1)] }; },
  streak: (c, f) => { c.mem.streak = f.to ?? c.mem.streak + 1; },
  healShare: (c, f) => c.caster.heal(c.caster.maxHp() * f.share),
  slow: (c, f, h) => h.target.slow(f.for),
  ready: (c) => c.caster.ready(),
  split: (c, f) => { for (const s of c.ended.splice(0)) c.pieces(s, f); },
  // a lasting effect on the body hit: its `tick` list runs every `every` s for `for` s; a second hit starts it again
  attach: (c, f, h) => c.attach(f, h),
  drain: (c, f, h) => c.caster.heal(h.target.hurt(f.dmg, c.spec) * f.give),
};
const COAST = 1.3; // m the body still slides after a scripted move of any length ends
// ---- the caster a row sees. An opponent's view would offer the same names
function playerView(ctx, slot) {
  const P = ctx.player;
  return {
    id: 'player',
    at: () => [P.x, P.z],
    alive: () => !P.m.fainted,
    maxHp: () => P.maxHp,
    ready: () => { P.moves[slot].cd = 0; },
    heal: (n) => healPlayer(ctx, n),
    hop(dx, dz, dist) {
      const L = Math.hypot(dx, dz) || 1;
      for (let z = 0; z < ctx.zones.hi; z++) if (ctx.zones.alive[z] && ctx.zones.attach[z]) ctx.zones.kill(z); // the charge's own hit zone rides the body
      P.dashDx = dx / L; P.dashDz = dz / L; P.dashT = (dist - COAST) / ctx.rules.player.dashSpeed; P.reflexDash = true; P.dashMove = ''; P.dashKnock = 0;
    },
  };
}
// ---- the target a row sees (an enemy; the player as a target would be a second one on damagePlayer)
function enemyTarget(ctx, e) {
  const E = ctx.enemies, gen = E.gen[e];
  const here = () => E.alive[e] === 1 && E.gen[e] === gen;
  return {
    id: e + ':' + gen, here,
    slow: (t) => { E.chill[e] = Math.max(E.chill[e], t); }, // the sim's one slow: half speed, a literal in enemies.ts
    hurt(dmg, s) { const hp = E.hp[e]; return Math.min(hp, damageEnemy(ctx, e, dmg, { element: s.element, cls: s.cls, ailment: 'knock', chance: 0, knock: 0, kx: 0, kz: 0, drain: 0, depth: 0, source: s.key })); },
  };
}
// ---- a shot's fields at its end, and new shots made from them (the sim can only spawn from the player's own aim)
const CLEAR = 0.5;
const fields = (Pr) => Object.keys(Pr).filter((k) => ArrayBuffer.isView(Pr[k]) && Pr[k].length === Pr.cap && k !== 'alive' && k !== 'hitN');
function snapshot(ctx, i, struck) {
  const Pr = ctx.projectiles, end = ctx.events.findLast((v) => v.t === 'shotEnd');
  return { at: Object.fromEntries(fields(Pr).map((k) => [k, Pr[k][i]])), back: end?.why === 'world', struck: [...struck] };
}
function pieces(ctx, s, f) {
  const Pr = ctx.projectiles, a = s.at, v = Math.hypot(a.vx, a.vy, a.vz), m = (s.back ? -1 : 1) / v;
  if (s.back) { a.x += a.vx * m * CLEAR; a.y += a.vy * m * CLEAR; a.z += a.vz * m * CLEAR; } // off the surface it ended on
  for (let k = 0; k < f.n; k++) {
    const i = Pr.spawn();
    if (i < 0) return;
    for (const key in a) Pr[key][i] = a[key];
    const u = fanTurn(ctx, a.vx * m, a.vy * m, a.vz * m, (k - (f.n - 1) / 2) * f.fan);
    Pr.vx[i] = u.x * v; Pr.vy[i] = u.y * v; Pr.vz[i] = u.z * v;
    Pr.ox[i] = a.x; Pr.oy[i] = a.y; Pr.oz[i] = a.z;
    Pr.dmg[i] = (a.dmg * f.share) / f.n; Pr.pierce[i] = 0; Pr.t[i] = 0;
    Pr.rem[i] = f.range; Pr.life[i] = Pr.maxLife[i] = f.range / v;
    for (const e of s.struck) Pr.markHit(i, e, Infinity); // a piece passes what the shot itself struck
  }
}
// ---- the runner
function rowMod(rows) {
  const live = [], shotOf = new Map(), zoneOf = new Map(), mems = new Map(), lasting = new Map();
  let now = null, mark = null;
  for (const [key, r] of Object.entries(rows)) { MOVE_BY_KEY[key] = { key, ...r.move }; archetypeOverrides[key] = r.deliver; }
  for (const a of Object.values(ARCHETYPES)) {
    const cast = a.cast;
    a.cast = (ctx, s, slot) => (rows[s.key] && ctx.rowRun === live ? begin(ctx, cast, rows[s.key], s, slot) : cast(ctx, s, slot));
  }
  function begin(ctx, cast, row, spec, slot) {
    const caster = playerView(ctx, slot), [x0, z0] = caster.at();
    const id = caster.id + '|' + spec.key;
    if (!mems.has(id)) mems.set(id, { streak: 0, casts: 0 }); // what this caster's move remembers between casts
    const c = now = { ctx, row, spec, slot, caster, mem: mems.get(id), x0, z0, dx: 0, dz: 1, fresh: [], struck: new Set(), parts: 0, landed: false, serial: 0, ended: [],
      // the pieces are a cast of their own, with the effects the row gives them (`on`) or none
      pieces: (s, f) => { now = { ...c, row: { on: f.on ?? {} }, fresh: [], struck: new Set(), parts: 0, landed: false, ended: [] }; pieces(ctx, s, f); live.push(now); now = null; },
      attach: (f, h) => lasting.set(h.target.id + '|' + id, { c, f, h, next: ctx.time + f.every, left: Math.round(f.for / f.every) }) };
    fire(c, 'start');
    const ok = cast(ctx, c.spec, slot);
    now = null;
    if (!ok) return false;
    const ev = ctx.events.findLast((e) => e.t === 'cast'), L = Math.hypot(ev.tx - x0, ev.tz - z0) || 1;
    c.dx = (ev.tx - x0) / L; c.dz = (ev.tz - z0) / L;
    if (c.spec.archetype === 'dash') c.serial = ctx.player.dashSerial;
    c.mem.casts++;
    live.push(c);
    return true;
  }
  // the two conditions a row may put on an effect
  const holds = (c, f) => (f.atStreak === undefined || f.atStreak === c.mem.streak) && (f.everyCast === undefined || c.mem.casts % f.everyCast === 0);
  const run = (c, list, h) => { for (const f of list ?? []) if (holds(c, f)) BLOCKS[f.do](c, f, h); };
  const fire = (c, moment, h) => run(c, c.row.on[moment], h);
  // which cast a hit belongs to: the one striking now, the shot marked just before, or the charge the enemy was marked with
  function owner(ctx, e) {
    if (now) return now;
    if (mark && mark.e === e && mark.tick === ctx.tick) { const c = mark.c; mark = null; return c; }
    return live.find((c) => c.serial && ctx.enemies.dashHit[e] === c.serial && !c.struck.has(e));
  }
  function watch(ctx) { // the pools tell nobody who spawned, struck or ended: listen at them
    ctx.rowRun = live;
    for (const [key, r] of Object.entries(rows)) Object.assign(compileMove(ctx.rules, key), r.spec); // the row's own numbers over its kind's
    for (const [pool, of] of [[ctx.projectiles, shotOf], [ctx.zones, zoneOf]]) {
      const spawn = pool.spawn.bind(pool), kill = pool.kill.bind(pool);
      pool.spawn = () => { const i = spawn(); if (i >= 0 && now) { of.set(i, now); now.parts++; } return i; };
      pool.kill = (i) => { const c = pool.alive[i] && of.get(i); if (c) { of.delete(i); c.parts--; if (pool === ctx.projectiles) c.ended.push(snapshot(ctx, i, c.struck)); } kill(i); };
    }
    const Pr = ctx.projectiles, markHit = Pr.markHit.bind(Pr);
    Pr.markHit = (i, e, until) => { markHit(i, e, until); const c = shotOf.get(i); mark = c ? { c, e, tick: ctx.tick } : null; };
  }
  const system = { name: 'rowmoves', update(ctx) {
    for (const c of [...live]) {
      for (const h of c.fresh.splice(0)) { fire(c, 'hit', h); if (!c.landed) { c.landed = true; fire(c, 'landed'); } }
      if (c.parts > 0) continue;
      if (!c.landed) fire(c, 'missed');
      fire(c, 'end');
      live.splice(live.indexOf(c), 1);
    }
    for (const [k, L] of lasting) {
      if (!L.h.target.here() || !L.c.caster.alive()) { lasting.delete(k); continue; }
      if (ctx.time < L.next - 1e-6) continue;
      L.next += L.f.every;
      run(L.c, L.f.tick, L.h);
      if (--L.left <= 0) lasting.delete(k);
    }
  } };
  return {
    id: 'rows', name: 'Row moves',
    systems: (l) => { const i = l.findIndex((s) => s.name === 'zones'); return [...l.slice(0, i + 1), system, ...l.slice(i + 1)]; },
    hooks: {
      onStageStart: watch,
      modifyDamage(ctx, hit) { const c = owner(ctx, hit.enemy); if (c) { c.struck.add(hit.enemy); c.fresh.push({ target: enemyTarget(ctx, hit.enemy), amount: hit.amount }); } },
    },
  };
}

// ---------------------------------------------------------------- rows
const ROWS = {
  u_turn: { move: { name: 'U-turn', element: 'hive', cls: 'physical', power: 70, accuracy: 100 }, deliver: 'dash',
    on: { landed: [{ do: 'hop', back: 5 }] } },
  volt_turn_slow: { move: { name: 'Snare Turn', element: 'hive', cls: 'physical', power: 70, accuracy: 100 }, deliver: 'dash',
    on: { hit: [{ do: 'slow', for: 2 }], landed: [{ do: 'hop', back: 5 }], end: [{ do: 'ready', everyCast: 3 }] } },
  fury_cutter: { move: { name: 'Fury Cutter', element: 'hive', cls: 'physical', power: 40, accuracy: 95 }, deliver: 'strike',
    on: { start: [{ do: 'grow', steps: [1, 1.5, 2, 2.5] }], landed: [{ do: 'streak' }], missed: [{ do: 'streak', to: 0 }] } },
  vampire_cutter: { move: { name: 'Vampire Cutter', element: 'hive', cls: 'physical', power: 40, accuracy: 95 }, deliver: 'strike',
    on: { start: [{ do: 'grow', steps: [1, 1.5, 2, 2.5] }], landed: [{ do: 'streak' }, { do: 'healShare', share: 0.1, atStreak: 4 }], missed: [{ do: 'streak', to: 0 }] } },
  burst_shot: { move: { name: 'Burst Shot', element: 'tide', cls: 'special', power: 60, accuracy: 100, ailment: 'knock' }, deliver: 'bolt', spec: { dmg: 24, cd: 1.5, range: 10, pierce: 0 },
    on: { end: [{ do: 'split', n: 3, share: 1, fan: 0.5, range: 6 }] } },
  leech_seed: { move: { name: 'Leech Seed', element: 'bloom', cls: 'special', power: 20, accuracy: 90, ailment: 'knock' }, deliver: 'bolt', spec: { dmg: 4, cd: 5, pierce: 0 },
    on: { hit: [{ do: 'attach', for: 6, every: 1, tick: [{ do: 'drain', dmg: 3, give: 1 }] }] } },
};

// ---------------------------------------------------------------- proof
const { place, Eyepiece, aimInput, moveTo } = await import(R + 'tests/fixtures/aimscene.ts');
const { BTN, NO_INPUT } = await import(R + 'src/sim/types.ts');
const f2 = (n) => Math.round(n * 100) / 100;
function scene(move, { rows = ROWS, species = 'charmander', at = [], mode = RANGE } = {}) {
  const ctx = createRun({ seed: 3, species, mode, mods: [rowMod(rows)] }), P = ctx.player;
  ctx.enemies.clear(); ctx.bodies.clear();
  P.moves.length = 0; P.moves.push({ key: move, level: 1, cd: 0, spec: { ...compileMove(ctx.rules, move) } });
  const eye = new Eyepiece(ctx), ids = at.map(([dx, dz]) => place(ctx, P.x + dx, P.y, P.z + dz));
  const aim = (e) => { const E = ctx.enemies, v = eye.on([E.x[e], E.y[e] + 0.5, E.z[e]]); return eye.ray(v.yaw, v.pitch); };
  // hold the button for one tick, wait `ticks`
  const press = (ray, ticks, each) => { const evs = []; for (let t = 0; t < ticks; t++) { evs.push(...step(ctx, aimInput(ray, t ? 0 : BTN.basic))); each?.(t); } return evs; };
  return { ctx, P, E: ctx.enemies, ids, eye, aim, press };
}

// ---------------------------------------------------------------- what to run (added when the file was saved)
// each row cast four times at one enemy that stands still: what it lost, what the hero healed, and how far the hero moved
for (const move of Object.keys(ROWS)) {
  const S = scene(move, { at: [[0, ROWS[move].deliver === 'strike' ? 1.6 : 6]] }), [e] = S.ids, { P, E, ctx } = S, x = E.x[e], y = E.y[e], z = E.z[e], x0 = P.x, z0 = P.z, log = [];
  P.hp = P.maxHp * 0.4;
  for (let n = 0; n < 4; n++) {
    P.x = P.px = x0; P.z = P.pz = z0; P.vx = P.vz = P.kx = P.kz = P.dashT = 0; P.moves[0].cd = 0; E.hp[e] = 1e6; moveTo(ctx, e, x, y, z); E.kx[e] = E.kz[e] = 0;
    const hp = P.hp; S.press(S.aim(e), 480); log.push(`-${f2(1e6 - E.hp[e])} +${f2(P.hp - hp)} at ${f2(Math.hypot(P.x - x0, P.z - z0))} m`);
  }
  console.log(move, '|', log.join(' | ')); disposeRun(ctx);
}
