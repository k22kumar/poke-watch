// Types for devserve.mjs so the TypeScript tests can import it (tests/devserver.test.ts).
import type { Server } from 'node:http';
export function devServer(source: string | { get(name: string): Uint8Array | undefined }, freshPage: () => Promise<unknown>): Server;
