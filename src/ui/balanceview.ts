// The balance rules' "why" view (task BR; docs/BALANCE_RULES.md "See why"): a dev overlay, opened with ?balance=why,
// listing for the field Pokémon each rule that matched and every value against its base. The same data is on the
// console: pokewatch.balance().
import { whyOf, type WhyView } from '../sim/balance';
import type { SimContext } from '../sim/types';
import type { ParsedRules } from '../rules/balancefile';
import { problemText } from '../rules/balancefile';

const fmt = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(Math.abs(x) < 1 ? 3 : 2));

export class BalanceView {
  private el: HTMLDivElement;
  private sig = '';
  private t = 0;

  constructor() {
    this.el = document.createElement('div');
    this.el.id = 'balance-why';
    Object.assign(this.el.style, {
      position: 'fixed', left: '8px', top: '8px', zIndex: '60', maxWidth: '420px', maxHeight: '80vh', overflow: 'auto',
      padding: '8px 10px', background: 'rgba(12,16,24,0.82)', color: '#e8eef8', font: '12px/1.35 monospace',
      borderRadius: '6px', pointerEvents: 'none', whiteSpace: 'pre',
    } as CSSStyleDeclaration);
    document.body.append(this.el);
  }

  /** redraw at most four times a second, and only when something changed */
  update(ctx: SimContext | null, file: ParsedRules, dt: number) {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.25;
    const text = ctx ? render(whyOf(ctx), file) : 'Balance rules: no match running.';
    if (text === this.sig) return;
    this.sig = text;
    this.el.textContent = text;
  }
}

export function render(v: WhyView, file: ParsedRules): string {
  const lines = [`Balance rules for ${v.species}  (rule set ${v.fingerprint})`];
  lines.push(v.rules.length ? `Rules that match: ${v.rules.join('; ')}` : 'No rule matches this Pokémon.');
  for (const q of file.problems) lines.push('! ' + problemText(q));
  lines.push('');
  for (const r of v.rows) {
    const changed = r.value !== r.base;
    const why = r.applied.map((a) => `${a.rule} (${a.op} ${fmt(a.value)})`).join(', ');
    lines.push(`${changed ? '*' : ' '} ${r.name.padEnd(17)} ${fmt(r.value).padStart(8)}  base ${fmt(r.base).padStart(7)} ${r.unit}${why ? '  <- ' + why : ''}`);
  }
  return lines.join('\n');
}
