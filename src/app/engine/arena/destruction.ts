import type { Camera, Object3D } from "three";
import type { Actions } from "../ai/ai-driver";
import { normalizeAngle } from "../ai/ai-driver";
import { Point } from "../models/point";
import { MoveAction, Racer } from "../models/racer";
import { ISLAND_KART_SIZE, hitCenter, hitRadius } from "../race/kart-bumps";
import {
  ArenaHudKart,
  ArenaMarker,
  DestructionGain,
  DestructionHud,
  OVER_KART,
  hudKart,
} from "./arena-hud";
import {
  ArenaBoardRow,
  ArenaHost,
  ArenaMode,
  ArenaOutcome,
  ArenaSyncLink,
  MinimapMarker,
  randomPoint,
  startOf,
} from "./arena-mode";
import {
  isNumber,
  readKart,
  sentKart,
  sentTime,
  stateOf,
  tenth,
} from "./arena-sync";
import { EngineSmoke, SMOKE } from "./engine-smoke";
import { Puffs } from "./fx";
import { SafeDome } from "./safe-dome";
import { Sparks } from "./sparks";
import {
  Blow,
  Impact,
  ROUND_POINTS,
  SHOVE_FADE,
  SHOVE_MOST,
  SPIN_POINTS,
  WRECK_POINTS,
  WRECK_ZONES,
  Wear,
  YAW_FADE,
  YAW_FREE,
  YAW_MOST,
  engineState,
  gearSlips,
  heatUp,
  hitPoints,
  impactOf,
  newWear,
  spinTurn,
  wearOut,
  wornOut,
  wornPace,
  wornPull,
} from "./wreck-rules";

/** Les manches ; les points des trois donnent le vainqueur */
export const ROUNDS = 3;
/** Une manche : la zone se resserre à partir de là, pendant ce temps (ms) */
export const CLOSING_AT = 50_000;
const CLOSING_TIME = 25_000;
/** Son rayon à la fin (px de carte) */
const LAST_RADIUS = 58;
/** Hors de la zone, un moteur neuf tient ce temps (ms) ; la zone fermée, partout ce temps */
const OUTSIDE_TIME = 7000;
const CLOSED_TIME = 25_000;
/** La manche finie : son résultat, puis les karts en place et le décompte (ms) */
const ROUND_END = 4000;
const ROUND_READY = 3000;
/** Le joueur hors course : l'épave regardée un instant, puis les survivants (ms) */
const WRECK_WATCHED = 1800;
/** Le kart suivi casse : son épave regardée un instant, puis le suivant (ms) */
const NEXT_WATCHED = 900;

/** Deux mêmes karts : leur prochain choc compté après (ms) */
const HIT_AGAIN = 450;
/** Un choc : le dernier à l'avoir touché a l'épave, pendant ce temps (ms) */
const CREDIT_TIME = 15_000;
/** Ce que le joueur vient de gagner, montré à côté de ses points (ms) */
const GAIN_TIME = 1600;
/** La marche arrière d'ici, plus vive : foncer du coffre doit valoir le coup */
const REVERSE = 0.72;
/** Une épave est plus lourde à pousser */
const WRECK_SHOVE = 0.55;
const PHYSICS_STEP = 1000 / 60;
/** L'émotion du public : ce qu'il en reste à chaque pas */
const THRILL_FADE = 0.985;

/** Les adversaires : une charge au plus, puis de l'élan repris plus loin */
const CHARGE_TIME = 7000;
const RUN_UP_TIME = 2400;
const RUN_UP_LEAST = 95;
const REACHED = 16;
/** Chaque autre chasseur d'une même proie l'éloigne d'autant (px) */
const CROWDED = 90;
/** L'avant abîmé, l'adversaire fonce du coffre, d'aussi près (px) */
const REVERSE_FROM = 0.5;
const REVERSE_RANGE = 120;
const AIM_MOST = 45;

/**
 * En ligne, chez l'hôte : le kart d'un invité y est vu un peu en retard, et déjà
 * repoussé chez lui quand il touche. À moins de tant (px) de l'autre, il le touche
 */
const REMOTE_REACH = 5;
/** ... pas la peine de mesurer plus loin (px), ni d'un étage à l'autre */
const REMOTE_FAR = 40;
const REMOTE_LEVELS = 10;
/** Un tête-à-queue est redit aux invités pendant ce temps (ms) */
const SPIN_TOLD = 600;
/** Une épave apprise plus tard : posée là, sans son explosion (ms) */
const WRECK_NEWS = 2000;

const PHASES = ["ready", "fight", "end"] as const;
type Phase = (typeof PHASES)[number];

const GAINS: readonly unknown[] = [
  "hit",
  90,
  180,
  360,
  "wreck",
  "round",
] satisfies DestructionGain["kind"][];

/** Un kart tel que l'hôte le dit : ses dégâts en millièmes, ses temps en ms du jeu */
type SentCar = [
  id: string,
  front: number,
  back: number,
  left: number,
  right: number,
  heat: number,
  wreckedAt: number | null,
  points: number,
  rounds: number,
  spins: number,
  wrecks: number,
  best: number,
  hitBy: string | null,
  /** Son dernier tête-à-queue, tout juste donné : son numéro, ses degrés par pas */
  spin: [number, number] | null,
  /** Ce qu'il vient de gagner (un joueur) */
  gain: [number, DestructionGain["kind"], number] | null,
];
const SENT_CAR = 15;
/** Un nombre reçu qui ne peut pas être négatif */
const isCount = (value: unknown): value is number =>
  isNumber(value) && value >= 0;
const thousandth = (value: number) => Math.round(value * 1000);

