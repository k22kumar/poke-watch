// Struct-of-arrays pools with free lists (PokéBonk keeps enemies, projectiles
// and particles this way; enemy capacity 2,200). Allocation-free during play.

class FreeList {
  private free: Int32Array;
  private top: number;
  constructor(cap: number) {
    this.free = new Int32Array(cap);
    for (let i = 0; i < cap; i++) this.free[i] = cap - 1 - i;
    this.top = cap;
  }
  take(): number {
    return this.top > 0 ? this.free[--this.top] : -1;
  }
  give(i: number) {
    this.free[this.top++] = i;
  }
  get available() {
    return this.top;
  }
}

/** role bits: healer = the healer behaviour (heals what is near it), raider goes for the objective, target = a training
 *  target. 64 and 128 were the Bulwark and the Hexer, 2048 the Hunt target (deleted at pivot step 9, Q20) */
/** role bits on EnemyPool.roles. ranged, healer and swarm are the behaviour's own flags (spawnEnemy sets them from the
 *  species' behaviour); flying from its traversal; raider and target from the spawner. Free bits: 1, 2, 4 (the elite,
 *  alpha and boss roles), 64, 128 (Shielder, Hexer), 1024 (the stampede), 2048 (the Hunt target), all deleted at the
 *  pivot (docs/hero-shooter-pivot.md) */
export const ROLE = { ranged: 8, flying: 16, healer: 32, raider: 256, swarm: 512, target: 4096 } as const;

export class EnemyPool {
  readonly cap: number;
  private fl: FreeList;
  count = 0; // live
  hi = 0; // highest index ever used + 1 (iteration bound)
  alive: Uint8Array;
  gen: Uint32Array;
  x: Float32Array; y: Float32Array; z: Float32Array;
  px: Float32Array; pz: Float32Array; py: Float32Array;
  vx: Float32Array; vz: Float32Array;
  kx: Float32Array; kz: Float32Array;
  hp: Float32Array; maxHp: Float32Array;
  speed: Float32Array; dmg: Float32Array; radius: Float32Array; size: Float32Array;
  /** vertical hit extent (rules/sizing.ts enemyHeight: class height × role size) */
  tall: Float32Array;
  /** movement footprint (rules/sizing.ts footprintOf: the circle walls stop, World.moveBody; 0 = point collision) */
  foot: Float32Array;
  /** seconds left on the flow field after the way ahead was last blocked (hysteresis: sim/enemies.ts) */
  navT: Float32Array;
  /** seconds a wide body has held with no wide route to the player (sim/enemies.ts relocates it past rules.enemy.holdRelocate) */
  holdT: Float32Array;
  species: Int16Array; roles: Uint16Array;
  flash: Float32Array; contactCd: Float32Array; attackCd: Float32Array;
  state: Uint8Array; stateT: Float32Array; tx: Float32Array; tz: Float32Array;
  burn: Float32Array; poison: Float32Array; sleep: Float32Array; root: Float32Array;
  confuse: Float32Array; chill: Float32Array; stun: Float32Array; dot: Float32Array;
  facing: Float32Array; animT: Float32Array; hover: Float32Array; spawnT: Float32Array;
  bossPhase: Uint8Array;
  sx: Float32Array; sz: Float32Array;
  /** index into ABILITY_IDS (+1; 0 = none) and per-enemy ability state (Flash Fire armed, Sturdy spent) */
  ability: Uint8Array; abilityFlag: Uint8Array;
  /** coat (rules/reactions.ts AG index), its depth (1 light, 2 deep) and time left; light-coat cooldown */
  coat: Uint8Array; coatDeep: Uint8Array; coatT: Float32Array; coatIcd: Float32Array;
  /** frozen solid (s) and whether the next physical hit shatters it; lost in steam (s) */
  frozen: Float32Array; blind: Float32Array;
  /** crowd-control meter (s of stun / freeze / root, decaying) and immunity left */
  ccAcc: Float32Array; ccImmune: Float32Array;
  /** Phase 8b Lasso: s left suspended in front of the holder, the hold's Power and the button that keeps it */
  heldT: Float32Array; heldP: Uint8Array; heldBtn: Uint8Array;
  /** seconds in a row its move has been blocked by its own side's bodies (Pokémon collision, task PC: the queue exception) */
  blockT: Float32Array;
  /** the player's charge (its `dashSerial`) that last struck this enemy: with Pokémon collision on, a charge strikes each
   *  Pokémon once (task PC-R, the owner's "One hit per Pokémon", 2026-12-03). 0: none */
  dashHit: Int32Array;
  /** liquid exposure (sim/hazards.ts): liquid kind (0 none, 1 water, 2 lava), s exposed, damage carried below a whole
   *  point, damage since the last cue and the cue timer, the shore it heads for; fall speed over open air */
  hzKind: Uint8Array; hzT: Float32Array; hzAcc: Float32Array; hzCue: Float32Array; hzCueT: Float32Array; hzX: Float32Array; hzZ: Float32Array; fallV: Float32Array;
  /** vertical velocity (m/s, up positive): I1c's 3D stack falls by it (the tile path keeps fallV); a later task's free
   *  vertical flight reads it too (owner's Q2, 2026-11-27; ROADMAP F46) */
  vy: Float32Array;
  /** I1c, the 3D stack: 0 walking on its group's navmesh, 1 on a drop link, 2 off the mesh (knocked, swimming, landed off
   *  it); the drop's plan direction and the distance left to go out (state 1); seconds in states 1 and 2 */
  mesh: Uint8Array; ldx: Float32Array; ldz: Float32Array; lrem: Float32Array; meshT: Float32Array;
  /** I1c, the owner's ground-ray budget answer (2026-11-27): the flat polygon its last ground ray was cast on (-1 none),
   *  the navmesh version then, and that ray's support; a walker staying on that flat polygon reuses it */
  rayPoly: Int32Array; rayY: Float64Array; rayBox: Int32Array;
  /** balance rules (sim/balance.ts, task BR): the entry of the rules matched at spawn (-1: none), and the base speed,
   *  health and hit damage the rules were applied to (kept so a reloaded rule file re-applies to a live enemy) */
  bal: Int32Array; bSpeed: Float32Array; bHp: Float32Array; bDmg: Float32Array;

