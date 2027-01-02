// A try file: the example of docs/LAB.md "Quick code", word for word.
export default ({ hop }) => ({
  title: 'Ember or Recoil', species: 'charmander',
  A: { move: 'ember' },
  B: {
    move: 'ember', name: 'Recoil', times: { dmg: 2 },
    cast(ctx, s, slot, base) {
      if (!base()) return false;
      const look = ctx.player.facing;
      hop(ctx, -Math.sin(look), -Math.cos(look), 3);
    },
  },
});