/** Un kart du mode : ses dégâts de la manche, ses points de la partie */
interface Car {
  racer: Racer;
  /** Sa case dans les chocs déjà comptés */
  index: number;
  start: { x: number; y: number; h: number; rotation: number };
  wear: Wear;
  /** Épave depuis (-1 : roule), sa place dans la manche */
  wreckedAt: number;
  /** Son tête-à-queue : degrés par pas, tournés en tout, par qui */
  yaw: number;
  turned: number;
  spunBy: Car | null;
  /** Poussé par un choc : ce qu'il glisse encore (px par pas) */
  slideX: number;
  slideY: number;
  /** En ligne : le numéro du dernier, comment il a commencé, quand */
  spinId: number;
  spinYaw: number;
  spinAt: number;
  /** Le dernier à l'avoir touché */
  hitBy: Car | null;
  hitAt: number;
  smokeAt: number;
  points: number;
  rounds: number;
  spins: number;
  wrecks: number;
  best: number;
  /** Ce qu'il vient de gagner, montré à son joueur */
  gain: DestructionGain | null;
  gainAt: number;
  gains: number;
  /** L'adversaire : sa proie, ou l'endroit d'où reprendre de l'élan */
  prey: Car | null;
  runUp: Point | null;
  until: number;
  reversing: boolean;
}

/**
 * Le mode Destruction : trois manches de chocs, sans objets. Chaque choc
 * rapporte selon sa force et abîme les deux karts là où ils se touchent ; un adversaire
 * parti en tête-à-queue rapporte bien plus. L'avant crevé chauffe jusqu'à l'abandon :
 * le kart reste là, une épave que les autres poussent. Le dernier qui roule gagne la
 * manche et son bonus ; aux points, la partie. Cinquante secondes passées, la zone se
 * resserre. Les règles d'un choc : wreck-rules.ts.
 *
 * En ligne, l'hôte décide de tout (chocs, dégâts, épaves, points, manches) et le dit
 * (`snapshot`) ; un invité suit (`follow`). Chacun ne bouge que les karts qu'il conduit
 * (l'hôte : le sien et les adversaires) : l'hôte dit « tu pars en tête-à-queue », et
 * c'est chez l'invité que son kart tourne, tire de travers, cale, revient à sa place.
 */
export class DestructionMode implements ArenaMode {
  /** Ses chocs s'entendent (HubBattle : le bruit des courses) */
  readonly bumps = true;
  /** Dans l'ordre de la grille : le même chez tous */
  private readonly cars: Car[];
  private readonly size: number;
  private readonly byRacer = new Map<Racer, Car>();
  private readonly me: Car;
  private readonly dome: SafeDome;
  private readonly puffs: Puffs;
  private readonly sparks: Sparks;
  private readonly engines: EngineSmoke;
  /** Les chocs déjà comptés : une case par paire de karts */
  private readonly hitAt: Float64Array;
  private round = 1;
  private phase: Phase = "fight";
  /** Le début de la phase (-1 : la première manche, au premier pas) */
  private since = -1;
  private radius: number;
  private winner: Car | null = null;
  private finished = false;
  private watching: Racer | null = null;
  private lastWreck: Racer | null = null;
  private pressed = true;
  /** L'émotion du public (0..1), retombée peu à peu */
  thrill = 0;
  /** Le volant au dernier pas (-1 à gauche, 1 à droite) : un appui, un kart */
  private leaned = 0;
  /** L'hôte : quelque chose que les invités doivent savoir tout de suite */
  private told = false;

  constructor(private readonly host: ArenaHost) {
    this.radius = host.arena.radius;
    this.cars = (host.order ?? host.racers).map((racer, index) => {
      const car: Car = {
        racer,
        index,
        start: {
          x: racer.x,
          y: racer.y,
          h: racer.h,
          rotation: racer.rotation,
        },
        wear: newWear(),
        wreckedAt: -1,
        yaw: 0,
        turned: 0,
        spunBy: null,
        slideX: 0,
        slideY: 0,
        spinId: 0,
        spinYaw: 0,
        spinAt: -Infinity,
        hitBy: null,
        hitAt: -Infinity,
        smokeAt: 0,
        points: 0,
        rounds: 0,
        spins: 0,
        wrecks: 0,
        best: 0,
        gain: null,
        gainAt: -Infinity,
        gains: 0,
        prey: null,
        runUp: null,
        until: 0,
        reversing: false,
      };
      racer.reverse = REVERSE;
      this.byRacer.set(racer, car);
      return car;
    });
    this.me = this.byRacer.get(host.player) ?? this.cars[0];
    this.size = this.cars.length;
    this.hitAt = new Float64Array(this.size ** 2).fill(-Infinity);
    this.dome = new SafeDome(host.scene, (x, y) => host.heightAt(x, y));
    this.puffs = new Puffs(host.scene);
    this.sparks = new Sparks(host.scene);
    this.engines = new EngineSmoke(host.scene);
  }

  /** Conduit ailleurs (en ligne) : ici, on ne le bouge pas */
  private remote(car: Car): boolean {
    return this.host.remote?.(car.racer) ?? false;
  }

  // ---- Les manches ----

  /** Le temps de la phase (ms) */
  private clock(now: number): number {
    return this.since < 0 ? 0 : now - this.since;
  }

  private setPhase(phase: Phase, now: number) {
    this.phase = phase;
    this.since = now;
  }

