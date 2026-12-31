export interface Proc { pid: number; ppid: number; start: string; marked: boolean }
export interface StopOptions { grace?: number; spare?: number[]; mark?: string | null }
export const MARK: 'GATES_JOB';
export const GRACE_MS: number;
export function parsePs(text: string, mark?: string | null): Proc[];
export function readPs(mark: string | null): Proc[] | null;
export function under(roots: Iterable<number>, procs: Proc[]): Proc[];
export function stopTree(roots: number[], options?: StopOptions & { read?: (mark: string | null) => Proc[] | null }): Promise<boolean>;
export function watchRunner(mark: string): () => void;
export function startStop(roots: number[], options?: StopOptions): Promise<boolean>;
