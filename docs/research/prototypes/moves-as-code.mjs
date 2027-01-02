// Throwaway prototype, kept as a record (docs/research/prototypes/README.md). Nothing in the game or the tests uses it.
// The same six moves as plain code, wired in as one Mod; no file of src/ changes. The number picks one proof (1 to 8); none runs all.
//   node --import tsx docs/research/prototypes/moves-as-code.mjs 2
const R = process.cwd() + '/'; // run it from the repository root
await import(R + 'tests/setup/physics.ts'); await import(R + 'tests/setup/nav.ts');

// ---------------------------------------------------------------- moves
const { ARCHETYPES } = await import(R + 'src/sim/moves.ts');
const { MOVE_BY_KEY, archetypeOverrides } = await import(R + 'src/rules/moves.ts');
const { ZK, PK } = await import(R + 'src/sim/pools.ts');
const { damageEnemy, healPlayer } = await import(R + 'src/sim/combat.ts');
//#shared
// A coded move: a data row (its base numbers), the kind it borrows its aim, shape and wind-up from, and a cast function.
// `base()` runs the kind's own cast with the (possibly changed) spec.
const CODE = {};
function codeMove(row, kind, cast) {
  MOVE_BY_KEY[row.key] = row;
  archetypeOverrides[row.key] = kind;
  CODE[row.key] = cast;
}
for (const kind of Object.values(ARCHETYPES)) {
  const cast = kind.cast;
  kind.cast = (ctx, s, slot) => (CODE[s.key] ? CODE[s.key](ctx, s, slot, () => cast(ctx, s, slot)) : cast(ctx, s, slot));
}
// Work that goes on after the cast: a function called once a tick, after every system, until it returns true.
const TASKS = new WeakMap();
function follow(ctx, fn) {
  if (!TASKS.has(ctx)) TASKS.set(ctx, []);
  TASKS.get(ctx).push(fn);
}
const codedMoves = {
  id: 'coded', name: 'Coded moves',
  hooks: { onTick: (ctx) => {
    const now = TASKS.get(ctx) ?? [];
    TASKS.set(ctx, []); // a task may start another one
    for (const fn of now) if (!fn()) follow(ctx, fn);
  } },
};
//#end

//#idea1
// The Pokemon moves `metres` along (dx, dz) as a dash that hits nobody. A dash coasts on when its time is over, so this
// one is stopped by the distance it went, or by its time when something is in the way.
function hop(ctx, dx, dz, metres) {
  const P = ctx.player, x = P.x, z = P.z, until = ctx.time + 2 * metres / ctx.rules.player.dashSpeed;
  P.dashDx = dx; P.dashDz = dz; P.dashT = 1; P.reflexDash = true; P.dashMove = ''; P.kx = P.kz = 0;
  follow(ctx, () => {
    if (Math.hypot(P.x - x, P.z - z) < metres && ctx.time < until) return false;
    P.dashT = 0; P.vx = P.vz = 0;
    return true;
  });
}
function uTurn(ctx, s, slot, dash, onHit) {
  if (!dash()) return false;
  const P = ctx.player, E = ctx.enemies, Z = ctx.zones, serial = P.dashSerial, until = ctx.time + s.duration + 0.05;
  follow(ctx, () => {
    if (P.dashSerial !== serial) return true;
    const struck = [];
    for (let e = 0; e < E.hi; e++) if (E.dashHit[e] === serial) struck.push(e);
    if (struck.length) {
      for (let i = 0; i < Z.hi; i++) if (Z.alive[i] && Z.kind[i] === ZK.dashHit && Z.attach[i]) Z.kill(i);
      for (const e of struck) onHit?.(e);
      hop(ctx, -P.dashDx, -P.dashDz, 5);
      return true;
    }
    return ctx.time > until;
  });
  return true;
}
codeMove(MOVE_BY_KEY.u_turn, 'dash', uTurn);
//#end

