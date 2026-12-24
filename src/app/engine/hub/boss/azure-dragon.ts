import type { Point } from "../../models/point";
import type { BossArena } from "./boss-catalog";
import {
  BossEvents,
  BossFoe,
  BossRadarMarks,
  BossRide,
  BossTarget,
  phaseOfShare,
} from "./boss-foe";
import { CloudRider, FALL_TIME, RideInput } from "./cloud-rails";
import { DragonPilot } from "./dragon-pilot";
import {
  FIRST_BLOW,
  HAZARDS,
  Hazard,
  ORDERS,
  PATTERNS,
  REST,
  WINDOW,
  layPattern,
  windowBolts,
} from "./dragon-patterns";

/**
 * Le DRAGON AZUR, boss des piliers de grès (gagné : le planeur, abilities.ts) : un combat
 * SUR DES RAILS de nuages, haut dans le ciel. Le kart file tout seul sur l'un des trois
 * rails (cloud-rails.ts) ; le dragon vole devant et enchaîne ses coups (dragon-patterns.ts),
 * puis reprend son souffle : sa gorge brille devant UN rail. Une fusée tirée de ce rail-là
 * le blesse ; ailleurs, ses écailles l'arrêtent.
 *
 * - Fusées de fête : droit devant, sur le rail où l'on est ; des caisses en redonnent. Une
 *   fusée renvoie aussi une perle explosive qui roule vers le kart.
 * - Gong : sa caisse passe de temps en temps ; la touche gardée le charge, lâchée il
 *   résonne sur les trois rails : il renvoie toutes les perles, et compte double si la gorge
 *   est ouverte, d'où que l'on soit.
 * - Quatre phases : l'orage ; la queue ; les perles et les rails brisés ; puis les rails
 *   montent sur SON DOS, de la queue à la tête : deux écailles d'or à briser, puis sa perle.
 *
 * Une chute coûte un cœur et remet sur un rail sûr. Tout est pur : le dessin est à
 * azure-dragon-view.ts, les touches viennent du combat (hub-boss.ts, BossRide).
 *
 * Ses temps sont à son horloge (`clock` : la pause ne la fait pas avancer), en ms.
 */

/** Les rails : leur écart, la hauteur du ciel au-dessus de l'arène, leur vitesse (px/ms) */
export const RAIL_GAP = 12;
export const SKY_RISE = 900;
export const RAIL_SPEED = 0.13;
/** Le dragon devant le kart (px), sur son dos : sa tête, plus loin */
export const DRAGON_AHEAD = 120;

const MAX_HP = 28;
const NOTCHES = [0.75, 0.5, 0.25] as const;
/** Une fusée : son vol jusqu'à lui, la cadence, la réserve */
export const ROCKET_FLIGHT = 560;
const ROCKET_EVERY = 300;
export const ROCKETS_START = 3;
const ROCKETS_CRATE = 3;
export const ROCKETS_MAX = 6;
/** Le gong : le temps de le charger, le vol de son onde */
export const GONG_CHARGE = 650;
export const GONG_FLIGHT = 520;
const GONG_EVERY = 3;
/** Une ouverture se referme après tant de coups */
const WINDOW_HITS = 2;
/** Sa tête vient devant le rail tant avant de s'ouvrir */
export const WINDOW_LEAD = 900;
/** Entre deux phases ; avant le premier coup du combat */
export const PHASE_REST = 2600;
/** Les caisses : à ce moment d'un enchaînement, prises à tant près */
const CRATE_AT = 700;
const CRATE_REACH = 110;
/** La moitié du temps du vol d'une perle renvoyée */
export const RETURN_FLIGHT = 600;
/** Sa fin */
export const DRAGON_DEATH = 3200;
/** Combien de temps d'avance ses coups sont prévus (ce que l'on voit venir) */
const AHEAD = 2600;

