// Types for the part of threebundle.mjs that a TypeScript file imports (tests/movelab.test.ts).
import type { Metafile, Plugin } from 'esbuild';
export const withoutLab: Plugin;
export function assertNoLab(metafile: Metafile, js: string): void;
