// The vegetation's batches (task VS; src/rules/shadows.ts VEG_BATCHING): where three reads a batch's instance matrices.
// Pure (no three): the browser's render/three/envassets.ts sizes its batches with it, and tests/shadows.test.ts reads it.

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
