/** What the player reads when a match's map could not be made (src/main.ts failMap): nothing has started, and why. The
 *  tile game's version named Settings → World and a seed; that menu went at X1b-2 and the tile maps at X1b-3, so the
 *  message names neither (tests/mapfail.test.ts). */
export function mapFailMessage(e: unknown): string {
  return `${(e as Error)?.message ?? e}. No match was started.`;
}
