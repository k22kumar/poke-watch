// The split HUD's drawings for actions (task HC), as they stand in the approved mockup (docs/tasks/combat-hud/v2.1.html):
// eleven moves by their key, Dash and Guard. A move without a drawing here uses its shape's glyph (ui/pixicons.ts). The
// artwork is provisional (D71). Paths in a 48 x 48 box, drawn in the current colour.
export const ACTION_ART: Record<string, string> = {
  ember: '<path fill-rule="evenodd" d="M37 3c-6 4-9 9-9 15-5-3-5-8-5-11C18 11 6 19 6 30a15 15 0 0 0 16 15c10 0 17-7 17-17 0-5-3-8-3-14 0-3 0-6 1-11ZM23 24c-2 5-9 7-9 13a8 8 0 0 0 1 4 10 10 0 0 1-5-10c0-4 2-8 6-12 0 3 1 5 3 7l4-2Z"/><path d="M9 10l5-6v6l-5 5zM41 20l3-6 1 5-3 5z" opacity=".8"/>',
  scratch: '<path d="M7 37C8 24 15 13 25 7 18 14 13 23 12 33ZM15 42C16 26 25 11 36 6 26 17 22 28 21 37ZM25 42C27 29 35 17 44 14 37 23 33 30 31 38Z"/>',
  dragon_breath: '<path d="m4 25 15-8 2 4L40 8l-6 11 12-3-7 9 7 7-13-2 5 10-17-12-2 4z"/><path d="m4 18 9-7 5 2-7 4zm3 13 11 4-4 3-7-3z" opacity=".64"/>',
  tackle: '<path d="M12 7h11l17 17-17 17H12l17-17Z"/><path d="m4 17 12-1 5 5H2Zm0 10h17l-5 5-13-1Z" opacity=".75"/><path d="m31 8 12 7-2 3z"/>',
  rage: '<path fill-rule="evenodd" d="m5 7 15 9 5-14 5 13 14-6-6 13 8 8-14 1 1 14-11-9-11 8 1-13-10-4 11-6Zm16 14-8 5 6 1-2 8 6-5 7 5-1-8 7-2-8-4-3-9Z"/>',
  wrap: '<g fill="none" stroke="currentColor" stroke-width="4.6" stroke-linecap="round" transform="rotate(-25 24 24)"><path d="M39 12C38 4 12 5 9 12c-3 7 15 7 27 11 11 5 1 13-7 13"/><path d="M30 12C11 12-3 22 13 27c14 5 26 2 26 9 0 7-26 8-30 2"/><path d="M10 30C-1 41 19 42 22 36"/></g>',
  steel_wing: '<path d="M4 22C20 20 33 11 45 4l-4 11-21 9 19-5-6 9-19 3 16 1-9 8H9z"/><path d="M11 42h8l-3 4H9Z" opacity=".7"/>',
  hone_claws: '<path d="M3 35c8-3 16-12 21-24L9 25zm9 6c12-5 20-16 21-26L18 31zm12 2c8-1 17-11 18-22L29 35Z"/><path d="m12 4 2 6 6 2-6 2-2 6-2-6-6-2 6-2zm25-3 2 5 4 2-4 1-2 5-2-5-4-1 4-2z"/>',
  iron_defense: '<path fill-rule="evenodd" d="m24 3 18 8-2 17-16 16L8 28 6 11Zm0 5-13 6 2 12 11 11 11-11 2-12Z"/><path d="m24 12 10 4-2 8-8 9z"/>',
  arm_thrust: '<path d="M13 18V9q2-5 5-1v12h2V5q3-5 5 0v14h2V6q3-4 5 1v14h2V11q3-5 5 0v17l-6 11H19L7 25q-2-6 5-2l6 6-1-7zM19 41h14v4H19Z"/>',
  brine: '<path fill-rule="evenodd" d="M24 3C20 12 9 20 9 29a15 15 0 0 0 30 0C39 21 28 10 24 3Zm-7 21c-3 8 2 13 9 15-8 2-17-7-9-15Z"/><circle cx="40" cy="14" r="3"/><circle cx="9" cy="10" r="2"/>',
  '@dash': '<path d="M13 6h8l17 18-17 18h-8l16-18zM4 14h8l9 10-9 10H4l9-10z"/><path d="M29 6h6l10 11-3 3z" opacity=".7"/>',
  '@guard': '<path d="m4 14 7-7 11 11-7 7zm19 19 8-8 13 12-8 8z"/><path d="M4 37 32 9l7 7L11 44zM30 6l4-4 11 11-4 4zm-4-1-2 8-3-8z"/>',
};

export const artSvg = (body: string, cls: string, box = '0 0 48 48') => `<svg class="${cls}" aria-hidden="true" viewBox="${box}" fill="currentColor">${body}</svg>`;