/** Ses bulles d'aide (leurs clés : boss-hud.component.ts) */
export const DRAGON_BUBBLES = {
  pearl: "Une perle ! Change de rail, ou renvoie-la d'une fusée !",
  scale: "Une écaille d'or ! Tire du rail en face !",
  heart: "Sa perle ! Tire du rail en face !",
  throat: "Sa gorge brille : tire du rail en face !",
  bolt: "La foudre : quitte les rails qui brillent !",
  low: "Sa queue rase les rails : saute !",
  side: "Sa queue balaie de côté : change de rail !",
  over: "Saute par-dessus !",
  hole: "Le rail est brisé : change de rail !",
  crest: "Une haute crête : change de rail !",
} as const;

export interface Crate {
  kind: "rockets" | "gong";
  rail: number;
  at: number;
  taken: boolean;
}

/** Une fusée (`rail`), ou l'onde du gong (-1) */
export interface Shot {
  rail: number;
  at: number;
  /** L'ouverture qu'elle visait, déjà là quand elle est partie : elle comptera */
  open: Opening | null;
  gone: boolean;
}

/** Une perle renvoyée : d'où (0 : le kart, 1 : le dragon), depuis quand */
export interface ReturnedPearl {
  rail: number;
  share: number;
  at: number;
}

export interface Opening {
  rail: number;
  from: number;
  to: number;
  hits: number;
}

/** Ce qui s'est passé à ce tick (ses sons, ses éclats) */
export interface DragonEvents extends BossEvents {
  switched: boolean;
  hopped: boolean;
  fell: boolean;
  shot: boolean;
  gong: boolean;
  crate: Crate | null;
  returned: boolean;
  hurt: boolean;
  /** Une fusée arrêtée par ses écailles */
  blocked: boolean;
  /** Un coup s'annonce ; un coup tombe */
  announced: Hazard | null;
  landed: Hazard | null;
  opened: boolean;
  phaseUp: boolean;
  /** Une phase passée : un cœur rendu */
  heal: boolean;
}

const quiet = (): DragonEvents => ({
  heavy: false,
  rock: false,
  died: false,
  burn: false,
  jump: false,
  switched: false,
  hopped: false,
  fell: false,
  shot: false,
  gong: false,
  crate: null,
  returned: false,
  hurt: false,
  blocked: false,
  announced: null,
  landed: null,
  opened: false,
  phaseUp: false,
  heal: false,
});

const NO_INPUT: RideInput = {
  left: false,
  right: false,
  jump: false,
  fire: false,
};

export class AzureDragon implements BossFoe, BossRide {
  /** Le combat est sur ses rails : c'est lui qui porte le kart */
  readonly ride = this;
  readonly maxHp = MAX_HP;
  readonly phases = NOTCHES.length + 1;
  readonly notches = NOTCHES;
  readonly rider = new CloudRider();
  hp = MAX_HP;
  rockets = ROCKETS_START;
  gongs = 0;
  /** Son horloge (ms) */
  clock = 0;
  /** Ce qui vient : ses coups, ses caisses, ses ouvertures, dans l'ordre */
  hazards: Hazard[] = [];
  crates: Crate[] = [];
  openings: Opening[] = [];
  shots: Shot[] = [];
  returns: ReturnedPearl[] = [];
  /** Quand la phase d'avant a cédé, quand il a été blessé, quand il est mort */
  phaseAt = -Infinity;
  hurtAt = -Infinity;
  diedAt = -Infinity;
  /** Le gong se charge depuis (-Infinity : non) */
  chargeAt = -Infinity;
  /** Le prochain enchaînement commence là */
  private planned: number;
  private laid = 0;
  private lastPattern = -1;
  private lastRail = 1;
  private firedAt = -Infinity;
  private wasFire = false;
  private offset: number;
  private input: RideInput = NO_INPUT;

  constructor(
    readonly arena: BossArena,
    start: number,
    private readonly random: () => number = Math.random
  ) {
    this.offset = start;
    this.planned = 0;
  }

