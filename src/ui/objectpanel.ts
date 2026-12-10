// The change yard's developer controls (task SH4; docs/SHAPES.md 11; the owner's walk 3): keys that change the shape
// test ground's interactive objects while you play, and a small readout of the object picked. main.ts builds one only on
// a run with the shape switch on (?shapes=1) whose map has interactive objects, so elsewhere nothing here runs.
// The keys are none of the game's default bindings (src/input/bindings.ts) nor the camera lab's (src/ui/camlab.ts), and
// they work while the mouse is locked: a change is asked through the sim's command (src/sim/objects.ts objectChange)
// and lands at the next tick, as the scripted scenario's do.
import type { ObjectChange, ObjectRec, ObjectState } from '../sim/objects';
import type { AuthoredMap, ShapeSource } from '../world/ir';

/** the keys: pick the next object, move it, turn it, change its shape, cycle its state, remove or restore it, reset it */
export const OBJECT_KEYS = { pick: 'KeyT', move: 'KeyG', turn: 'KeyY', shape: 'KeyU', state: 'KeyB', remove: 'KeyX', reset: 'KeyZ' } as const;
/** a move goes this far east of where the map put it, then back (m); a turn is this many degrees more */
const MOVE = 2, TURN = 30;
/** a shape change scales a generator's size parameters by this, then back */
const SCALE = 0.7;
/** the generator parameters that are sizes (scaled by a shape change); every other one (seeds, counts, angles) stays */
const SIZES = new Set(['w', 'd', 'h', 't', 'r', 'r1', 'x0', 'z0', 'x1', 'z1', 'size']);

export interface ObjectPanelHooks {
  /** the run's objects (null: no run, or the shape switch is off) */
  objects(): ObjectState | null;
  /** the run's map, and its lattice (m a cell: the envelope's) */
  map(): AuthoredMap | null;
  lattice(): number;
  /** ask a change (the sim's command) */
  change(id: string, change: ObjectChange): void;
  /** a run is on and no menu is open */
  playing(): boolean;
}

/** a generator source with its size parameters scaled (a part list stays as it is: null) */
export function scaled(s: ShapeSource, k: number): ShapeSource | null {
  if (!('gen' in s)) return null;
  const params: Record<string, number> = {};
  for (const [key, v] of Object.entries(s.params)) params[key] = SIZES.has(key) ? Math.round(v * k) : v;
  return { gen: s.gen, params, seed: s.seed };
}

export class ObjectPanel {
  private pick = 0;
  /** per object: moved, scaled (the toggles the keys flip) */
  private moved = new Set<string>();
  private small = new Set<string>();
  private readonly el: HTMLDivElement;
  private last = '';
  constructor(private readonly hooks: ObjectPanelHooks) {
    const el = document.createElement('div');
    el.id = 'object-panel';
    Object.assign(el.style, {
      position: 'fixed', left: '12px', bottom: '12px', zIndex: '40', pointerEvents: 'none', whiteSpace: 'pre',
      font: '12px/1.45 ui-monospace, Menlo, monospace', color: '#f4f1e8', background: 'rgba(20, 24, 20, 0.72)', padding: '8px 10px', borderRadius: '6px',
    });
    document.body.appendChild(el);
    this.el = el;
    window.addEventListener('keydown', (e) => this.key(e));
    window.setInterval(() => this.draw(), 250);
    this.draw();
  }

  /** the interactive objects, by id (the yard's; a static object that changed joins them) */
  private list(): ObjectRec[] {
    return (this.hooks.objects()?.list ?? []).filter((o) => o.category === 'interactive');
  }

  private key(e: KeyboardEvent) {
    if (e.repeat || !this.hooks.playing()) return;
    const L = this.list(), map = this.hooks.map();
    if (!L.length || !map) return;
    const K = OBJECT_KEYS;
    if (e.code === K.pick) { this.pick = (this.pick + 1) % L.length; this.draw(); return; }
    const o = L[this.pick % L.length], ir = (map.ir.objects ?? []).find((q) => q.id === o.id);
    if (!ir) return;
    const lat = 1 / this.hooks.lattice(); // lattice cells a metre
    const home: [number, number] = [ir.at[0] / lat, ir.at[1] / lat];
    let change: ObjectChange | null = null;
    switch (e.code) {
      case K.move: {
        const away = !this.moved.has(o.id);
        if (away) this.moved.add(o.id); else this.moved.delete(o.id);
        change = { at: away ? [home[0] + MOVE, home[1]] : home };
        break;
      }
      case K.turn: change = { yaw: o.pose.yaw + (TURN * Math.PI) / 180 }; break;
      case K.shape: {
        const smaller = !this.small.has(o.id), base = o.state === '' ? ir.shape : ir.states?.[o.state] ?? null, s = base ? scaled(base, smaller ? SCALE : 1) : null;
        if (!s) break;
        if (smaller) this.small.add(o.id); else this.small.delete(o.id);
        change = { shape: s };
        break;
      }
      case K.state: {
        const names = ['', ...Object.keys(ir.states ?? {})];
        if (names.length < 2) break;
        change = { state: names[(names.indexOf(o.state) + 1) % names.length] };
        this.small.delete(o.id);
        break;
      }
      case K.remove: change = o.exists ? { remove: true } : { state: o.state }; this.small.delete(o.id); break;
      case K.reset: change = { at: home, yaw: ir.yaw, state: '' }; this.moved.delete(o.id); this.small.delete(o.id); break;
      default: return;
    }
    if (change) this.hooks.change(o.id, change);
    this.draw();
  }

  private draw() {
    const L = this.list(), map = this.hooks.map();
    let text: string;
    if (!L.length || !map) text = 'change yard: no interactive object on this map';
    else {
      const o = L[this.pick % L.length], ir = (map.ir.objects ?? []).find((q) => q.id === o.id), states = Object.keys(ir?.states ?? {});
      const K = (c: string) => c.replace(/^Key/, '');
      const m = this.hooks.lattice();
      text = [
        `change yard (${this.pick % L.length + 1}/${L.length}): ${o.id}${o.exists ? '' : ' (removed)'}`,
        `  at ${(o.pose.at[0] * m).toFixed(2)}, ${(o.pose.at[1] * m).toFixed(2)}  turned ${Math.round((o.pose.yaw * 180) / Math.PI)}°  state ${o.state || 'base'}  changes ${o.revision}`,
        `${K(OBJECT_KEYS.pick)} next object   ${K(OBJECT_KEYS.move)} move ${MOVE} m east / back   ${K(OBJECT_KEYS.turn)} turn ${TURN}°`,
        `${K(OBJECT_KEYS.shape)} shape ×${SCALE} / back   ${K(OBJECT_KEYS.state)} state${states.length ? ` (${['base', ...states].join(', ')})` : ': none'}   ${K(OBJECT_KEYS.remove)} remove / restore   ${K(OBJECT_KEYS.reset)} reset`,
      ].join('\n');
    }
    if (text !== this.last) { this.el.textContent = text; this.last = text; }
  }
}