//#idea2
// how many enemies an instant attack struck: the hit events its cast added
function hitsOf(ctx, cast) {
  const n = ctx.events.length;
  cast();
  return ctx.events.slice(n).filter((ev) => ev.t === 'hit').length;
}
function furyCutter(ctx, s, slot, strike) {
  const mem = ctx.player.moves[slot], row = mem.row ?? 0;
  s.dmg *= 1 + 0.5 * Math.min(row, 3);
  mem.row = hitsOf(ctx, strike) ? row + 1 : 0;
  return true;
}
codeMove(MOVE_BY_KEY.fury_cutter, 'strike', furyCutter);
//#end

//#idea3
// the player's shots that `cast` launched
function shotsOf(ctx, cast) {
  const Pr = ctx.projectiles, before = Pr.alive.slice(0, Pr.hi), shots = [];
  cast();
  for (let i = 0; i < Pr.hi; i++) if (Pr.alive[i] && !before[i]) shots.push(i);
  return shots;
}
// when shot i ends: then(i, the enemies it struck). Its fields keep their last values until the pool uses the slot again
function onShotEnd(ctx, i, then) {
  const Pr = ctx.projectiles, ring = Pr.hitE.length / Pr.cap;
  follow(ctx, () => {
    if (Pr.alive[i]) return false;
    then(i, [...Pr.hitE.subarray(i * ring, (i + 1) * ring)].filter((e) => e >= 0));
    return true;
  });
}
// fn(k) every `every` seconds, `times` times, while enemy e is the same living one
function everyOn(ctx, e, every, times, fn) {
  const E = ctx.enemies, gen = E.gen[e]; let k = 0, next = ctx.time + every;
  follow(ctx, () => {
    if (!E.alive[e] || E.gen[e] !== gen) return true;
    if (ctx.time < next - 1e-6) return false;
    next += every;
    return fn(++k) === true || k >= times;
  });
}
function leechSeed(ctx, s, slot, shoot) {
  const mem = ctx.player.moves[slot], seeds = (mem.seeds ??= new Map()), E = ctx.enemies;
  s.pierce = 0; s.ailmentChance = 0; // the compiler never goes below its least chance
  const sap = { element: s.element, cls: s.cls, ailment: 'knock', chance: 0, knock: 0, kx: 0, kz: 0, drain: 1, source: s.key };
  for (const i of shotsOf(ctx, shoot)) onShotEnd(ctx, i, (_, struck) => {
    for (const e of struck) {
      const id = e + ':' + E.gen[e], mine = (seeds.get(id) ?? 0) + 1;
      seeds.set(id, mine); // a second seed on the same target replaces the first
      everyOn(ctx, e, 1, 6, () => { if (seeds.get(id) !== mine) return true; damageEnemy(ctx, e, 4, sap); });
    }
  });
  return true;
}
codeMove({ key: 'leech_seed', name: 'Leech Seed', element: 'bloom', cls: 'special', power: 20, accuracy: 90, ailmentChance: 0 }, 'bolt', leechSeed);
//#end

//#idea4
function healingCutter(ctx, s, slot, strike) {
  furyCutter(ctx, s, slot, strike);
  if (ctx.player.moves[slot].row === 4) healPlayer(ctx, 0.1 * ctx.player.maxHp);
  return true;
}
codeMove({ ...MOVE_BY_KEY.fury_cutter, key: 'healing_cutter', name: 'Healing Cutter' }, 'strike', healingCutter);
//#end

//#idea5
function webTurn(ctx, s, slot, dash) {
  const mem = ctx.player.moves[slot], E = ctx.enemies;
  if (!uTurn(ctx, s, slot, dash, (e) => { E.chill[e] = Math.max(E.chill[e], 2); })) return false;
  mem.casts = (mem.casts ?? 0) + 1;
  if (mem.casts % 3 === 0) s.cd = 0; // the moves system sets the slot's cooldown from this spec after the cast
  return true;
}
codeMove({ ...MOVE_BY_KEY.u_turn, key: 'web_turn', name: 'Web Turn' }, 'dash', webTurn);
//#end