  constructor(cap: number) {
    this.cap = cap;
    this.fl = new FreeList(cap);
    const F = () => new Float32Array(cap);
    this.alive = new Uint8Array(cap);
    this.gen = new Uint32Array(cap);
    this.x = F(); this.y = F(); this.z = F(); this.px = F(); this.pz = F(); this.py = F();
    this.vx = F(); this.vz = F(); this.kx = F(); this.kz = F();
    this.hp = F(); this.maxHp = F(); this.speed = F(); this.dmg = F(); this.radius = F(); this.size = F(); this.tall = F(); this.foot = F(); this.navT = F(); this.holdT = F();
    this.species = new Int16Array(cap); this.roles = new Uint16Array(cap);
    this.flash = F(); this.contactCd = F(); this.attackCd = F();
    this.state = new Uint8Array(cap); this.stateT = F(); this.tx = F(); this.tz = F();
    this.burn = F(); this.poison = F(); this.sleep = F(); this.root = F();
    this.confuse = F(); this.chill = F(); this.stun = F(); this.dot = F();
    this.facing = F(); this.animT = F(); this.hover = F(); this.spawnT = F();
    this.bossPhase = new Uint8Array(cap);
    this.sx = F(); this.sz = F();
    this.ability = new Uint8Array(cap); this.abilityFlag = new Uint8Array(cap);
    this.coat = new Uint8Array(cap); this.coatDeep = new Uint8Array(cap); this.coatT = F(); this.coatIcd = F();
    this.frozen = F(); this.blind = F(); this.ccAcc = F(); this.ccImmune = F();
    this.heldT = F(); this.heldP = new Uint8Array(cap); this.heldBtn = new Uint8Array(cap); this.blockT = F(); this.dashHit = new Int32Array(cap);
    this.hzKind = new Uint8Array(cap); this.hzT = F(); this.hzAcc = F(); this.hzCue = F(); this.hzCueT = F(); this.hzX = F(); this.hzZ = F(); this.fallV = F(); this.vy = F(); this.rayPoly = new Int32Array(cap).fill(-1); this.rayY = new Float64Array(cap); this.rayBox = new Int32Array(cap); this.mesh = new Uint8Array(cap); this.ldx = F(); this.ldz = F(); this.lrem = F(); this.meshT = F();
    this.bal = new Int32Array(cap).fill(-1); this.bSpeed = F(); this.bHp = F(); this.bDmg = F();
  }

