// Types for the machine reader (machineload.mjs) so TypeScript scripts and tests can import it.
export const DISTURBED_EXIT: 75;
export interface Limit { gpu?: number; gpuPeak?: number; gpuPeakOver?: number; cores?: number }
export const LIMITS: Record<'gpu-release' | 'perf-sim' | 'shapechange', Limit>;
export const REPEAT: { waitMin: number; readings: number; sec: number };
export type EnergyMode = 'automatic' | 'low' | 'high';
/** `thermalPressure`: 0 is nominal, any other value means that macOS reports thermal pressure. */
export interface MachineState { energyMode: EnergyMode | null; thermalPressure: number | null }
export function parseEnergyMode(text: string): EnergyMode | null;
export function parsePressure(text: string): number | null;
export function machineState(): MachineState;
export interface GpuClient { pid: number; ns: number }
export function parseGpuClients(text: string): Map<string, GpuClient>;
export function treeOf(root: number, text: string): Set<number>;
export function gpuBetween(a: Map<string, GpuClient>, b: Map<string, GpuClient>, own: Set<number>): { own: number; other: number };
export function otherCores(a: { at: number; busy: number; own: number }, b: { at: number; busy: number; own: number }): number;
export interface Lap { sec: number; cores: number | null; gpu: number | null }
export function quietest(laps: Lap[], n: number): Lap[];
export function readings(laps: Lap[]): { cores: number | null; gpu: number | null; gpuPeak: number | null };
export function disturbance(laps: Lap[], limit: Limit, states?: MachineState[], over?: boolean): string | null;
export function reportMachine(check: keyof typeof LIMITS, laps: Lap[], states: MachineState[], measured: string, over?: boolean): string | null;
export interface Watch { laps: Lap[]; lap(): Lap }
export function startWatch(what?: { cores?: boolean; gpu?: boolean }): Watch;
