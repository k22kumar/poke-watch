// The recipes of five aiming faults (docs/research/fault-recipes.md), as one script. It reads the game and prints; it changes nothing.
//   node --import tsx docs/research/prototypes/aim-fault-recipes.mjs
// "says" is what the crosshair reports before the attack; "hurt" is the list of enemies that the attack then hurt.
const R = process.cwd() + '/'; // run it from the repository root
const { aimScene, again, shoot, place, Eyepiece, aimInput } = await import(R + 'tests/fixtures/aimscene.ts');
const { resolveSpatial } = await import(R + 'src/sim/aim.ts');
const { checkAttack } = await import(R + 'src/sim/attackcheck.ts');
const { freshAimState } = await import(R + 'src/sim/types.ts');
const { createRun, disposeRun } = await import(R + 'src/sim/run.ts');
const { RANGE } = await import(R + 'src/mods/index.ts');
const { worldOf, GROUND } = await import(R + 'src/sim/worldquery.ts');
const DEG = Math.PI / 180;
/** the crosshair's answer for the move in the first slot, along this ray */
const look = (ctx, ray) => { const A = freshAimState(), s = ctx.player.moves[0].spec; ctx.input = aimInput(ray); resolveSpatial(ctx, s, A); checkAttack(ctx, s, A); return A; };
const at = (ctx, p) => { const eye = new Eyepiece(ctx), v = eye.on(p); return eye.ray(v.yaw, v.pitch); };

// 1. A charge, with a nearer Pokémon or a boulder between the hero and the enemy under the crosshair
for (const hero of ['hariyama', 'tauros', 'charmander']) {
  const ctx = aimScene(hero, 'tackle'); again(ctx, 'tackle');
  const near = place(ctx, 0, 0, 2.5, 0.5), far = place(ctx, 0, 0, 5.5, 1.4), ray = at(ctx, [0, 1.1, 5.5]), A = look(ctx, ray), says = A.state, names = [...A.hits];
  console.log('1 nearer Pokémon |', hero, '| near', near, 'far', far, '| says', says, names, '| hurt', shoot(ctx, ray).hurt); disposeRun(ctx);
}
for (const hero of ['hariyama', 'avalugg', 'tauros']) for (const d of [2.5, 3]) {
  const ctx = aimScene(hero, 'tackle', [], {}, 40, [{ archetype: 'boulder', x: 0, z: d }]); place(ctx, 0, 0, 6, 1.4);
  const ray = at(ctx, [0, 1.2, 6]), says = look(ctx, ray).state;
  console.log('1 boulder at', d, 'm |', hero, '| says', says, '| hurt', shoot(ctx, ray).hurt); disposeRun(ctx);
}
// 2. A charge up the range's ramp: an enemy 3 to 5.5 m farther up
for (const hero of ['geodude', 'makuhita', 'rookidee']) {
  const ctx = createRun({ seed: 1, species: hero, mode: RANGE }), W = worldOf(ctx), P = ctx.player, key = P.moves[0].key, seen = {}; let n = 0;
  ctx.enemies.clear(); ctx.bodies.clear();
  for (let x = -60; x <= -50; x++) for (let z = -36; z <= -18; z++) for (const d of [3, 4, 5, 5.5]) for (const [ux, uz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const y = (m) => W.surfaceAt(x + ux * m, GROUND, z + uz * m), y0 = y(0), y1 = y(d), grade = (y1 - y0) / d;
    if (!(grade > 0.2 && grade < 0.3 && Math.abs(y(d / 2) - (y0 + y1) / 2) < 0.05)) continue; // an even slope only
    again(ctx, key); ctx.bodies.clear(); P.x = P.px = x; P.z = P.pz = z; P.y = P.py = y0; P.facing = Math.atan2(ux, uz);
    place(ctx, x + ux * d, y1, z + uz * d, 1);
    const ray = at(ctx, [x + ux * d, y1 + 0.5, z + uz * d]), says = look(ctx, ray).state, k = says + ' and ' + (shoot(ctx, ray).hurt.length ? 'hit' : 'miss');
    seen[k] = (seen[k] ?? 0) + 1; n++;
  }
  console.log('2 ramp |', hero, key, '|', n, 'views', JSON.stringify(seen)); disposeRun(ctx);
}
// 3. Homing and draining moves over a low wall (1.45 m), an enemy of 2.2 m behind it
{
  const seen = {};
  for (const hero of ['hariyama', 'corviknight']) for (const wall of [2, 3, 4, 5]) for (const move of ['swift', 'absorb', 'water_gun']) for (const part of [0.75, 0.85, 0.95]) {
    const ctx = aimScene(hero, move, [{ x0: -4, x1: 4, z0: wall, z1: wall + 0.4, top: 1.45 }]), e = place(ctx, 0, 0, 9, 2.2), ray = at(ctx, [0, 2.2 * part, 9]);
    const says = look(ctx, ray).state, k = `${move}: ${says} and ${shoot(ctx, ray).hurt.includes(e) ? 'hit' : 'miss'}`; seen[k] = (seen[k] ?? 0) + 1; disposeRun(ctx);
  }
  console.log('3 low wall |', JSON.stringify(seen));
}
// 4. Empty sky near the edge of the map, 10 degrees up
for (const m of [40, 10, 5, 2]) {
  const ctx = aimScene('charmander', 'water_gun'); again(ctx, 'water_gun'); ctx.player.z = ctx.player.pz = 40 - m;
  const A = look(ctx, new Eyepiece(ctx).ray(0, -10)); console.log('4 sky |', m, 'm from the edge | says', A.state, 'kind', A.blockKind); disposeRun(ctx);
}
// 5. An enemy close beside the hero and not under the crosshair, which points 12 degrees down at the ground
for (const hero of ['charmander', 'hariyama']) for (const [x, z] of [[1.3, 0.8], [0.5, 0.87]]) {
  const ctx = aimScene(hero, 'water_gun'); again(ctx, 'water_gun'); const ray = new Eyepiece(ctx).ray(0, 12), up = () => (Math.asin(look(ctx, ray).uy) / DEG).toFixed(1), alone = up();
  place(ctx, x, 0, z); console.log('5 beside |', hero, '| enemy at', [x, z], '| launch, degrees up:', up(), '| without the enemy', alone); disposeRun(ctx);
}