  tick(now: number) {
    if (this.since < 0) {
      this.since = now;
    }
    this.thrill *= THRILL_FADE;
    if (this.host.racers.length < this.cars.length) {
      this.leave();
    }
    const follower = !!this.host.follower;
    const clock = this.clock(now);
    if (this.phase === "ready" && clock >= ROUND_READY) {
      // (un invité part à l'heure de l'hôte, sans attendre qu'il le dise)
      this.setPhase("fight", follower ? this.since + ROUND_READY : now);
    } else if (this.phase === "end" && clock >= ROUND_END && !follower) {
      if (this.round >= ROUNDS) {
        this.finished = true;
      } else {
        this.nextRound(now);
      }
    }
    for (const car of this.cars) {
      this.turn(car, now);
      this.slide(car);
    }
    if (this.phase === "ready") {
      this.stay();
    } else if (this.phase === "fight") {
      this.closeIn(now);
      if (!follower) {
        this.remoteContacts(now);
        this.fight(now);
      }
    }
    for (const car of this.cars) {
      car.racer.paint = wornPace(car.wear);
      this.smoke(car, now);
    }
  }

  /** Les karts en place : personne n'en pousse un autre avant le départ */
  private stay() {
    for (const car of this.cars) {
      if (!this.remote(car)) {
        car.racer.x = car.start.x;
        car.racer.y = car.start.y;
        car.racer.knockX = car.racer.knockY = 0;
      }
    }
  }

  /** Le rayon de la zone, au temps de la manche (le même chez tous) */
  private closeIn(now: number) {
    const { arena } = this.host;
    const t = (this.clock(now) - CLOSING_AT) / CLOSING_TIME;
    this.radius =
      arena.radius - (arena.radius - LAST_RADIUS) * Math.min(1, Math.max(0, t));
  }

