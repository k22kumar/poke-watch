// The balance rule file in the browser (task BR, D28; docs/BALANCE_RULES.md). The build bundles content/balance.txt
// (`__BALANCE__`); under `npm run dev` (`__BALANCE_LIVE__`) the page also reads the served copy (dist/balance.txt, kept in
// step by scripts/dev.mjs) once a second while its tab is shown, and hands every saved change to `onChange`. Reading
// never throws: a line it cannot read is a problem, named on screen and in the console, and its rule is skipped.
import { parseRules, problemText, type ParsedRules } from '../rules/balancefile';

declare const __BALANCE__: string | undefined;
declare const __BALANCE_LIVE__: boolean | undefined;

const bundled = typeof __BALANCE__ === 'string' ? __BALANCE__ : '';
const live = typeof __BALANCE_LIVE__ === 'boolean' && __BALANCE_LIVE__;

export class BalanceFile {
  text = bundled;
  parsed: ParsedRules = parseRules(bundled);
  /** a saved file was read (live reload only) */
  onChange: ((p: ParsedRules) => void) | null = null;
  private busy = false;

  constructor() {
    report(this.parsed);
    // the define is read here again, not through `live`: only so does the bundler see that a production page never calls
    // whileShown, and leaves it out (the page is then the same bytes as before it: docs/tasks/QM3.md)
    if (live && location.protocol.startsWith('http')) (typeof __BALANCE_LIVE__ === 'boolean' && __BALANCE_LIVE__ ? whileShown : setInterval)(() => void this.poll(), 1000);
  }

  /** read the served file once (every second under `npm run dev`, while the tab is shown); exported for the tests */
  async poll() {
    if (this.busy) return;
    this.busy = true;
    try {
      const res = await fetch(`balance.txt?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const text = await res.text();
      if (text === this.text) return;
      this.text = text;
      this.parsed = parseRules(text);
      report(this.parsed);
      this.onChange?.(this.parsed);
    } catch {
      // the dev server restarting: try again next second
    } finally {
      this.busy = false;
    }
  }
}

/** Run `poll` every `everyMs` while the page is shown, and at once when it is shown again: a hidden tab asks the dev
 *  server for nothing, and a rule saved meanwhile is there as soon as the tab is back (task QM3) */
export function whileShown(poll: () => void, everyMs: number, page: Pick<Document, 'visibilityState' | 'addEventListener'> = document) {
  let timer: ReturnType<typeof setInterval> | null = null;
  const follow = () => {
    const shown = page.visibilityState === 'visible';
    if (shown && timer === null) timer = setInterval(poll, everyMs);
    if (!shown && timer !== null) { clearInterval(timer); timer = null; }
  };
  follow();
  page.addEventListener('visibilitychange', () => { follow(); if (page.visibilityState === 'visible') poll(); });
}

/** The move lab's try file as the dev server reads it (task ML; docs/LAB.md): `then` gets it at once and after every save. Resolves after
 *  the first read, whether it worked or not. Called only by src/ui/movelab.ts, so a page for players holds none of it */
export function onLabTry(then: (file: { text: string; error: string }) => Promise<void>): Promise<void> {
  let last: string | null = null, busy = false;
  const poll = async () => {
    if (busy) return;
    busy = true;
    try {
      const res = await fetch(`lab-try.json?t=${Date.now()}`, { cache: 'no-store' }), got = res.ok ? await res.text() : last;
      if (got !== null && got !== last) { last = got; await then(JSON.parse(got)); }
    } catch {
      // the dev server restarting: try again next second
    } finally { busy = false; }
  };
  whileShown(() => void poll(), 1000);
  return poll();
}

function report(p: ParsedRules) {
  for (const q of p.problems) console.warn(problemText(q));
}

/** a one-line summary for the on-screen note */
export function summary(p: ParsedRules): string {
  const on = p.set.rules.filter((r) => r.on).length, off = p.set.rules.length - on;
  const bits = [`${on} rule${on === 1 ? '' : 's'} on`];
  if (off) bits.push(`${off} off`);
  if (p.skipped.length) bits.push(`${p.skipped.length} skipped: ${problemText(p.problems.find((q) => q.rule === p.skipped[0]) ?? p.problems[0])}`);
  else if (p.problems.length) bits.push(problemText(p.problems[0])); // a problem that skipped no rule is still named
  return bits.join(', ');
}