  get phase(): number {
    return phaseOfShare(this.hp / this.maxHp, this.notches);
  }

  /** Sur son dos (la dernière phase) */
  get aboard(): boolean {
    return this.phase === this.phases - 1;
  }

  /** L'heure de son horloge (avant le départ : négative) */
  time(now: number): number {
    return now - this.offset;
  }

  shift(waited: number) {
    this.offset += waited;
  }

  /** Les touches de ce tick (hub-boss.ts) */
  drive(input: RideInput) {
    this.input = input;
  }

  private pilot: DragonPilot | null = null;

  autopilot(now: number): RideInput {
    this.pilot ??= new DragonPilot();
    return this.pilot.drive(this, this.time(now));
  }

  pose(now: number): Point & { z: number; hop: number } {
    const t = this.time(now);
    const hop = this.rider.lift(t);
    return {
      ...this.place(this.rider.lane(t) - 1, 0, hop - this.drop(t)),
      hop,
    };
  }

  /** Tombé : de combien (px) */
  drop(t: number): number {
    const fall = (t - this.rider.fellAt) / FALL_TIME;
    return fall >= 0 && fall < 1 ? 130 * fall * fall : 0;
  }

  leaning(now: number): number {
    return this.rider.leaning(this.time(now));
  }

  safeUntil(now: number): number {
    return this.rider.safeUntil + now - this.time(now);
  }

  ammo(): { rockets: number; gong: boolean; charge: number } {
    return {
      rockets: this.rockets,
      gong: this.gongs > 0,
      charge:
        this.chargeAt > -Infinity
          ? Math.min(1, (this.clock - this.chargeAt) / GONG_CHARGE)
          : 0,
    };
  }

  /** Sa gorge (une écaille, sa perle) ouverte maintenant, null : fermée */
  opening(t = this.clock): Opening | null {
    return (
      this.openings.find(
        (one) => t >= one.from && t < one.to && one.hits < WINDOW_HITS
      ) ?? null
    );
  }

  /** L'ouverture en cours ou qui vient */
  nextOpening(t = this.clock): Opening | null {
    return (
      this.openings.find((one) => t < one.to && one.hits < WINDOW_HITS) ?? null
    );
  }

  tick(now: number): DragonEvents {
    const events = quiet();
    const t = this.time(now);
    this.clock = t;
    if (this.hp <= 0) {
      return events;
    }
    while (this.planned < t + AHEAD) {
      this.lay();
    }
    this.forget(t);
    const { rider } = this;
    const moved = rider.tick(t, this.input);
    events.switched = moved.switched;
    events.hopped = moved.hopped;
    this.pick(t, events);
    this.fire(t, events);
    this.flyShots(t, events);
    this.blows(t, events);
    const open = this.opening(t);
    if (open && !this.told.has(open)) {
      this.told.add(open);
      events.opened = true;
    }
    return events;
  }

  /** Les ouvertures déjà annoncées */
  private readonly told = new WeakSet<Opening>();

  /** Un enchaînement de plus : ses caisses, ses coups, puis son ouverture */
  private lay() {
    const { phase } = this;
    const start = this.planned;
    const patterns = PATTERNS[phase];
    let pick = Math.floor(this.random() * patterns.length);
    if (pick === this.lastPattern) {
      pick = (pick + 1) % patterns.length;
    }
    this.lastPattern = pick;
    const pattern = patterns[pick];
    const order = ORDERS[Math.floor(this.random() * ORDERS.length)];
    this.hazards.push(...layPattern(pattern, order, start));
    const rail = Math.floor(this.random() * 3);
    this.crates.push({
      kind: "rockets",
      rail,
      at: start + CRATE_AT,
      taken: false,
    });
    this.laid++;
    if (this.laid % GONG_EVERY === 0) {
      this.crates.push({
        kind: "gong",
        rail: (rail + 1 + Math.floor(this.random() * 2)) % 3,
        at: start + CRATE_AT,
        taken: false,
      });
    }
    // (sa gorge : pas deux fois de suite devant le même rail)
    let weak = Math.floor(this.random() * 3);
    if (weak === this.lastRail) {
      weak = (weak + 1) % 3;
    }
    this.lastRail = weak;
    const from = start + pattern.length;
    const to = from + WINDOW[phase];
    this.openings.push({ rail: weak, from, to, hits: 0 });
    this.hazards.push(...windowBolts(phase, weak, from, this.random));
    this.planned = to + REST;
  }

