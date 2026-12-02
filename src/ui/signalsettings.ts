// Settings → Signals (task I2c; owner 2026-12-02, docs/tasks/I2c.md "Answers" 3): the team colour presets (Standard,
// red-green protanopia and deuteranopia, blue-yellow tritanopia) and Custom with the player's own two colours, a live
// preview in colour, greyscale and the three simulated deficiencies, a warning when the two colours may be hard to tell
// apart (the player may keep them), Reset colours, and the pulse switch (Auto follows the system's reduced-motion
// setting). Presentation only: none of it changes what a player can see or detect. Shown while the 3D view draws the
// game (main.ts), so the page without it is unchanged.
import { PRESETS, PRESET_DEFAULT, teamPalettes, toHex, type PresetId, type Rgb } from '../rules/teamcolours';
import { RENDERINGS, rendered, teamsApart, type Rendering } from '../render/signalcolour';
import { SIGNAL_LOOK } from '../rules/signals';

export interface SignalSettings { teamColours: PresetId; ownColour: string; hostileColour: string; signalPulse: 'auto' | 'on' | 'off' }

const RENDER_LABEL: Record<Rendering, string> = { colour: 'Colour', greyscale: 'Greyscale', protanopia: 'Protan', deuteranopia: 'Deutan', tritanopia: 'Tritan' };
const css = (c: Rgb) => toHex(c);

/** the preview: per rendering, the own marker (a smooth solid ring and its pip) and a hostile warning (a notched dashed
 *  ring with its icon), with the keyline tones, as the 3D view draws them */
export function drawPreview(cv: HTMLCanvasElement, own: Rgb, hostile: Rgb) {
  const g = cv.getContext('2d')!, n = RENDERINGS.length, w = cv.width / n, h = cv.height;
  const K = SIGNAL_LOOK, dark = K.keyDark, light = K.keyLight;
  g.clearRect(0, 0, cv.width, cv.height);
  RENDERINGS.forEach((r, k) => {
    const x0 = k * w, R = (c: Rgb) => css(rendered(c, r));
    g.fillStyle = R([0.46, 0.66, 0.36]); g.fillRect(x0 + 2, 0, w - 4, h - 14); // a meadow ground
    const ring = (cx: number, cy: number, rad: number, col: Rgb, dashed: boolean, notched: boolean) => {
      const steps = 48;
      for (let s = 0; s < steps; s++) {
        const a0 = (s / steps) * Math.PI * 2, a1 = ((s + 1) / steps) * Math.PI * 2;
        const rr = notched ? rad * (1 - ((s % 4) / 4) * 0.12) : rad;
        const gap = dashed && s % 3 === 2;
        for (const [rw, c] of [[rr, dark], [rr - 2, gap ? dark : col], [rr - 4.5, light]] as [number, Rgb][]) {
          g.strokeStyle = R(c); g.lineWidth = 2.2; g.beginPath(); g.arc(cx, cy, rw, a0, a1 + 0.02); g.stroke();
        }
      }
    };
    ring(x0 + w * 0.3, h * 0.42, 13, own, false, false);
    g.fillStyle = R(light); g.beginPath(); g.moveTo(x0 + w * 0.3, h * 0.42 - 20); g.lineTo(x0 + w * 0.3 + 4, h * 0.42 - 15); g.lineTo(x0 + w * 0.3 - 4, h * 0.42 - 15); g.fill();
    ring(x0 + w * 0.72, h * 0.42, 13, hostile, true, true);
    g.fillStyle = R(light); g.fillRect(x0 + w * 0.72 - 1.5, h * 0.42 - 7, 3, 9); g.fillRect(x0 + w * 0.72 - 1.5, h * 0.42 + 4, 3, 3);
    g.fillStyle = '#e8eefc'; g.font = '10px ui-sans-serif, system-ui'; g.textAlign = 'center';
    g.fillText(RENDER_LABEL[r], x0 + w / 2, h - 3);
  });
}

/** the section's rows. `h`, `seg`, `toggle`-style builders come from ui.ts so the look matches the rest of Settings */
export function signalSection(
  S: SignalSettings,
  h: (tag: string, attrs?: Record<string, unknown>, ...kids: (Node | string | null | false | undefined)[]) => HTMLElement,
  seg: (label: string, opts: [string, string | number][], get: () => string | number, set: (v: any) => void) => HTMLElement[],
  btn: (label: string, onclick: () => void, cls?: string) => HTMLElement,
  changed: () => void,
  /** rebuild the Settings screen (Reset colours: every control shows the reset values) */
  rebuild: () => void = () => {},
): HTMLElement[] {
  const preview = h('canvas', { width: 360, height: 62, class: 'signal-preview', 'aria-label': 'Preview of your side and the enemy side in colour, greyscale and three kinds of colour blindness' }) as HTMLCanvasElement;
  const warn = h('p', { class: 'note warn', role: 'status' });
  const own = h('input', { type: 'color', 'aria-label': 'Your side' }) as HTMLInputElement;
  const hostile = h('input', { type: 'color', 'aria-label': 'Enemy side' }) as HTMLInputElement;
  const pickers = h('div', { class: 'settings' }, h('label', {}, 'Your side'), own, h('span', {}), h('label', {}, 'Enemy side'), hostile, h('span', {}));
  const refresh = () => {
    const P = teamPalettes(S.teamColours, S.ownColour, S.hostileColour);
    own.value = toHex(P.own.main); hostile.value = toHex(P.hostile.main);
    pickers.style.display = S.teamColours === 'custom' ? '' : 'none';
    drawPreview(preview, P.own.main, P.hostile.main);
    const t = teamsApart(P.own, P.hostile);
    warn.textContent = t.pass ? '' : `These two colours may be hard to tell apart (${RENDER_LABEL[t.worst].toLowerCase()}). Shapes and patterns still tell the sides apart. You can keep them, or pick others.`;
  };
  own.oninput = () => { S.ownColour = own.value; refresh(); changed(); };
  hostile.oninput = () => { S.hostileColour = hostile.value; refresh(); changed(); };
  const presets: [string, string][] = [...(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((id) => [PRESETS[id].name, id] as [string, string]), ['Custom', 'custom']];
  const rows = [
    h('h3', {}, 'Signals'),
    h('div', { class: 'settings' },
      ...seg('Team colours', presets, () => S.teamColours, (v) => {
        // switching to Custom starts from the colours on screen
        if (v === 'custom' && S.teamColours !== 'custom') { const P = teamPalettes(S.teamColours); S.ownColour = toHex(P.own.main); S.hostileColour = toHex(P.hostile.main); }
        S.teamColours = v; refresh();
      }),
      ...seg('Signal pulsing', [['Auto (system)', 'auto'], ['On', 'on'], ['Off', 'off']], () => S.signalPulse, (v) => { S.signalPulse = v; })),
    pickers,
    h('div', { class: 'signal-preview-row' }, preview),
    warn,
    h('div', { class: 'row-btns' }, btn('Reset colours', () => {
      S.teamColours = PRESET_DEFAULT; S.ownColour = toHex(PRESETS[PRESET_DEFAULT].own.main); S.hostileColour = toHex(PRESETS[PRESET_DEFAULT].hostile.main); changed(); rebuild();
    }, 'btn small')),
    h('p', { class: 'note' }, 'Team colours change how signals look, never what you can see. Every signal keeps its shape, pattern and symbol, so no signal relies on colour alone. Pulsing never carries information: Off loses nothing.'),
  ];
  refresh();
  return rows;
}
