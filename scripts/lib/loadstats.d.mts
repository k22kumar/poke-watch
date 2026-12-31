// Types for the load statistics (loadstats.mjs) so TypeScript scripts and tests can import it.
import type { RunLine } from './runcost';
export const RUN_LOG: string;
export function parseRunLog(text: string): RunLine[];
export function segments(cmd: string): string[];
export function heavyRuns(cmd: string): ('gates' | 'suite')[];
export function weekOf(iso: string): string;
export interface HeavyRun { by: string; start: string; end: string | null; kind: 'gates' | 'suite'; gates: number; suites: number }
export function heavyScan(by: string): { add(record: unknown): void; runs(): HeavyRun[] };
export interface HeavyWeek {
  week: string; gateRuns: number; gateHours: number; suiteRuns: number; suiteHours: number;
  reviewerGateRuns: number; reviewerGateHours: number; noEnd: number; busyHours: number; overlapHours: number;
}
export function heavyByWeek(runs: HeavyRun[]): HeavyWeek[];
export interface Repeat { runs: number; wallSec: number; cpuSec: number }
export function repeats(log: RunLine[]): { runs: number; clean: number; sameCommit: Repeat; sameTree: Repeat; sameButDocs: Repeat };
export declare function reuseReport(log: unknown[]): { reused: number; both: { gate: string; inputs: string; pass: number; fail: number }[] };
