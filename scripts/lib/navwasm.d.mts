// Types for the recast-navigation wasm esbuild plugin (navwasm.mjs) so TypeScript scripts can import it
// (scripts/worldhash.ts).
import type { Plugin } from 'esbuild';
export function navWasm(outDir: string, write?: (file: string, contents: string | Uint8Array) => boolean): Plugin;