  /** Des karts partis pour de bon (la partie en ligne finie) : le jeu sans eux */
  private leave() {
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const gone = this.cars[i];
      if (this.host.racers.includes(gone.racer)) {
        continue;
      }
      this.cars.splice(i, 1);
      this.byRacer.delete(gone.racer);
      for (const car of this.cars) {
        car.prey = car.prey === gone ? null : car.prey;
        car.hitBy = car.hitBy === gone ? null : car.hitBy;
        car.spunBy = car.spunBy === gone ? null : car.spunBy;
      }
      if (this.watching === gone.racer) {
        this.watching = null;
      }
    }
  }

  /** La manche : les moteurs qui chauffent, les épaves, le dernier qui roule */
  private fight(now: number) {
    const clock = this.clock(now);
    const closing = clock > CLOSING_AT;
    const closed = clock > CLOSING_AT + CLOSING_TIME;
    let left = 0;
    let last: Car | null = null;
    for (const car of this.cars) {
      if (car.wreckedAt >= 0) {
        continue;
      }
      heatUp(car.wear, PHYSICS_STEP);
      if (closing && this.outside(car.racer)) {
        car.wear.heat += PHYSICS_STEP / OUTSIDE_TIME;
      }
      if (closed) {
        car.wear.heat += PHYSICS_STEP / CLOSED_TIME;
      }
      if (car.wear.heat >= 1) {
        this.wreck(car, now);
        // (tous en même temps : le dernier de la liste reste vainqueur)
        last ??= car;
        continue;
      }
      last = left++ === 0 ? car : last;
    }
    if (left <= 1) {
      this.endRound(last, now);
    }
  }

  /** Entre deux manches (la dépanneuse du stade : hub/stadium/) */
  get between(): boolean {
    return this.phase === "end";
  }

  /** La première épave de la manche */
  wreckSpot(): Racer | null {
    for (const { racer, wreckedAt } of this.cars) {
      if (wreckedAt >= 0) {
        return racer;
      }
    }
    return null;
  }

  private outside(racer: Racer): boolean {
    const { arena } = this.host;
    return Math.hypot(racer.x - arena.x, racer.y - arena.y) > this.radius;
  }

  private wreck(car: Car, now: number) {
    car.wear.heat = 1;
    car.wreckedAt = now;
    car.prey = car.runUp = null;
    this.showWreck(car, now);
    this.lastWreck = car.racer;
    this.told = true;
    const by = car.hitBy;
    if (by && now - car.hitAt < CREDIT_TIME) {
      by.wrecks++;
      this.score(by, "wreck", WRECK_POINTS, now);
    }
  }

  private showWreck(car: Car, now: number) {
    this.thrill = 1;
    const { x, y } = car.racer;
    // (celle du kart suivi, plus petite : on voit encore la piste)
    const seen = car.racer === (this.watching ?? this.me.racer);
    const z = this.host.heightAt(x, y);
    this.puffs.blast(now, x, y, z, "fire", seen ? 0.6 : 1.5);
    this.host.wrecked?.(car.racer, now);
  }

  private endRound(winner: Car | null, now: number) {
    // (les tête-à-queue en cours comptent encore)
    for (const car of this.cars) {
      this.endSpin(car, now);
    }
    this.winner = winner;
    if (winner) {
      winner.rounds++;
      this.score(winner, "round", ROUND_POINTS, now);
      this.host.sound(winner === this.me ? "good" : "bad");
    }
    this.setPhase("end", now);
    this.told = true;
  }

  private nextRound(now: number) {
    this.renew(this.round + 1, true, now);
    this.setPhase("ready", now);
    this.told = true;
  }

  /**
   * Une autre manche : tous neufs, ceux conduits ici à leur place de départ (`placed` ;
   * les autres s'y remettent chez eux)
   */
  private renew(round: number, placed: boolean, now: number) {
    this.round = round;
    this.winner = null;
    this.watching = null;
    this.lastWreck = null;
    this.radius = this.host.arena.radius;
    this.hitAt.fill(-Infinity);
    for (const car of this.cars) {
      Object.assign(car.wear, newWear());
      car.wreckedAt = -1;
      car.yaw = car.turned = 0;
      car.slideX = car.slideY = 0;
      car.spunBy = car.hitBy = car.prey = car.runUp = null;
      car.hitAt = -Infinity;
      car.until = 0;
      car.reversing = false;
      if (placed && !this.remote(car)) {
        this.host.replace?.(car.racer, car.start, now);
      }
    }
  }

  /** Le joueur hors course ne veut pas attendre : le moins abîmé gagne la manche */
  skip(now: number) {
    if (!this.skippable(now)) {
      return;
    }
    let best: Car | null = null;
    for (const car of this.cars) {
      if (car.wreckedAt < 0 && (!best || this.worn(car) < this.worn(best))) {
        best = car;
      }
    }
    this.endRound(best, now);
  }

  private worn(car: Car): number {
    return wornOut(car.wear) + car.wear.heat;
  }

  /** Seulement s'il ne reste que des karts de l'ordinateur ; en ligne, chez l'hôte */
  private skippable(now: number): boolean {
    if (
      this.host.follower ||
      this.phase !== "fight" ||
      this.me.wreckedAt < 0 ||
      now - this.me.wreckedAt <= WRECK_WATCHED
    ) {
      return false;
    }
    for (const car of this.cars) {
      if (car.wreckedAt < 0 && !car.racer.ai) {
        return false;
      }
    }
    return true;
  }

  // ---- Les chocs ----

  contact(a: Racer, b: Racer, now: number) {
    const one = this.byRacer.get(a);
    const two = this.byRacer.get(b);
    if (this.host.follower || this.phase !== "fight" || !one || !two) {
      return;
    }
    const impact = this.impact(one, two, now);
    if (!impact) {
      return;
    }
    // (une épave ne rapporte plus rien, mais elle abîme encore)
    const live = one.wreckedAt < 0 && two.wreckedAt < 0;
    this.strike(one, two, impact.a, impact.force, live, now);
    this.strike(two, one, impact.b, impact.force, live, now);
  }

  /**
   * Chez un invité, un choc vu d'ici : ses éclats, et son propre kart poussé. Les
   * dégâts et les points, c'est l'hôte qui les dit
   */
  felt(a: Racer, b: Racer, now: number) {
    const one = this.byRacer.get(a);
    const two = this.byRacer.get(b);
    if (this.phase === "fight" && one && two) {
      this.impact(one, two, now);
    }
  }

  /** Un nouveau choc de ces deux karts : ce qui se voit, qui glisse ; null : aucun */
  private impact(one: Car, two: Car, now: number): Impact | null {
    const pair =
      Math.min(one.index, two.index) * this.size +
      Math.max(one.index, two.index);
    if (now - this.hitAt[pair] < HIT_AGAIN) {
      return null;
    }
    const impact = impactOf(one.racer, two.racer);
    if (!impact) {
      return null;
    }
    this.hitAt[pair] = now;
    const { force, a, b } = impact;
    this.thrill = Math.max(this.thrill, Math.min(1, force - 0.35));
    this.shove(one, a);
    this.shove(two, b);
    const x = (one.racer.x + two.racer.x) / 2;
    const y = (one.racer.y + two.racer.y) / 2;
    const ux = a.shoveX + b.shoveX;
    const uy = a.shoveY + b.shoveY;
    const long = Math.hypot(ux, uy) || 1;
    const floor = this.host.heightAt(x, y);
    this.sparks.burst(now, x, -y, floor, force, ux / long, -uy / long);
    return impact;
  }

  private shove(car: Car, { shoveX, shoveY }: Blow) {
    const heavy = car.wreckedAt < 0 ? 1 : WRECK_SHOVE;
    car.slideX += shoveX * heavy;
    car.slideY += shoveY * heavy;
    // (plusieurs à la fois : pas plus loin qu'un seul gros choc)
    const pace = Math.hypot(car.slideX, car.slideY);
    if (pace > SHOVE_MOST) {
      car.slideX *= SHOVE_MOST / pace;
      car.slideY *= SHOVE_MOST / pace;
    }
  }

  /** Un pas de sa glissade (chacun chez soi : l'hôte ne pousse pas le kart d'un invité) */
  private slide(car: Car) {
    if (car.slideX === 0 && car.slideY === 0) {
      return;
    }
    this.host.push?.(car.racer, car.slideX, car.slideY);
    car.slideX *= SHOVE_FADE;
    car.slideY *= SHOVE_FADE;
    if (Math.abs(car.slideX) + Math.abs(car.slideY) < 0.04) {
      car.slideX = car.slideY = 0;
    }
  }

  /** L'hôte : les chocs des invités, un peu avant de se toucher ici (REMOTE_REACH) */
  private remoteContacts(now: number) {
    if (!this.host.remote) {
      return;
    }
    const { cars } = this;
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        const a = cars[i].racer;
        const b = cars[j].racer;
        if (
          Math.abs(a.x - b.x) < REMOTE_FAR &&
          Math.abs(a.y - b.y) < REMOTE_FAR &&
          Math.abs(a.h - b.h) < REMOTE_LEVELS &&
          (this.remote(cars[i]) || this.remote(cars[j])) &&
          nearlyTouch(a, b)
        ) {
          this.contact(a, b, now);
        }
      }
    }
  }

  private strike(
    car: Car,
    other: Car,
    blow: Blow,
    force: number,
    live: boolean,
    now: number
  ) {
    if (car.wreckedAt < 0) {
      wearOut(car.wear, blow.zone, blow.wear);
      // (il reprend de l'élan avant de foncer à nouveau)
      if (car.racer.ai && blow.share > 0.3) {
        this.backOff(car, now);
      }
    }
    if (live) {
      const points = hitPoints(force, blow.share);
      if (points > 0) {
        other.hitBy = car;
        other.hitAt = now;
        this.score(car, "hit", points, now);
      }
    }
    if (Math.abs(blow.yaw) > YAW_FREE) {
      this.spinOut(car, blow.yaw);
      if (live && 1 - blow.share > 0.15) {
        car.spunBy = other;
      }
      car.spinId++;
      car.spinYaw = blow.yaw;
      car.spinAt = now;
      this.told = true;
    }
  }

  private spinOut(car: Car, yaw: number) {
    if (car.yaw === 0) {
      car.turned = 0;
      car.spunBy = null;
    }
    car.yaw = yaw;
    car.racer.accelerationLevel *= 0.6;
  }

  /**
   * Un pas de son tête-à-queue, et sa direction faussée. Conduit ailleurs, il tourne
   * là-bas : l'hôte ne compte ici que les degrés, pour les points
   */
  private turn(car: Car, now: number) {
    const { racer } = car;
    const remote = this.remote(car);
    if (car.yaw !== 0) {
      if (!remote) {
        racer.rotation = (racer.rotation + car.yaw + 360) % 360;
      }
      car.turned += car.yaw;
      car.yaw *= YAW_FADE;
      if (Math.abs(car.yaw) < 0.4) {
        this.endSpin(car, now);
      }
      return;
    }
    const pull = remote || this.holds(racer) ? 0 : wornPull(car.wear);
    if (pull !== 0 && racer.accelerationLevel > 0) {
      const pace = Math.min(1, racer.accelerationLevel / 200);
      racer.rotation = (racer.rotation + pull * pace + 360) % 360;
    }
  }

  private endSpin(car: Car, now: number) {
    const turned = spinTurn(car.turned);
    const by = car.spunBy;
    car.yaw = car.turned = 0;
    car.spunBy = null;
    if (turned && by && this.phase === "fight") {
      by.spins++;
      this.thrill = Math.max(this.thrill, 0.75);
      by.best = Math.max(by.best, turned);
      this.score(by, turned, SPIN_POINTS[turned], now);
    }
  }

  private score(
    car: Car,
    kind: DestructionGain["kind"],
    points: number,
    now: number
  ) {
    car.points += points;
    // (un petit choc ne cache pas le tête-à-queue qui vient d'être gagné)
    if (
      kind === "hit" &&
      car.gain &&
      car.gain.kind !== "hit" &&
      now - car.gainAt < GAIN_TIME
    ) {
      return;
    }
    car.gain = { id: ++car.gains, kind, points };
    car.gainAt = now;
    if (kind !== "hit" && car === this.me) {
      this.host.sound("good");
    }
  }

  // ---- La conduite ----

  /** Épave, ou la manche pas commencée : il ne conduit plus (ni n'est repêché) */
  holds(racer: Racer): boolean {
    return (
      this.phase === "ready" || (this.byRacer.get(racer)?.wreckedAt ?? -1) >= 0
    );
  }

  steer(racer: Racer, actions: Actions, now: number): Actions {
    const car = this.byRacer.get(racer);
    if (!car) {
      return actions;
    }
    if (racer === this.host.player && !racer.ai) {
      // (la touche des objets, inutile ici : « terminer la manche »)
      const press = !!actions[MoveAction.object];
      if (press && !this.pressed) {
        this.skip(now);
      }
      this.pressed = press;
      // (hors course, le volant change de kart suivi)
      const lean = actions[MoveAction.turn_left]
        ? -1
        : actions[MoveAction.turn_right]
          ? 1
          : 0;
      if (lean !== 0 && lean !== this.leaned) {
        this.watchOther(lean, now);
      }
      this.leaned = lean;
    }
    if (this.holds(racer)) {
      return IDLE;
    }
    let asked = actions;
    if (racer.ai) {
      asked = this.reverseAt(car) ?? actions;
    }
    // (en tête-à-queue : le volant ne répond plus)
    if (Math.abs(car.yaw) > YAW_FREE) {
      return IDLE;
    }
    if (gearSlips(car.wear, now + car.index * 700)) {
      return {
        ...asked,
        [MoveAction.go_forward]: false,
        [MoveAction.go_backward]: false,
        [MoveAction.no_move]: true,
      };
    }
    return asked;
  }

  /** L'avant abîmé, la proie tout près : l'adversaire fonce du coffre */
  private reverseAt(car: Car): Actions | null {
    const { racer } = car;
    const prey = car.prey;
    if (
      !prey ||
      car.runUp ||
      car.wear.front < REVERSE_FROM ||
      racer.ai!.recoverTicks > 0
    ) {
      car.reversing = false;
      return null;
    }
    const aim = this.lead(car, prey);
    const dist = Math.hypot(aim.x - racer.x, aim.y - racer.y);
    const away = (Math.atan2(racer.x - aim.x, racer.y - aim.y) * 180) / Math.PI;
    const diff = normalizeAngle(away - racer.rotation);
    // (il lui tourne déjà le dos, ou presque : sinon il fait face comme les autres)
    car.reversing =
      dist < REVERSE_RANGE * (car.reversing ? 1.4 : 1) &&
      Math.abs(diff) < (car.reversing ? 100 : 60);
    if (!car.reversing) {
      return null;
    }
    return {
      [MoveAction.go_backward]: true,
      [diff > 6
        ? MoveAction.turn_left
        : diff < -6
          ? MoveAction.turn_right
          : MoveAction.no_turn]: true,
    };
  }

  /** Où sera la proie à son arrivée, un peu en arrière : le coin qui la fait tourner */
  private lead(car: Car, prey: Car): Point {
    const { racer } = car;
    const to = prey.racer;
    const dist = Math.hypot(to.x - racer.x, to.y - racer.y);
    const steps = Math.min(AIM_MOST, dist / Math.max(0.6, racer.speed));
    const reach = to.speed * steps - to.hitHalfLength * 0.7;
    return {
      x: to.x + Math.sin(to.angle) * reach,
      y: to.y + Math.cos(to.angle) * reach,
    };
  }

  aiTarget(racer: Racer, now: number): Point {
    const car = this.byRacer.get(racer)!;
    const { arena } = this.host;
    if (
      this.radius < arena.radius &&
      Math.hypot(racer.x - arena.x, racer.y - arena.y) > this.radius * 0.9
    ) {
      return { x: arena.x, y: arena.y };
    }
    if (car.runUp) {
      const near =
        Math.hypot(car.runUp.x - racer.x, car.runUp.y - racer.y) < REACHED;
      if (!near && now < car.until) {
        return car.runUp;
      }
      car.runUp = null;
      car.prey = null;
    }
    if (!car.prey || car.prey.wreckedAt >= 0) {
      car.prey = this.choose(car);
      car.until = now + CHARGE_TIME;
    } else if (now > car.until) {
      this.backOff(car, now);
      return car.runUp ?? { x: arena.x, y: arena.y };
    }
    return car.prey ? this.lead(car, car.prey) : { x: arena.x, y: arena.y };
  }

  /** La proie : la plus proche, la plus abîmée, pas déjà prise par les autres */
  private choose(car: Car): Car | null {
    let best: Car | null = null;
    let bestScore = Infinity;
    for (const other of this.cars) {
      if (other === car || other.wreckedAt >= 0) {
        continue;
      }
      let score =
        Math.hypot(other.racer.x - car.racer.x, other.racer.y - car.racer.y) -
        70 * wornOut(other.wear) +
        Math.random() * 60;
      for (const hunter of this.cars) {
        if (
          hunter !== car &&
          hunter.racer.ai &&
          hunter.wreckedAt < 0 &&
          hunter.prey === other
        ) {
          score += CROWDED;
        }
      }
      if (score < bestScore) {
        best = other;
        bestScore = score;
      }
    }
    return best;
  }

  /** De l'élan : assez loin d'ici, dans la zone, là où un kart peut rouler */
  private backOff(car: Car, now: number) {
    const { racer } = car;
    const floor = { ...this.host.arena, radius: this.radius };
    const least = Math.min(RUN_UP_LEAST, this.radius * 0.8);
    let point = randomPoint(floor, 0.8);
    for (let i = 0; i < 8; i++) {
      if (
        Math.hypot(point.x - racer.x, point.y - racer.y) > least &&
        this.host.open(point.x, point.y)
      ) {
        break;
      }
      point = randomPoint(floor, 0.8);
    }
    car.runUp = point;
    car.until = now + RUN_UP_TIME;
    car.reversing = false;
  }

  /** Le kart suivi par la caméra (null : le sien) */
  watched(now: number): Racer | null {
    if (
      this.me.wreckedAt < 0 ||
      now - this.me.wreckedAt < WRECK_WATCHED ||
      this.phase === "ready"
    ) {
      return (this.watching = null);
    }
    const seen = this.watching && this.byRacer.get(this.watching);
    if (seen && (seen.wreckedAt < 0 || now - seen.wreckedAt < NEXT_WATCHED)) {
      return this.watching;
    }
    // (d'abord celui qui l'a mis hors course, sinon le mieux placé ; lui aussi en
    // épave : le suivant)
    let next: Car | null = null;
    const by = this.me.hitBy;
    if (seen) {
      next = this.nextDriving(seen, 1);
    } else if (by && by.wreckedAt < 0) {
      next = by;
    } else {
      for (const car of this.cars) {
        if (car.wreckedAt < 0 && (!next || car.points > next.points)) {
          next = car;
        }
      }
    }
    return (this.watching = next?.racer ?? this.watching);
  }

  /** Le joueur hors course choisit le kart suivi : le précédent (-1), le suivant (1) */
  watchOther(step: -1 | 1, now: number) {
    const seen = this.watched(now);
    const from = seen && this.byRacer.get(seen);
    const next = from && this.nextDriving(from, step);
    if (next) {
      this.watching = next.racer;
    }
  }

  /** Le premier qui roule encore après lui, dans l'ordre de la grille (null : aucun) */
  private nextDriving(from: Car, step: -1 | 1): Car | null {
    const { cars } = this;
    const at = cars.indexOf(from);
    for (let i = 1; i < cars.length; i++) {
      const car = cars[(at + i * step + cars.length * i) % cars.length];
      if (car.wreckedAt < 0) {
        return car;
      }
    }
    return null;
  }

  // ---- En ligne ----

  /** L'hôte : un tête-à-queue, une épave, une manche : dit sans attendre */
  news(): boolean {
    const { told } = this;
    this.told = false;
    return told;
  }

  snapshot(link: ArenaSyncLink, now: number): unknown {
    const start = startOf(this.host, now);
    const cars: SentCar[] = [];
    for (const car of this.cars) {
      const id = link.id(car.racer);
      if (!id) {
        continue;
      }
      const { wear, gain } = car;
      cars.push([
        id,
        thousandth(wear.front),
        thousandth(wear.back),
        thousandth(wear.left),
        thousandth(wear.right),
        thousandth(wear.heat),
        car.wreckedAt < 0 ? null : sentTime(car.wreckedAt, start),
        car.points,
        car.rounds,
        car.spins,
        car.wrecks,
        car.best,
        sentKart(link, car.hitBy?.racer),
        now - car.spinAt < SPIN_TOLD ? [car.spinId, tenth(car.spinYaw)] : null,
        gain && !car.racer.ai && now - car.gainAt < GAIN_TIME
          ? [gain.id, gain.kind, gain.points]
          : null,
      ]);
    }
    return {
      r: this.round,
      p: this.phase,
      s: this.since < 0 ? 0 : sentTime(this.since, start),
      w: sentKart(link, this.winner?.racer),
      l: sentKart(link, this.lastWreck),
      k: cars,
    };
  }

  follow(value: unknown, link: ArenaSyncLink, now: number) {
    const state = stateOf(value);
    const round = state?.["r"];
    const phase = PHASES.find((one) => one === state?.["p"]);
    const since = state?.["s"];
    const cars = state?.["k"];
    if (
      !state ||
      !phase ||
      !isNumber(round) ||
      !Number.isInteger(round) ||
      round < this.round ||
      round > ROUNDS ||
      !isCount(since) ||
      !Array.isArray(cars)
    ) {
      return;
    }
    const start = startOf(this.host, now);
    if (round > this.round) {
      // (revenu en pleine manche : là où l'ordinateur a laissé son kart)
      this.renew(round, phase === "ready", now);
    }
    const ended = phase === "end" && this.phase !== "end";
    // (une horloge un peu en avance sur l'autre : jamais dans le futur)
    this.setPhase(phase, Math.min(now, start + since));
    if (phase === "ready" && this.clock(now) >= ROUND_READY) {
      this.setPhase("fight", this.since + ROUND_READY);
    }
    for (const entry of cars as unknown[]) {
      this.followCar(entry, link, start, now);
    }
    const winner = readKart(link, state["w"]);
    this.winner =
      (phase === "end" && winner && this.byRacer.get(winner)) || null;
    this.lastWreck = readKart(link, state["l"]);
    if (ended && this.winner) {
      this.host.sound(this.winner === this.me ? "good" : "bad");
    }
  }

  /** Un kart tel que l'hôte le dit (cassé : laissé tel qu'il est) */
  private followCar(
    entry: unknown,
    link: ArenaSyncLink,
    start: number,
    now: number
  ) {
    if (!Array.isArray(entry) || entry.length !== SENT_CAR) {
      return;
    }
    const sent = entry as unknown[];
    const racer = readKart(link, sent[0]);
    const car = racer && this.byRacer.get(racer);
    const out = sent[6];
    if (
      !car ||
      !sent.slice(1, 6).every(isCount) ||
      !(out === null || isNumber(out)) ||
      !sent.slice(7, 12).every(isCount)
    ) {
      return;
    }
    const [, front, back, left, right, heat, , points, rounds, spins, wrecks] =
      sent as SentCar;
    const { wear } = car;
    wear.front = Math.min(1, front / 1000);
    wear.back = Math.min(1, back / 1000);
    wear.left = Math.min(1, left / 1000);
    wear.right = Math.min(1, right / 1000);
    wear.heat = Math.min(1, heat / 1000);
    car.points = points;
    car.rounds = rounds;
    car.spins = spins;
    car.wrecks = wrecks;
    car.best = sent[11] as number;
    const by = readKart(link, sent[12]);
    car.hitBy = (by && this.byRacer.get(by)) ?? null;
    const drove = car.wreckedAt < 0;
    car.wreckedAt = isNumber(out)
      ? Math.max(0, Math.min(now, start + out))
      : -1;
    if (drove && car.wreckedAt >= 0 && now - car.wreckedAt < WRECK_NEWS) {
      this.showWreck(car, now);
    }
    this.followSpin(car, sent[13]);
    this.followGain(car, sent[14], now);
  }

  /** Son propre kart mis en tête-à-queue par l'hôte : il tourne ici, tout de suite */
  private followSpin(car: Car, value: unknown) {
    if (!Array.isArray(value) || !value.every(isNumber) || value.length !== 2) {
      return;
    }
    const [id, yaw] = value as [number, number];
    if (id !== car.spinId && !this.remote(car)) {
      this.spinOut(car, Math.max(-YAW_MOST, Math.min(YAW_MOST, yaw)));
    }
    car.spinId = id;
  }

  private followGain(car: Car, value: unknown, now: number) {
    if (car !== this.me || !Array.isArray(value) || value.length !== 3) {
      return;
    }
    const [id, kind, points] = value as unknown[];
    if (
      !isNumber(id) ||
      id === car.gains ||
      !GAINS.includes(kind) ||
      !isCount(points)
    ) {
      return;
    }
    car.gains = id;
    car.gain = { id, kind: kind as DestructionGain["kind"], points };
    car.gainAt = now;
    // (la manche gagnée a déjà le sien)
    if (kind !== "hit" && kind !== "round") {
      this.host.sound("good");
    }
  }

  // ---- Ce qui se voit ----

  private smoke(car: Car, now: number) {
    const { wear, racer } = car;
    const wrecked = car.wreckedAt >= 0;
    const state = wrecked ? 3 : engineState(wear);
    if (state === 0 || now < car.smokeAt || !racer.design?.obj?.visible) {
      return;
    }
    car.smokeAt = now + SMOKE[state].every * (wrecked ? 1.6 : 1);
    const { x, y, z } = racer.design.obj.position;
    const [sin, cos] = [Math.sin(racer.angle), Math.cos(racer.angle)];
    // (du kart suivi, plus petite et sans traîner : jamais dans la caméra)
    const seen = racer === (this.watching ?? this.me.racer);
    const ahead = seen ? -2 : 3;
    const pace = ((seen ? 1.15 : 0.8) * racer.speed) / PHYSICS_STEP;
    this.engines.puff(
      now,
      state,
      x + sin * ahead,
      y - cos * ahead,
      z + (seen ? 2.5 : 4),
      sin * pace,
      -cos * pace,
      seen ? 0.28 : 1
    );
    if (wrecked && Math.random() < 0.3) {
      this.puffs.puff(
        now,
        "fire",
        [x + sin * 3, y - cos * 3, z + 4],
        [0, 0, 0.011],
        1,
        -0.0008,
        450
      );
    }
  }

  render(now: number, camera?: Camera) {
    const { arena } = this.host;
    const closing = this.radius < arena.radius - 0.5;
    this.dome.mesh.visible = closing;
    if (closing) {
      this.dome.render(
        now,
        arena.x,
        arena.y,
        this.host.heightAt(arena.x, arena.y),
        this.radius,
        now / 1000
      );
    }
    this.puffs.render(now);
    this.sparks.render(now);
    this.engines.render(now, camera?.position ?? HERE);
  }

  minimapColor(racer: Racer): string | null {
    const car = this.byRacer.get(racer);
    return car && car.wreckedAt >= 0 ? "#5a5560" : null;
  }

  minimapMarkers(): MinimapMarker[] {
    const { arena } = this.host;
    return this.radius < arena.radius - 0.5
      ? [
          {
            x: arena.x,
            y: arena.y,
            kind: "circle",
            color: "#ff5a3a",
            radius: this.radius,
          },
        ]
      : [];
  }

  status(): string | null {
    return `Manche ${this.round} / ${ROUNDS}`;
  }

  /** Les karts aux points, le premier d'abord (à égalité : les manches gagnées) */
  private ranking(): Car[] {
    return [...this.cars].sort(
      (a, b) => b.points - a.points || b.rounds - a.rounds
    );
  }

  hud(now: number): DestructionHud {
    const { me } = this;
    const clock = this.clock(now);
    const who = (car: Car): ArenaHudKart =>
      hudKart(car.racer, this.host.player);
    const wear = {} as DestructionHud["wear"];
    for (const zone of WRECK_ZONES) {
      wear[zone] = Math.round(me.wear[zone] * 20) / 20;
    }
    const watched = this.watched(now);
    const left = this.cars.filter((car) => car.wreckedAt < 0).length;
    return {
      game: "destruction",
      round: this.round,
      rounds: ROUNDS,
      phase: this.phase,
      countdown:
        this.phase === "ready"
          ? Math.max(1, Math.ceil((ROUND_READY - clock) / 1000))
          : null,
      timeLeft:
        this.phase === "fight"
          ? Math.max(0, Math.ceil((CLOSING_AT - clock) / 1000))
          : null,
      outside:
        this.phase === "fight" &&
        me.wreckedAt < 0 &&
        this.radius < this.host.arena.radius - 0.5 &&
        this.outside(me.racer),
      left,
      points: me.points,
      wear,
      heat: Math.round(me.wear.heat * 20) / 20,
      wrecked: me.wreckedAt >= 0,
      lastWreck: this.lastWreck?.name ?? null,
      gain: now - me.gainAt < GAIN_TIME ? me.gain : null,
      winner: this.phase === "end" && this.winner ? who(this.winner) : null,
      watched: watched?.name ?? null,
      others: watched !== null && left > 1,
      skip: this.skippable(now),
      scores: this.ranking().map((car) => ({
        ...who(car),
        points: car.points,
        out: car.wreckedAt >= 0,
      })),
    };
  }

  /** Les rivaux : leur état au-dessus d'eux, quand ils vont lâcher */
  markers(): ArenaMarker[] {
    const marks: ArenaMarker[] = [];
    for (const car of this.cars) {
      if (car !== this.me && car.wreckedAt < 0 && car.wear.heat > 0) {
        marks.push({
          kind: "heat",
          x: car.racer.x,
          y: car.racer.y,
          z: OVER_KART + 4,
          label: `${Math.round(car.wear.heat * 10) * 10} %`,
        });
      }
    }
    return marks;
  }

  board(): ArenaBoardRow[] {
    return this.ranking().map((car) => ({
      name: car.racer.name,
      isPlayer: car === this.me,
      text: String(car.points),
      out: car.wreckedAt >= 0,
    }));
  }

  over(): boolean {
    return this.finished;
  }

  outcome(): ArenaOutcome {
    const ranking = this.ranking();
    return {
      title: ranking[0] === this.me ? "Roi de la casse !" : "Bon pour la casse",
      ranking: ranking.map((car) => car.racer),
      scores: new Map(this.cars.map((car) => [car.racer, `${car.points}`])),
      facts: new Map(
        this.cars.map((car) => [
          car.racer,
          {
            points: car.points,
            rounds: car.rounds,
            spins: car.spins,
            wrecks: car.wrecks,
          },
        ])
      ),
      stat: this.me.spins,
    };
  }

  shift(_pausedAt: number, waited: number) {
    if (this.since >= 0) {
      this.since += waited;
    }
    for (const car of this.cars) {
      if (car.wreckedAt >= 0) {
        car.wreckedAt += waited;
      }
      car.hitAt += waited;
      car.spinAt += waited;
      car.gainAt += waited;
      car.smokeAt += waited;
      car.until += waited;
    }
    for (let i = 0; i < this.hitAt.length; i++) {
      this.hitAt[i] += waited;
    }
    this.dome.shift(waited);
    this.puffs.shift(waited);
    this.sparks.shift(waited);
    this.engines.shift(waited);
  }

  samples(): Object3D[] {
    return [
      this.sparks.sample(),
      this.engines.sample(),
      ...this.puffs.samples(),
    ];
  }

  dispose() {
    for (const { racer } of this.cars) {
      racer.paint = undefined;
      racer.reverse = undefined;
    }
    this.dome.dispose();
    this.puffs.dispose();
    this.sparks.dispose();
    this.engines.dispose();
  }
}

/** Deux karts qui se touchent, à REMOTE_REACH près (comme bumpKarts les mesure) */
function nearlyTouch(a: Racer, b: Racer): boolean {
  const from = hitCenter(a);
  const to = hitCenter(b);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  return (
    dist > 0 &&
    dist <
      REMOTE_REACH +
        ISLAND_KART_SIZE *
          (hitRadius(a, dx, dy, dist) * (a.size ?? 1) +
            hitRadius(b, dx, dy, dist) * (b.size ?? 1))
  );
}

/** Sans caméra (les essais) */
const HERE = { x: 0, y: 0, z: 1e5 };
/** Les mains en l'air */
const IDLE: Actions = {
  [MoveAction.no_move]: true,
  [MoveAction.no_turn]: true,
};
