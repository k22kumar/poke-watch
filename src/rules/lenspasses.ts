// The material roles the 3D rig's lens passes through (task I2b): props never stop the lens, they dissolve between it
// and the Pokémon (owner, 2026-11-18, as the old rig: render/chaseinput.ts). Its own module with no imports, so the
// three.js side file reads it without bundling the rules (FRAMING.lensPasses re-exports it).
export const LENS_PASSES: readonly string[] = ['cover', 'foliage', 'trunk'];