  /** Ce qui est passé derrière */
  private forget(t: number) {
    const past = t - 1500;
    while (this.hazards.length > 0 && this.hazards[0].to < past) {
      this.hazards.shift();
    }
    while (this.crates.length > 0 && this.crates[0].at < past) {
      this.crates.shift();
    }
    while (this.openings.length > 0 && this.openings[0].to < past) {
      this.openings.shift();
    }
    while (this.shots.length > 0 && this.shots[0].at < past) {
      this.shots.shift();
    }
    while (this.returns.length > 0 && this.returns[0].at < past) {
      this.returns.shift();
    }
  }

  private pick(t: number, events: DragonEvents) {
    if (this.rider.falling(t)) {
      return;
    }
    const over = this.rider.over(t);
    for (const crate of this.crates) {
      if (
        !crate.taken &&
        crate.rail === over &&
        Math.abs(crate.at - t) < CRATE_REACH
      ) {
        crate.taken = true;
        events.crate = crate;
        if (crate.kind === "gong") {
          this.gongs = 1;
        } else {
          this.rockets = Math.min(ROCKETS_MAX, this.rockets + ROCKETS_CRATE);
        }
      }
    }
  }

  /** La touche d'objet : une fusée ; le gong en main : gardée, elle le charge */
  private fire(t: number, events: DragonEvents) {
    const held = this.input.fire;
    const pressed = held && !this.wasFire;
    const released = !held && this.wasFire;
    this.wasFire = held;
    if (this.rider.falling(t)) {
      this.chargeAt = -Infinity;
      return;
    }
    if (this.gongs === 0) {
      this.chargeAt = -Infinity;
      if (held && (pressed || t - this.firedAt > ROCKET_EVERY)) {
        this.rocket(t, events);
      }
      return;
    }
    if (pressed) {
      this.chargeAt = t;
    }
    if (released && this.chargeAt > -Infinity) {
      if (t - this.chargeAt >= GONG_CHARGE) {
        this.gongs = 0;
        this.shots.push({
          rail: -1,
          at: t,
          open: this.opening(t),
          gone: false,
        });
        events.gong = true;
        this.returnPearls(t, null, events);
      } else {
        this.rocket(t, events);
      }
      this.chargeAt = -Infinity;
    }
  }

  private rocket(t: number, events: DragonEvents) {
    if (this.rockets <= 0 || t - this.firedAt < ROCKET_EVERY / 2) {
      return;
    }
    this.firedAt = t;
    this.rockets--;
    const rail = this.rider.over(t);
    const open = this.opening(t);
    this.shots.push({
      rail,
      at: t,
      open: open?.rail === rail ? open : null,
      gone: false,
    });
    events.shot = true;
  }

  /** Une perle : où elle est entre le kart (0) et lui (1) ; null : pas encore, ou passée */
  static pearlShare(pearl: Hazard, t: number): number | null {
    const share = (pearl.from - t) / HAZARDS.pearl.warn;
    return pearl.kind !== "pearl" || pearl.spent || share < 0 || share > 1
      ? null
      : share;
  }