  spawn(): number {
    const i = this.fl.take();
    if (i < 0) return -1;
    this.alive[i] = 1;
    this.gen[i]++;
    this.count++;
    if (i >= this.hi) this.hi = i + 1;
    this.vx[i] = this.vz[i] = this.kx[i] = this.kz[i] = 0;
    this.flash[i] = this.contactCd[i] = this.attackCd[i] = this.stateT[i] = 0;
    this.burn[i] = this.poison[i] = this.sleep[i] = this.root[i] = this.confuse[i] = this.chill[i] = this.stun[i] = this.dot[i] = 0;
    this.state[i] = 0; this.roles[i] = 0; this.bossPhase[i] = 0; this.animT[i] = 0; this.spawnT[i] = 0; this.hover[i] = 0;
    this.ability[i] = 0; this.abilityFlag[i] = 0;
    this.coat[i] = 0; this.coatDeep[i] = 0; this.coatT[i] = 0; this.coatIcd[i] = 0;
    this.frozen[i] = 0; this.blind[i] = 0; this.ccAcc[i] = 0; this.ccImmune[i] = 0;
    this.heldT[i] = 0; this.heldP[i] = 0; this.heldBtn[i] = 0; this.blockT[i] = 0; this.dashHit[i] = 0;
    this.hzKind[i] = 0; this.hzT[i] = 0; this.hzAcc[i] = 0; this.hzCue[i] = 0; this.hzCueT[i] = 0; this.fallV[i] = 0; this.vy[i] = 0; this.rayPoly[i] = -1; this.mesh[i] = 0; this.ldx[i] = 0; this.ldz[i] = 0; this.lrem[i] = 0; this.meshT[i] = 0;
    return i;
  }

  kill(i: number) {
    if (!this.alive[i]) return;
    this.alive[i] = 0;
    this.count--;
    this.fl.give(i);
  }

  clear() {
    for (let i = 0; i < this.hi; i++) if (this.alive[i]) this.kill(i);
  }
}

export const PK = { straight: 0, homing: 1, lob: 2, boomerang: 3, orbit: 4, hostile: 5 } as const;
const HIT_RING = 8;

