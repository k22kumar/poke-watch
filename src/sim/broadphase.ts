// The broad phase of Pokémon collision (task PC-P, docs/tasks/PC-P.md Scope item 7; the owner's D49: "a scalable collision
// architecture"): which bodies a move can touch. It is the one place the detection (sim/contacts.ts `firstContact`) asks
// it. A finer grid, a hierarchy or batching later changes only this module; the detection and its callers
// (sim/player.ts, sim/enemies.ts, sim/effects.ts) stay as they are.
//
// Today it walks the enemy pool's uniform grid (core/grid.ts, rebuilt each tick by the grid system, whole cells of
// rules.world.gridCell) cell by cell, in the grid's own order (cells by row, then column; a cell's bodies by index),
// without copying them out, so a caller can stop as soon as it has its answer. The grid files each body where the tick's
// rebuild found it, so the caller widens its circle by how far a body may have moved since (contacts.ts GRID_PAD_*).
//
// The reference (`NEAR_REFERENCE.on`, tests only): every slot of the pool in index order, every body against every body,
// with no shortcut in the detection either. tests/contactref.test.ts runs seeded crowd scenes both ways and requires the
// same contacts, tick by tick: no speed-up may change who touches whom, when or where.
import type { Grid } from '../core/grid';

/** the reference broad phase (every body), for the reference pin only; never set in a game */
export const NEAR_REFERENCE = { on: false };

/** A walk over the bodies a circle may hold. Allocation-free: one cursor is reused by its caller */
export class NearCursor {
  private G: Grid | null = null;
  private cx0 = 0; private cx1 = 0; private cz1 = 0;
  private cx = 0; private cz = 0;
  /** the next item and the end of the current cell's run in G.items (or, for the reference, the next slot and the end) */
  private k = 0; private e = 0;
  private all = false;
  private done = false;

  /** start a walk over the bodies filed in the grid cells the circle (x, z, r) overlaps; with the reference on, over every
   *  slot below `hi` (the pool's high-water mark) */
  begin(G: Grid, x: number, z: number, r: number, hi: number): void {
    this.G = G;
    if (NEAR_REFERENCE.on) { this.all = true; this.k = 0; this.e = hi; return; }
    this.all = false; this.done = false;
    const h = G.extent / 2, c = G.cell, last = G.dim - 1;
    this.cx0 = Math.max(0, Math.floor((x - r + h) / c));
    this.cx1 = Math.min(last, Math.floor((x + r + h) / c));
    this.cz = Math.max(0, Math.floor((z - r + h) / c));
    this.cz1 = Math.min(last, Math.floor((z + r + h) / c));
    this.cx = this.cx0;
    if (this.cx0 > this.cx1 || this.cz > this.cz1) { this.done = true; return; }
    const cell = this.cz * G.dim + this.cx;
    this.k = G.starts[cell]; this.e = G.starts[cell + 1];
  }

  /** the next body's pool index, or -1 when the walk is over */
  next(): number {
    if (this.all) return this.k < this.e ? this.k++ : -1;
    if (this.done) return -1;
    const G = this.G!;
    while (this.k >= this.e) {
      if (++this.cx > this.cx1) { this.cx = this.cx0; if (++this.cz > this.cz1) { this.done = true; return -1; } }
      const cell = this.cz * G.dim + this.cx;
      this.k = G.starts[cell]; this.e = G.starts[cell + 1];
    }
    return G.items[this.k++];
  }
}