//#idea6
const { fanTurn } = await import(R + 'src/sim/attacktrace.ts');
// every field of shot i, its list of bodies already hit included, and a new shot with those fields
function readShot(Pr, i) {
  const shot = {};
  for (const [k, a] of Object.entries(Pr)) if (ArrayBuffer.isView(a) && k !== 'alive') { const w = a.length / Pr.cap; shot[k] = a.slice(i * w, (i + 1) * w); }
  return shot;
}
function spawnCopy(ctx, shot) {
  const Pr = ctx.projectiles, i = Pr.spawn();
  if (i >= 0) for (const k in shot) Pr[k].set(shot[k], i * shot[k].length);
  return i;
}
function splitShot(ctx, s, slot, shoot) {
  s.pierce = 0;
  const reach = 7, Pr = ctx.projectiles;
  for (const i of shotsOf(ctx, shoot)) onShotEnd(ctx, i, (_, struck) => {
    const shot = readShot(Pr, i), v = Pr.speed[i];
    // on from an enemy or from the end of its reach; back from whatever else stopped it
    const on = struck.length || !(Pr.rem[i] > 1e-6) ? 1 : -1;
    const ux = on * shot.vx[0] / v, uy = on * shot.vy[0] / v, uz = on * shot.vz[0] / v;
    // a shot that starts on a wall ends there at once, so the pieces start 10 cm off it
    const off = on < 0 ? 0.1 : 0;
    shot.x[0] += ux * off; shot.y[0] += uy * off; shot.z[0] += uz * off;
    for (const turn of [-0.35, 0, 0.35]) {
      const q = spawnCopy(ctx, shot), d = fanTurn(ctx, ux, uy, uz, turn);
      if (q < 0) return;
      Pr.ox[q] = shot.x[0]; Pr.oy[q] = shot.y[0]; Pr.oz[q] = shot.z[0];
      Pr.vx[q] = d.x * v; Pr.vy[q] = d.y * v; Pr.vz[q] = d.z * v;
      Pr.dmg[q] = shot.dmg[0] / 3; Pr.pierce[q] = 0; Pr.rem[q] = reach; Pr.t[q] = 0; Pr.life[q] = Pr.maxLife[q] = reach / v;
    }
  });
  return true;
}
codeMove({ key: 'split_shot', name: 'Split Shot', element: 'hive', cls: 'special', power: 60, accuracy: 100, ailmentChance: 0 }, 'bolt', splitShot);
//#end

