// A try file (docs/LAB.md) with quick code: two of the six moves of docs/research/prototypes/moves-as-code.mjs.
// A: a seed that takes 4 health a second for 6 s and gives it to you; a second seed replaces the first.
// B: a shot that splits in three where it ends: onward from an enemy, back from a wall.
export default ({ shotsOf, onShotEnd, everyOn, damageEnemy, readShot, spawnCopy, fanTurn }) => ({
  title: 'Leech Seed or Split Shot', species: 'bulbasaur', slot: 'right',
  A: {
    move: 'ember', name: 'Leech Seed', row: { element: 'bloom', power: 20, ailmentChance: 0 }, set: { pierce: 0, ailmentChance: 0 },
    cast(ctx, s, slot, shoot) {
      const mem = ctx.player.moves[slot], seeds = (mem.seeds ??= new Map()), E = ctx.enemies;
      const sap = { element: s.element, cls: s.cls, ailment: 'knock', chance: 0, knock: 0, kx: 0, kz: 0, drain: 1, source: s.key };
      for (const i of shotsOf(ctx, shoot)) onShotEnd(ctx, i, (_, struck) => {
        for (const e of struck) {
          const id = e + ':' + E.gen[e], mine = (seeds.get(id) ?? 0) + 1;
          seeds.set(id, mine);
          everyOn(ctx, e, 1, 6, () => { if (seeds.get(id) !== mine) return true; damageEnemy(ctx, e, 4, sap); });
        }
      });
    },
  },
  B: {
    move: 'ember', name: 'Split Shot', row: { element: 'hive', power: 60, ailmentChance: 0 }, set: { pierce: 0 },
    cast(ctx, s, slot, shoot) {
      const reach = 7, Pr = ctx.projectiles;
      for (const i of shotsOf(ctx, shoot)) onShotEnd(ctx, i, (_, struck) => {
        const shot = readShot(ctx, i), v = Pr.speed[i], on = struck.length || !(Pr.rem[i] > 1e-6) ? 1 : -1;
        const ux = on * shot.vx[0] / v, uy = on * shot.vy[0] / v, uz = on * shot.vz[0] / v;
        const off = on < 0 ? 0.1 : 0; // a shot that starts on a wall ends there at once
        shot.x[0] += ux * off; shot.y[0] += uy * off; shot.z[0] += uz * off;
        for (const turn of [-0.35, 0, 0.35]) {
          const q = spawnCopy(ctx, shot), d = fanTurn(ctx, ux, uy, uz, turn);
          if (q < 0) return;
          Pr.ox[q] = shot.x[0]; Pr.oy[q] = shot.y[0]; Pr.oz[q] = shot.z[0];
          Pr.vx[q] = d.x * v; Pr.vy[q] = d.y * v; Pr.vz[q] = d.z * v;
          Pr.dmg[q] = shot.dmg[0] / 3; Pr.pierce[q] = 0; Pr.rem[q] = reach; Pr.t[q] = 0; Pr.life[q] = Pr.maxLife[q] = reach / v;
        }
      });
    },
  },
});
