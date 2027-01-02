// The move lab's state on the page (task ML; docs/LAB.md): which moves, try, version and opponents the next fight has, and what to tell the
// player. No page and no run in here: src/ui/movelab.ts draws it and starts the fights.
import type { FoeChoice } from './data';
import { fightRules, startFight } from './fight';
import { KIT } from './kit';
import { BUTTONS, errorText, readTry, type Try, type Which } from './try';
import { defaultRules } from '../rules/defaults';
import type { SimContext } from '../sim/types';

export class Bench {
  /** a move picked for each button (null: the Pokémon's own) */
  readonly picks: (string | null)[] = BUTTONS.map(() => null);
  foes: FoeChoice = 'none';
  /** the try that is on, and where it came from: 'file', a ready try's id, or '' */
  tri: Try | null = null;
  from = '';
  which: Which = 'A';
  /** the mistake on screen ('': none) */
  trouble = '';
  /** a fight with the choices as they are now has not started yet; the Pokémon it asks for (null: whoever is played) */
  due = false;
  species: string | null = null;
  /** the file's try that is on can be taken back to this one, which worked */
  private good: Try | null = null;
  /** the quick code that is on stopped with an error, and no earlier try can take its place */
  broke = false;
  /** the try's button in the fight that is on (-1: no try) */
  button = -1;

  /** the file as it was read: what it exports, or the mistake that stopped the reading. A mistake changes nothing but the message, so the last
   *  good try keeps running. `source` undefined: there is no file */
  file(source: unknown, error = '') {
    if (error) { this.trouble = error; return; }
    if (source === undefined) { this.trouble = ''; if (this.from === 'file') this.off(); return; }
    const { tri, problems } = readTry(source, KIT);
    if (!tri) { this.trouble = problems.join('\n'); return; }
    this.take(tri, 'file');
  }

  take(tri: Try, from: string) {
    this.good = this.tri && !this.broke ? this.tri : this.good;
    this.tri = tri; this.from = from;
    this.broke = false;
    this.trouble = '';
    if (!tri.B) this.which = 'A';
    if (tri.foes) this.foes = tri.foes;
    this.species = tri.species ?? null;
    this.due = true;
  }

  off() {
    if (!this.tri) return;
    this.tri = this.good = null; this.from = ''; this.which = 'A'; this.trouble = '';
    this.due = true;
  }

  /** the other version, in the same fight */
  flip(): boolean {
    if (!this.tri?.B) return false;
    this.which = this.which === 'A' ? 'B' : 'A';
    this.due = true;
    return true;
  }

  /** a move for button i (null: the Pokémon's own again). On the try's button it takes the try's place */
  pick(i: number, key: string | null) {
    if (this.tri && i === this.button) this.off();
    this.picks[i] = key;
    this.due = true;
  }

  opponents(choice: FoeChoice) { this.foes = choice; this.due = true; }

  /** nothing here changes a fight: the game is as it is without the lab */
  get idle() { return !this.tri && this.foes === 'none' && this.picks.every((k) => !k); }

  rules() { return this.tri ? fightRules(defaultRules, { tri: this.tri, which: this.which }) : {}; }

  /** the run that was just made becomes this fight */
  start(ctx: SimContext) {
    this.due = false; this.species = null;
    if (!this.idle) this.button = startFight(ctx, this, (e) => this.failed(e));
  }

  /** the quick code stopped with an error: the last try that worked comes back; with none, the fight goes on without the code */
  private failed(e: unknown) {
    this.trouble = `Version ${this.which}: its quick code stopped. ${errorText(e)}`;
    this.broke = true;
    if (!this.good) return;
    this.tri = this.good; this.good = null;
    this.broke = false;
    if (!this.tri.B) this.which = 'A';
    this.species = this.tri.species ?? null;
    this.due = true;
  }
}