  /** Les perles de ce rail (null : de tous) entre le kart et `reach` : renvoyées */
  private returnPearls(
    t: number,
    rail: number | null,
    events: DragonEvents,
    reach = 1
  ): boolean {
    let any = false;
    for (const pearl of this.hazards) {
      const share = AzureDragon.pearlShare(pearl, t);
      if (share === null || share > reach) {
        continue;
      }
      if (rail !== null && !pearl.rails.includes(rail)) {
        continue;
      }
      // (deux perles d'un même coup : chacune son rail)
      const sent = rail === null ? pearl.rails : [rail];
      for (const one of sent) {
        this.returns.push({ rail: one, share, at: t });
      }
      pearl.rails = pearl.rails.filter((one) => !sent.includes(one));
      pearl.spent = pearl.rails.length === 0;
      any = true;
    }
    if (any) {
      events.returned = true;
    }
    return any;
  }

  private flyShots(t: number, events: DragonEvents) {
    for (const shot of this.shots) {
      if (shot.gone) {
        continue;
      }
      if (shot.rail < 0) {
        if (t - shot.at >= GONG_FLIGHT) {
          shot.gone = true;
          const open = this.opening(t) ?? this.aimed(shot);
          if (open) {
            this.wound(2, t, events);
            open.hits = WINDOW_HITS;
          }
        }
        continue;
      }
      const share = (t - shot.at) / ROCKET_FLIGHT;
      if (this.returnPearls(t, shot.rail, events, share)) {
        shot.gone = true;
        continue;
      }
      if (share >= 1) {
        shot.gone = true;
        const now = this.opening(t);
        const open = now?.rail === shot.rail ? now : this.aimed(shot);
        if (open) {
          open.hits++;
          this.wound(1, t, events);
        } else {
          events.blocked = true;
        }
      }
    }
    for (const pearl of this.returns) {
      if (pearl.at > -Infinity && t - pearl.at >= RETURN_FLIGHT) {
        pearl.at = -Infinity;
        this.wound(1, t, events);
      }
    }
  }

  /** L'ouverture visée au départ, refermée pendant le vol : elle compte encore */
  private aimed({ open }: Shot): Opening | null {
    return open && open.hits < WINDOW_HITS && this.openings.includes(open)
      ? open
      : null;
  }

  /** Blessé : jamais plus d'une phase d'un coup ; entre deux phases, rien */
  private wound(damage: number, t: number, events: DragonEvents) {
    if (this.hp <= 0 || t - this.phaseAt < PHASE_REST) {
      return;
    }
    const { phase } = this;
    const floor = Math.round((NOTCHES[phase] ?? 0) * this.maxHp);
    this.hp = Math.max(floor, this.hp - damage);
    this.hurtAt = t;
    events.hurt = true;
    if (this.hp <= 0) {
      this.diedAt = t;
      events.died = true;
      this.clear(t);
    } else if (this.phase > phase) {
      events.phaseUp = true;
      events.heal = true;
      this.phaseAt = t;
      this.clear(t);
    }
  }

  /** Ses coups en cours s'effacent ; il reprend après PHASE_REST */
  private clear(t: number) {
    this.hazards = [];
    this.openings = [];
    this.returns = [];
    this.crates = this.crates.filter((crate) => crate.at < t + 300);
    this.planned = t + PHASE_REST;
  }

  letGo() {
    this.chargeAt = -Infinity;
    this.wasFire = true;
  }

  /** Le joueur battu : il plane devant lui, sans plus rien lancer */
  calm() {
    this.clear(this.clock);
    this.crates = [];
    this.shots = [];
    this.planned = Infinity;
    this.chargeAt = -Infinity;
  }

  /** Sa phase recommencée après un changement de ses points de vie (débogage) */
  restart() {
    this.phaseAt = this.clock;
    this.clear(this.clock);
    this.rockets = Math.max(this.rockets, ROCKETS_START);
    this.gongs = Math.max(this.gongs, 1);
  }