export class ProjectilePool {
  readonly cap: number;
  private fl: FreeList;
  count = 0;
  hi = 0;
  alive: Uint8Array;
  x: Float32Array; y: Float32Array; z: Float32Array;
  vx: Float32Array; vy: Float32Array; vz: Float32Array;
  life: Float32Array; maxLife: Float32Array; dmg: Float32Array; radius: Float32Array; pierce: Int16Array;
  kind: Uint8Array; element: Uint8Array; target: Int32Array; t: Float32Array;
  ox: Float32Array; oz: Float32Array; ax: Float32Array; az: Float32Array; speed: Float32Array;
  ailment: Uint8Array; chance: Float32Array; knock: Float32Array; drain: Float32Array; aoe: Float32Array;
  cls: Uint8Array; move: Int16Array; size: Float32Array;
  hitE: Int32Array; hitT: Float32Array; hitN: Uint8Array;
  /** Phase 8a profile: a projectile is a light body. Weight 0 (shots) or 1 (lobs, heavy shots); the Push and
   *  Hold Power it carries from its move's capabilities; held state (s left, the button that keeps it); the
   *  species index of the enemy that fired it (-1 = the player's) */
  weight: Uint8Array; pushP: Uint8Array; holdP: Uint8Array; heldT: Float32Array; heldBtn: Uint8Array; src: Int16Array;
  /** Phase 8b: coat depth override (255 = by slot, as before), what happens where it ends (0 none, 1 Heat on the
   *  ground, 2 a Grass patch) and its radius, and an extra agent it carries (Slipstream; 0 none) */
  depth: Uint8Array; fx: Uint8Array; fxR: Float32Array; extra: Uint8Array;
  /** the trajectory model (0 = planar: planar velocity, height set each tick by the map's rule; an aimed shot moves by vx,
   *  vy, vz on swept ordered contacts, sim/effects.ts fly3D: 1 = straight, 2 = homing, 3 = out and back), its launch
   *  height (ox / oz are the launch point), the flight distance it has left (it ends at 0) and the clearance its path needs
   *  from the world (m; rules.aim.needs `room`) */
  traj: Uint8Array; oy: Float32Array; rem: Float32Array; room: Float32Array;

  constructor(cap: number) {
    this.cap = cap;
    this.fl = new FreeList(cap);
    const F = () => new Float32Array(cap);
    this.alive = new Uint8Array(cap);
    this.x = F(); this.y = F(); this.z = F(); this.vx = F(); this.vy = F(); this.vz = F();
    this.life = F(); this.maxLife = F(); this.dmg = F(); this.radius = F(); this.pierce = new Int16Array(cap);
    this.kind = new Uint8Array(cap); this.element = new Uint8Array(cap); this.target = new Int32Array(cap); this.t = F();
    this.ox = F(); this.oz = F(); this.ax = F(); this.az = F(); this.speed = F();
    this.ailment = new Uint8Array(cap); this.chance = F(); this.knock = F(); this.drain = F(); this.aoe = F();
    this.cls = new Uint8Array(cap); this.move = new Int16Array(cap); this.size = F();
    this.hitE = new Int32Array(cap * HIT_RING); this.hitT = new Float32Array(cap * HIT_RING); this.hitN = new Uint8Array(cap);
    this.weight = new Uint8Array(cap); this.pushP = new Uint8Array(cap); this.holdP = new Uint8Array(cap);
    this.heldT = F(); this.heldBtn = new Uint8Array(cap); this.src = new Int16Array(cap);
    this.depth = new Uint8Array(cap); this.fx = new Uint8Array(cap); this.fxR = F(); this.extra = new Uint8Array(cap);
    this.traj = new Uint8Array(cap); this.oy = F(); this.rem = F(); this.room = F();
  }

  spawn(): number {
    const i = this.fl.take();
    if (i < 0) return -1;
    this.alive[i] = 1;
    this.count++;
    if (i >= this.hi) this.hi = i + 1;
    this.hitN[i] = 0;
    this.weight[i] = 0; this.pushP[i] = 0; this.holdP[i] = 0; this.heldT[i] = 0; this.heldBtn[i] = 0; this.src[i] = -1;
    this.depth[i] = 255; this.fx[i] = 0; this.fxR[i] = 0; this.extra[i] = 0;
    this.traj[i] = 0; this.oy[i] = 0; this.rem[i] = 0; this.room[i] = 0;
    this.t[i] = 0; this.vy[i] = 0; this.y[i] = 0; this.aoe[i] = 0; this.drain[i] = 0; this.target[i] = -1; this.size[i] = 1;
    for (let k = 0; k < HIT_RING; k++) this.hitE[i * HIT_RING + k] = -1;
    return i;
  }

