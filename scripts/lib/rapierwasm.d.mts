// Types for the Rapier wasm esbuild plugin (rapierwasm.mjs) so TypeScript scripts can import it (scripts/worldhash.ts).
import type { Plugin } from 'esbuild';
export function rapierWasm(outDir: string, write?: (file: string, contents: string | Uint8Array) => boolean): Plugin;