  private blows(t: number, events: DragonEvents) {
    const { rider } = this;
    const over = rider.over(t);
    for (const blow of this.hazards) {
      if (blow.told === 0 && t >= blow.warnAt) {
        blow.told = 1;
        events.announced = blow;
      }
      if (blow.told === 1 && t >= blow.from) {
        blow.told = 2;
        events.landed = blow;
      }
      const { hop, fall } = HAZARDS[blow.kind];
      const here = blow.rails.includes(over);
      // (« SAUTE ! » : un coup à sauter va passer sous lui)
      if (hop && here && t >= blow.from - 420 && t < blow.to) {
        events.jump = !rider.high(t);
      }
      if (
        blow.spent ||
        !here ||
        t < blow.from ||
        t >= blow.to ||
        rider.safe(t) ||
        (hop && rider.high(t))
      ) {
        continue;
      }
      blow.spent = true;
      if (fall) {
        rider.fall(t, this.refuge(t + FALL_TIME));
        events.fell = true;
        // (un cœur, sans tête-à-queue)
        events.burn = true;
      } else {
        rider.hit(t);
        events.rock = true;
      }
    }
  }

  /** Le rail le plus longtemps sûr à partir de `t` */
  private refuge(t: number): number {
    let best = 1;
    let calm = -1;
    for (const rail of [1, 0, 2]) {
      const next = this.hazards
        .filter((blow) => blow.rails.includes(rail) && blow.to > t)
        .reduce((first, blow) => Math.min(first, blow.from - t), 9000);
      if (next > calm) {
        calm = next;
        best = rail;
      }
    }
    return best;
  }

  // ---- Ce que le combat et l'écran en demandent (BossFoe) ----

  /** Les objets de l'île ne servent pas ici : ses fusées font tout */
  struckBy(): boolean {
    return false;
  }

  reached(): boolean {
    return false;
  }

  struck(): boolean {
    return false;
  }

  weak(now: number): boolean {
    return this.hp > 0 && this.opening(this.time(now)) !== null;
  }

  /** Un point du ciel : `lane` rails depuis le milieu, `ahead` px devant, `z` au-dessus */
  place(lane: number, ahead: number, z: number): BossTarget {
    const a = (this.arena.direction * Math.PI) / 180;
    const side = lane * RAIL_GAP;
    return {
      x: this.arena.x + Math.sin(a) * ahead - Math.cos(a) * side,
      y: this.arena.y + Math.cos(a) * ahead + Math.sin(a) * side,
      z: SKY_RISE + z,
      radius: 14,
    };
  }

  target(): BossTarget | null {
    const open = this.opening();
    return open ? this.place(open.rail - 1, DRAGON_AHEAD, 9) : null;
  }

  anchor(): (Point & { z: number }) | null {
    return this.hp > 0 ? this.place(0, DRAGON_AHEAD, 64) : null;
  }

  bubble(): string | null {
    const t = this.clock;
    if (t - this.phaseAt < PHASE_REST) {
      return null;
    }
    const pearl = this.hazards.find(
      (one) => AzureDragon.pearlShare(one, t) !== null
    );
    if (pearl) {
      return DRAGON_BUBBLES.pearl;
    }
    const open = this.opening(t);
    if (open) {
      if (this.aboard) {
        return this.hp > 1 ? DRAGON_BUBBLES.scale : DRAGON_BUBBLES.heart;
      }
      return DRAGON_BUBBLES.throat;
    }
    const next = this.hazards.find((one) => t >= one.warnAt && t < one.to);
    switch (next?.kind) {
      case "bolt": {
        return DRAGON_BUBBLES.bolt;
      }
      case "low": {
        return DRAGON_BUBBLES.low;
      }
      case "side": {
        return DRAGON_BUBBLES.side;
      }
      case "gap":
      case "spikes": {
        return DRAGON_BUBBLES.over;
      }
      case "hole": {
        return DRAGON_BUBBLES.hole;
      }
      case "crest": {
        return DRAGON_BUBBLES.crest;
      }
      default: {
        return null;
      }
    }
  }

  radarMarks(): BossRadarMarks {
    return { body: null, warning: null };
  }

  /** Aucun coup avant : le premier enchaînement laisse prendre ses marques */
  static readonly firstBlow = FIRST_BLOW;
}
