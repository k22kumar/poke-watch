// A try file (docs/LAB.md) with quick code: two of the six moves of docs/research/prototypes/moves-as-code.mjs.
// A: each hit in a row makes the next one stronger. B: the same, and the fourth hit in a row heals a tenth of the health.
export default ({ hitsOf, healPlayer }) => {
  const fury = (ctx, s, slot, strike) => {
    const mem = ctx.player.moves[slot], row = mem.row ?? 0;
    s.dmg *= 1 + 0.5 * Math.min(row, 3);
    mem.row = hitsOf(ctx, strike).length ? row + 1 : 0;
    return mem.row;
  };
  return {
    title: 'Fury Cutter or Healing Cutter', species: 'joltik', slot: 'right',
    A: { move: 'fury_cutter', cast: (...use) => { fury(...use); } },
    B: { move: 'fury_cutter', name: 'Healing Cutter', cast(ctx, ...use) { if (fury(ctx, ...use) === 4) healPlayer(ctx, 0.1 * ctx.player.maxHp); } },
  };
};
