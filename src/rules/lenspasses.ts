// The material roles that may fade between the lens and the Pokémon where they hide without stopping a shot
// (render/three/worldmat.ts TacFade; what stops a shot stops the lens and never fades: rules/camera.ts obstructionOf).
// The aim of a ray that carries no `lensPass` passes them too (physics' lensPasses: src/sim/aim.ts; TW4 removes that,
// ROADMAP F330). Its own module with no imports, so the three.js side file reads it without bundling the rules.
export const LENS_PASSES: readonly string[] = ['cover', 'foliage', 'trunk'];
