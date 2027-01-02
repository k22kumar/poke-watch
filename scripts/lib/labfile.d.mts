// Types for labfile.mjs so the TypeScript files can import it (scripts/lab.ts, tests/movelab.test.ts).
export const TRY_FILE: string;
export function readTryFile(file?: string): Promise<{ text: string; error: string }>;
export function tryModule(text: string): Promise<unknown>;
