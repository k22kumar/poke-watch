// The vegetation's batches (task VS; src/rules/shadows.ts VEG_BATCHING): a map's placed props grouped into one instanced
// batch per family, variant and square cell, so each batch can be culled to a view's frustum. Pure (no three): the
// browser's render/three/envassets.ts draws the groups, and tests/shadows.test.ts reads them in Node.
import type { PropPlacement } from '../../rules/envart';

export interface PropGroup { family: string; variant: number; /** the cell's index pair, null for one batch over the map */ cell: [number, number] | null; list: PropPlacement[] }

/** the placements grouped by family, variant and the cell of `cellOf(family)` metres they stand in (0: no cells), in the
 *  order each group is first met; within a group, the placements keep their order */
export function groupPlacements(places: readonly PropPlacement[], cellOf: (family: string) => number): PropGroup[] {
  const groups = new Map<string, PropGroup>();
  for (const p of places) {
    const c = cellOf(p.family), cell: [number, number] | null = c > 0 ? [Math.floor(p.at[0] / c), Math.floor(p.at[1] / c)] : null;
    const k = `${p.family}|${p.variant}|${cell ? cell.join(',') : ''}`;
    let g = groups.get(k);
    if (!g) groups.set(k, (g = { family: p.family, variant: p.variant, cell, list: [] }));
    g.list.push(p);
  }
  return [...groups.values()];
}

/** the most matrices a batch is given room for to keep it off three's uniform-buffer path (1 MB of matrices). A renderer
 *  whose uniform buffers hold more than this keeps such a batch's matrices in a uniform buffer */
export const MAX_ATTRIBUTE_ROOM = 16384;

/** how many instance matrices to make room for in a batch of `count` instances so that three reads them as an instanced
 *  vertex attribute (src/rules/shadows.ts `VegBatching.matrices`): three 0.187 (nodes/accessors/Instance.js) keeps a
 *  batch's matrices in a uniform buffer when room × 64 bytes fits `uniformLimit` (the renderer's limit in bytes), so the
 *  room is one matrix more than the limit holds. The batch still draws `count` instances */
export function attributeRoom(count: number, uniformLimit: number): number {
  const over = Math.floor(uniformLimit / 64) + 1;
  return count >= over || !(over <= MAX_ATTRIBUTE_ROOM) ? count : over;
}