// ---------------------------------------------------------------- scene
const { createRun, step, disposeRun } = await import(R + 'src/sim/run.ts');
const { RANGE } = await import(R + 'src/mods/index.ts');
const { BTN, NO_INPUT } = await import(R + 'src/sim/types.ts');
const { compileMove } = await import(R + 'src/sim/moves.ts');
const { place, moveTo, Eyepiece, aimInput } = await import(R + 'tests/fixtures/aimscene.ts');
const { worldOf, GROUND } = await import(R + 'src/sim/worldquery.ts');
const f = (n, d = 2) => Number(n).toFixed(d);
function scene(species, move, seed = 3) {
  const ctx = createRun({ seed, species, mode: RANGE, mods: [codedMoves] });
  ctx.enemies.clear(); ctx.bodies.clear();
  const P = ctx.player, W = worldOf(ctx), x0 = P.x, z0 = P.z;
  P.moves[1] = { key: move, level: 1, cd: 0, spec: compileMove(ctx.rules, move) };
  // the heading with the longest flat way from the spawn
  let best = 0, yaw = 0;
  for (let a = 0; a < 64; a++) {
    const h = a * Math.PI / 32; let d = 0;
    while (d < 40 && W.walkableAt(x0 + Math.sin(h) * d, GROUND, z0 + Math.cos(h) * d) && Math.abs(W.surfaceAt(x0 + Math.sin(h) * d, GROUND, z0 + Math.cos(h) * d) - P.y) < 0.05) d += 0.5;
    if (d > best) { best = d; yaw = h; }
  }
  const at = (d, side = 0) => { const x = x0 + Math.sin(yaw) * d + Math.cos(yaw) * side, z = z0 + Math.cos(yaw) * d - Math.sin(yaw) * side; return [x, W.surfaceAt(x, GROUND, z), z]; };
  const eye = new Eyepiece(ctx);
  const ray = (t) => { const v = eye.on(t); return eye.ray(v.yaw, v.pitch); };
  const foe = (d, side = 0, tall = 1, r = 0.35) => { const [x, y, z] = at(d, side); return place(ctx, x, y, z, tall, r); };
  const mid = (e) => [ctx.enemies.x[e], ctx.enemies.y[e] + ctx.enemies.tall[e] / 2, ctx.enemies.z[e]];
  // one press of the move with the crosshair on `t`, then `ticks` ticks; `each` sees every tick
  const cast = (t, ticks, each = () => {}) => { const a = ray(t); let n = 0; for (let k = 0; k < ticks; k++) { const ev = step(ctx, aimInput(a, k < 1 ? BTN.a : 0)); each(k, ev); n++; } return n; };
  const wait = (ticks, each = () => {}) => { for (let k = 0; k < ticks; k++) each(k, step(ctx, { ...NO_INPUT })); };
  const fwd = () => (P.x - x0) * Math.sin(yaw) + (P.z - z0) * Math.cos(yaw);
  const home = () => { P.x = P.px = x0; P.z = P.pz = z0; P.vx = P.vz = P.kx = P.kz = P.vy = 0; P.dashT = 0; P.moves[1].cd = 0; };
  return { ctx, P, E: ctx.enemies, at, foe, mid, cast, wait, fwd, home, yaw, free: best };
}