  kill(i: number) {
    if (!this.alive[i]) return;
    this.alive[i] = 0;
    this.count--;
    this.fl.give(i);
  }

  /** true if projectile i hit enemy e within the last `cool` seconds (time = sim time) */
  recentlyHit(i: number, e: number, now: number): boolean {
    const b = i * HIT_RING;
    for (let k = 0; k < HIT_RING; k++) if (this.hitE[b + k] === e && this.hitT[b + k] > now) return true;
    return false;
  }
  markHit(i: number, e: number, until: number) {
    const k = this.hitN[i]++ % HIT_RING;
    this.hitE[i * HIT_RING + k] = e;
    this.hitT[i * HIT_RING + k] = until;
  }

  clearHostile() {
    for (let i = 0; i < this.hi; i++) if (this.alive[i] && this.kind[i] === PK.hostile) this.kill(i);
  }
  clear() {
    for (let i = 0; i < this.hi; i++) if (this.alive[i]) this.kill(i);
  }
}

export const ZK = { damage: 0, root: 1, meteor: 2, hostileSlam: 3, dashHit: 4, heal: 5, steam: 6 } as const;

export class ZonePool {
  readonly cap: number;
  private fl: FreeList;
  count = 0;
  hi = 0;
  alive: Uint8Array;
  x: Float32Array; z: Float32Array; radius: Float32Array; life: Float32Array; maxLife: Float32Array;
  tick: Float32Array; tickT: Float32Array; dmg: Float32Array; element: Uint8Array; attach: Uint8Array;
  pull: Float32Array; kind: Uint8Array; ailment: Uint8Array; chance: Float32Array; knock: Float32Array;
  delay: Float32Array; cls: Uint8Array; move: Int16Array;
  /** Phase 8a: the Push and Hold Power a zone carries (Tag Actions have no move slot to read them from), and the
   *  species index of the enemy behind a hostile zone (-1 = none) */
  pushP: Uint8Array; holdP: Uint8Array; src: Int16Array;
  /** Phase 8b: coat depth override (255 = by slot) and an extra agent (Slipstream) */
  depth: Uint8Array; extra: Uint8Array;

  constructor(cap: number) {
    this.cap = cap;
    this.fl = new FreeList(cap);
    const F = () => new Float32Array(cap);
    this.alive = new Uint8Array(cap);
    this.x = F(); this.z = F(); this.radius = F(); this.life = F(); this.maxLife = F();
    this.tick = F(); this.tickT = F(); this.dmg = F(); this.element = new Uint8Array(cap); this.attach = new Uint8Array(cap);
    this.pull = F(); this.kind = new Uint8Array(cap); this.ailment = new Uint8Array(cap); this.chance = F(); this.knock = F();
    this.delay = F(); this.cls = new Uint8Array(cap); this.move = new Int16Array(cap);
    this.pushP = new Uint8Array(cap); this.holdP = new Uint8Array(cap); this.src = new Int16Array(cap);
    this.depth = new Uint8Array(cap); this.extra = new Uint8Array(cap);
  }
  spawn(): number {
    const i = this.fl.take();
    if (i < 0) return -1;
    this.alive[i] = 1;
    this.count++;
    if (i >= this.hi) this.hi = i + 1;
    this.pushP[i] = 0; this.holdP[i] = 0; this.src[i] = -1; this.depth[i] = 255; this.extra[i] = 0;
    this.tickT[i] = 0; this.delay[i] = 0; this.pull[i] = 0; this.attach[i] = 0; this.chance[i] = 0; this.knock[i] = 0;
    return i;
  }
  kill(i: number) {
    if (!this.alive[i]) return;
    this.alive[i] = 0;
    this.count--;
    this.fl.give(i);
  }
  clear() {
    for (let i = 0; i < this.hi; i++) if (this.alive[i]) this.kill(i);
  }
}

