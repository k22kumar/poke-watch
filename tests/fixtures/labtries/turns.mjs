// A try file (docs/LAB.md) with quick code: two of the six moves of docs/research/prototypes/moves-as-code.mjs.
// A: hit, then hop 5 m back. B: the same, and the target is slow for 2 s; every third use is ready again at once.
export default ({ follow, hop, ZK }) => {
  const back = (onHit) => (ctx, s, slot, dash) => {
    if (!dash()) return false;
    const P = ctx.player, E = ctx.enemies, Z = ctx.zones, serial = P.dashSerial, until = ctx.time + s.duration + 0.05;
    follow(ctx, () => {
      if (P.dashSerial !== serial) return true;
      const struck = [];
      for (let e = 0; e < E.hi; e++) if (E.dashHit[e] === serial) struck.push(e);
      if (!struck.length) return ctx.time > until;
      for (let i = 0; i < Z.hi; i++) if (Z.alive[i] && Z.kind[i] === ZK.dashHit && Z.attach[i]) Z.kill(i);
      for (const e of struck) onHit?.(ctx, e);
      hop(ctx, -P.dashDx, -P.dashDz, 5);
      return true;
    });
    return true;
  };
  const web = back((ctx, e) => { ctx.enemies.chill[e] = Math.max(ctx.enemies.chill[e], 2); });
  return {
    title: 'U-turn or Web Turn', species: 'joltik', slot: 'right',
    A: { move: 'u_turn', as: 'dash', cast: back() },
    B: {
      move: 'u_turn', as: 'dash', name: 'Web Turn',
      cast(ctx, s, slot, dash) {
        const mem = ctx.player.moves[slot];
        if (!web(ctx, s, slot, dash)) return false;
        mem.casts = (mem.casts ?? 0) + 1;
        if (mem.casts % 3 === 0) s.cd = 0; // the game reads the cooldown from s after the cast
      },
    },
  };
};