// ---------------------------------------------------------------- the proofs
const PROOFS = {
1: async () => {
{
  const S = scene('joltik', 'u_turn');
  console.log('flat way', S.free, 'spec', JSON.stringify(S.P.moves[1].spec));
  const e = S.foe(6);
  for (const [name, t] of [['hit', S.mid(e)], ['miss', [...S.at(8, 6)]]]) {
    S.home(); S.E.hp[e] = 1e6;
    const row = []; let far = 0;
    S.cast(t, 60, (k, ev) => { far = Math.max(far, S.fwd()); for (const q of ev) if (q.t === 'hit') row.push(`k${k} hit ${f(q.amount)}`); if (k % 5 === 0) row.push(`k${k}:${f(S.fwd())}`); });
    console.log(name, 'hp lost', f(1e6 - S.E.hp[e]), 'farthest', f(far), 'end', f(S.fwd()), 'hop', f(far - S.fwd()), 'cd', f(S.P.moves[1].cd), '|', row.join(' '));
  }
  disposeRun(S.ctx);
}
},
2: async () => {
{
  const S = scene('joltik', 'fury_cutter'), e = S.foe(1.6), away = S.at(1, 8);
  for (const what of ['hit', 'hit', 'hit', 'hit', 'hit', 'miss', 'hit', 'hit']) {
    S.home(); const hp = S.E.hp[e] = 1e6; let at = '', crit = '';
    S.cast(what === 'hit' ? S.mid(e) : away, 30, (k, ev) => { for (const q of ev) if (q.t === 'hit') { at = `tick ${k}`; if (q.crit) crit = 'CRIT'; } });
    console.log(what, 'hp lost', f(hp - S.E.hp[e]), at, crit, 'row now', S.P.moves[1].row);
    moveTo(S.ctx, e, ...S.at(1.6)); S.E.kx[e] = S.E.kz[e] = 0;
  }
  disposeRun(S.ctx);
}
},
3: async () => {
{
  const S = scene('bulbasaur', 'leech_seed'), e = S.foe(8), { P, E } = S;
  const go = (name, t, secs, again = -1) => {
    S.home(); E.hp[e] = 2000; P.hp = P.maxHp * 0.3; moveTo(S.ctx, e, ...S.at(8)); E.kx[e] = E.kz[e] = 0;
    const r = [], hp0 = P.hp; let sap = 0, heal = 0, h = P.hp;
    const see = (k, ev) => { for (const q of ev) { if (q.t === 'hit') { r.push(`t${f(k / 60)}s -${f(q.amount)}${q.crit ? 'C' : ''}`); if (k > 60) sap += q.amount; } if (q.t === 'heal') { r.push(`+${f(q.amount)}`); heal += q.amount; } } };
    if (again < 0) S.cast(t, secs * 60, see);
    else { S.cast(t, again, see); P.moves[1].cd = 0; S.cast(t, secs * 60 - again, (k, ev) => see(k + again, ev)); }
    console.log(name, '| enemy', 2000, '->', f(E.hp[e]), '| me', f(hp0), '->', f(P.hp), '| sapped', f(sap), 'healed', f(heal), '|', r.join(' '));
  };
  console.log('hp max', P.maxHp, 'spec', JSON.stringify(P.moves[1].spec));
  go('hit', S.mid(e), 8); go('miss', S.at(8, 6), 8); go('seeded twice (second cast at 3 s)', S.mid(e), 12, 180);
  E.hp[e] = 80; console.log('target dies under it:'); S.home(); let n = 0, kill = 0; S.cast(S.mid(e), 480, (k, ev) => { for (const q of ev) { if (q.t === 'hit') n++; if (q.t === 'kill') kill = k; } }); console.log('hits', n, 'killed at tick', kill);
  disposeRun(S.ctx);
}
},
4: async () => {
{
  const S = scene('joltik', 'healing_cutter'), e = S.foe(1.6), away = S.at(1, 8), { P, E } = S;
  P.hp = P.maxHp * 0.4; console.log('max hp', f(P.maxHp), '10 % =', f(P.maxHp / 10));
  for (const what of ['hit', 'hit', 'hit', 'hit', 'hit', 'miss', 'hit', 'hit', 'hit', 'hit']) {
    S.home(); const hp = E.hp[e] = 1e6, me = P.hp; let heal = 0;
    S.cast(what === 'hit' ? S.mid(e) : away, 30, (k, ev) => { for (const q of ev) if (q.t === 'heal') heal += q.amount; });
    console.log(what, 'hp lost', f(hp - E.hp[e]), 'row', P.moves[1].row, 'heal event', f(heal), 'my hp', f(me), '->', f(P.hp));
    moveTo(S.ctx, e, ...S.at(1.6)); E.kx[e] = E.kz[e] = 0;
  }
  disposeRun(S.ctx);
}
},
5: async () => {
for (const move of ['u_turn', 'web_turn']) {
  const S = scene('joltik', move), e = S.foe(6), { P, E } = S;
  E.hp[e] = 1e6; let n = 0;
  for (const what of ['hit', 'miss', 'hit', 'hit']) {
    S.home(); moveTo(S.ctx, e, ...S.at(6)); E.kx[e] = E.kz[e] = 0; E.chill[e] = 0; E.speed[e] = 0; E.hp[e] = 1e6;
    const t = what === 'hit' ? S.mid(e) : S.at(8, 6); let cd = -1, chill = 0, hitK = -1, x = 0, z = 0; const sp = [];
    const see = (k, ev) => {
      for (const q of ev) { if (q.t === 'cast') cd = P.moves[1].cd; if (q.t === 'hit' && hitK < 0) hitK = k; }
      chill = Math.max(chill, E.chill[e]);
      if (k === 70) E.speed[e] = 3; // it walks at the hero from here on, its knock is over
      if (k >= 90 && k % 30 === 0) { if (k > 90) sp.push(f(Math.hypot(E.x[e] - x, E.z[e] - z) * 2)); x = E.x[e]; z = E.z[e]; }
    };
    S.cast(t, 241, see);
    console.log(move, ++n, what, 'hp lost', f(1e6 - E.hp[e]), 'hit tick', hitK, 'end', f(S.fwd()), 'cooldown after cast', f(cd), 'slow', f(chill), 's; target m/s from 1.5 s on, each half second:', sp.join(' '));
  }
  disposeRun(S.ctx);
}
},
6: async () => {
{
  const S = scene('joltik', 'split_shot'), { P, E, ctx } = S, Pr = ctx.projectiles;
  const a = S.foe(8), l = S.foe(12, -1.45), m = S.foe(12, 0), r = S.foe(12, 1.45), all = { a, l, m, r };
  const go = (name, t) => {
    S.home(); for (const e of Object.values(all)) { E.hp[e] = 1e6; E.kx[e] = E.kz[e] = 0; }
    moveTo(ctx, a, ...S.at(8)); moveTo(ctx, l, ...S.at(12, -1.45)); moveTo(ctx, m, ...S.at(12)); moveTo(ctx, r, ...S.at(12, 1.45));
    const log = []; let was = 0;
    S.cast(t, 150, (k, ev) => {
      const live = []; for (let i = 0; i < Pr.hi; i++) if (Pr.alive[i]) live.push(i);
      for (const q of ev) { if (q.t === 'shotEnd') log.push(`k${k} end:${q.why}(${f(q.x - S.at(0)[0], 1)},${f(q.y - P.y, 1)},${f(q.z - S.at(0)[2], 1)})`); if (q.t === 'hit') log.push(`k${k} hit ${Object.keys(all).find((n) => all[n] === q.enemy)} ${f(q.amount)}${q.crit ? 'C' : ''}`); }
      if (live.length !== was) { log.push(`k${k} live ${live.length} [dmg ${live.map((i) => f(Pr.dmg[i])).join(' ')}]`); was = live.length; }
    });
    console.log(name, '|', Object.entries(all).map(([n, e]) => `${n} -${f(1e6 - E.hp[e])}`).join(' '), '|', log.join('; '));
  };
  console.log('spec dmg', P.moves[1].spec.dmg, 'x1.5 manual');
  go('hit, three behind', S.mid(a));
  go('miss, ground or wall', S.at(10, 7));
  const up = S.at(30, 20); up[1] += 25; go('miss, open air (end of reach)', up);
  disposeRun(ctx);
}
},
7: async () => {
const { replayHash } = await import(R + 'src/sim/checksum.ts');
{ // what the data says about the new moves
  const { defaultRules } = await import(R + 'src/rules/defaults.ts');
  for (const k of Object.keys(CODE)) { const { key, name, ...rest } = compileMove(defaultRules, k); console.log(k, JSON.stringify(rest)); }
}
{ // the same inputs twice; the crosshair's reading of a changed pierce
  const hashes = [];
  for (let n = 0; n < 2; n++) {
    const h = [];
    for (const m of ['u_turn', 'healing_cutter', 'leech_seed', 'web_turn', 'split_shot']) { const S = scene('joltik', m), e = S.foe(m === 'healing_cutter' ? 1.6 : 6); for (let c = 0; c < 4; c++) { S.P.moves[1].cd = 0; S.cast(S.mid(e), 90); } h.push(replayHash(S.ctx).toString(16)); disposeRun(S.ctx); }
    hashes.push(h.join(' '));
  }
  console.log('same inputs twice:', hashes[0] === hashes[1], hashes[0]);
}
{ // is the hidden state in the replay hash?
  const S = scene('joltik', 'fury_cutter'), slot = S.P.moves[1], a = replayHash(S.ctx); slot.row = 3; console.log('hash sees the row of hits:', a !== replayHash(S.ctx)); disposeRun(S.ctx);
}
{ // the hop with a wall behind, and the hero knocked out while a hop runs
  const S = scene('joltik', 'u_turn'), { P, ctx } = S, W = worldOf(ctx); const e = S.foe(3);
  let d = 0; while (d < 60 && W.walkableAt(...(() => { const [x, , z] = S.at(-d); return [x, GROUND, z]; })())) d += 0.25;
  const put = -(d - 1.2); const [x, y, z] = S.at(put); P.x = P.px = x; P.y = P.py = y; P.z = P.pz = z; moveTo(ctx, e, ...S.at(put + 3));
  let far = -99; const t0 = ctx.time; let stop = 0; S.cast(S.mid(e), 90, (k) => { far = Math.max(far, S.fwd()); if (P.dashT > 0) stop = k; });
  console.log('edge', f(d), 'm behind the spawn; start', f(put), 'farthest', f(far), 'end', f(S.fwd()), 'y', f(P.y - y), 'dash over at tick', stop);
  disposeRun(ctx);
}
{ // two enemies struck by one dash: which gets the slow
  const S = scene('joltik', 'web_turn'), a = S.foe(6, 0.9), b = S.foe(6, -0.9), ch = [0, 0]; S.E.hp[a] = S.E.hp[b] = 1e6;
  S.cast([...S.at(6)].map((v, i) => i === 1 ? v + 0.5 : v), 60, () => { ch[0] = Math.max(ch[0], S.E.chill[a]); ch[1] = Math.max(ch[1], S.E.chill[b]); });
  console.log('two struck: lost', f(1e6 - S.E.hp[a]), f(1e6 - S.E.hp[b]), 'slow', f(ch[0]), f(ch[1])); disposeRun(S.ctx);
}
},
8: async () => {
{ // the hop with something solid 1.5 m behind
  const S = scene('joltik', 'u_turn'), { P, ctx, E } = S, W = worldOf(ctx), ok = (x, z, y) => W.walkableAt(x, GROUND, z) && Math.abs(W.surfaceAt(x, GROUND, z) - y) < 0.05;
  let got = null;
  for (let r = 2; r < 60 && !got; r += 1) for (let a = 0; a < 32 && !got; a++) { const x = P.x + Math.sin(a * Math.PI / 16) * r, z = P.z + Math.cos(a * Math.PI / 16) * r; if (!W.walkableAt(x, GROUND, z)) continue; const y = W.surfaceAt(x, GROUND, z);
    for (let b = 0; b < 16 && !got; b++) { const ux = Math.sin(b * Math.PI / 8), uz = Math.cos(b * Math.PI / 8); let free = true; for (let d = -0.5; d <= 5; d += 0.5) if (!ok(x + ux * d, z + uz * d, y)) free = false; if (free && W.surfaceAt(x - ux * 1.5, GROUND, z - uz * 1.5) > y + 2) got = [x, y, z, ux, uz]; } }
  if (!got) console.log('no wall found'); else {
    const [x, y, z, ux, uz] = got, e = S.foe(3); P.x = P.px = x; P.y = P.py = y; P.z = P.pz = z; moveTo(ctx, e, x + ux * 2.5, y, z + uz * 2.5); E.kx[e] = E.kz[e] = 0;
    const along = () => (P.x - x) * ux + (P.z - z) * uz; let far = -9, low = 9, stop = 0;
    S.cast(S.mid(e), 90, (k) => { far = Math.max(far, along()); low = Math.min(low, along()); if (P.dashT > 0) stop = k; });
    console.log('wall at -1.5: lost', f(1e6 - E.hp[e]), 'farthest', f(far), 'back to', f(along()), 'least', f(low), 'height', f(P.y - y), 'dash over at tick', stop);
  }
  disposeRun(ctx);
}
},
};
for (const [n, run] of Object.entries(PROOFS)) if (!process.argv[2] || process.argv[2] === n) { console.log('proof', n); await run(); }
