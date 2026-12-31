// Types for output.mjs so the TypeScript tests can import it (tests/devserver.test.ts).
type Write = (file: string, contents: string | Uint8Array) => boolean;
export function diskOutput(dir: string): { write: Write; prune(folders: string[]): void };
export function memoryOutput(dir: string): { write: Write; get(name: string): Buffer | undefined };
