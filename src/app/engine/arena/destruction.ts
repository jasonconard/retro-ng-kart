import type { Object3D } from "three";
import type { Actions } from "../ai/ai-driver";
import { normalizeAngle } from "../ai/ai-driver";
import { Point } from "../models/point";
import { MoveAction, Racer } from "../models/racer";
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
  MinimapMarker,
  randomPoint,
} from "./arena-mode";
import { Puffs } from "./fx";
import { SafeDome } from "./safe-dome";
import {
  Blow,
  ROUND_POINTS,
  SPIN_POINTS,
  WRECK_POINTS,
  WRECK_ZONES,
  Wear,
  YAW_FADE,
  YAW_FREE,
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

/** Deux mêmes karts : leur prochain choc compté après (ms) */
const HIT_AGAIN = 450;
/** Un choc : le dernier à l'avoir touché a l'épave, pendant ce temps (ms) */
const CREDIT_TIME = 15_000;
/** Ce que le joueur vient de gagner, montré à côté de ses points (ms) */
const GAIN_TIME = 1600;
/** La marche arrière d'ici, plus vive : foncer du coffre doit valoir le coup */
const REVERSE = 0.72;
/** La fumée d'un kart abîmé : une bouffée au plus toutes les (ms) */
const SMOKE_SLOW = 520;
const SMOKE_FAST = 170;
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

type Phase = "ready" | "fight" | "end";

/** Un kart du mode : ses dégâts de la manche, ses points de la partie */
interface Car {
  racer: Racer;
  start: { x: number; y: number; h: number; rotation: number };
  wear: Wear;
  /** Épave depuis (-1 : roule), sa place dans la manche */
  wreckedAt: number;
  /** Son tête-à-queue : degrés par pas, tournés en tout, par qui */
  yaw: number;
  turned: number;
  spunBy: Car | null;
  /** Le dernier à l'avoir touché */
  hitBy: Car | null;
  hitAt: number;
  smokeAt: number;
  points: number;
  rounds: number;
  spins: number;
  wrecks: number;
  best: number;
  /** L'adversaire : sa proie, ou l'endroit d'où reprendre de l'élan */
  prey: Car | null;
  runUp: Point | null;
  until: number;
  reversing: boolean;
}

/**
 * Le mode Destruction (solo) : trois manches de chocs, sans objets. Chaque choc
 * rapporte selon sa force et abîme les deux karts là où ils se touchent ; un adversaire
 * parti en tête-à-queue rapporte bien plus. L'avant crevé chauffe jusqu'à l'abandon :
 * le kart reste là, une épave que les autres poussent. Le dernier qui roule gagne la
 * manche et son bonus ; aux points, la partie. Cinquante secondes passées, la zone se
 * resserre. Les règles d'un choc : wreck-rules.ts.
 */
export class DestructionMode implements ArenaMode {
  /** Ses chocs s'entendent (HubBattle : le bruit des courses) */
  readonly bumps = true;
  private readonly cars: Car[];
  private readonly byRacer = new Map<Racer, Car>();
  private readonly me: Car;
  private readonly dome: SafeDome;
  private readonly puffs: Puffs;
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
  private gain: DestructionGain | null = null;
  private gainAt = -Infinity;
  private gains = 0;
  private lastWreck: string | null = null;
  private pressed = true;
  /** L'émotion du public (0..1), retombée peu à peu */
  thrill = 0;

  constructor(private readonly host: ArenaHost) {
    this.radius = host.arena.radius;
    this.cars = host.racers.map((racer) => {
      const car: Car = {
        racer,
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
        hitBy: null,
        hitAt: -Infinity,
        smokeAt: 0,
        points: 0,
        rounds: 0,
        spins: 0,
        wrecks: 0,
        best: 0,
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
    this.hitAt = new Float64Array(this.cars.length ** 2).fill(-Infinity);
    this.dome = new SafeDome(host.scene, (x, y) => host.heightAt(x, y));
    this.puffs = new Puffs(host.scene);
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
    const clock = this.clock(now);
    if (this.phase === "ready" && clock >= ROUND_READY) {
      this.setPhase("fight", now);
    } else if (this.phase === "end" && clock >= ROUND_END) {
      if (this.round >= ROUNDS) {
        this.finished = true;
      } else {
        this.nextRound(now);
      }
    }
    for (const car of this.cars) {
      this.turn(car, now);
    }
    if (this.phase === "fight") {
      this.fight(now);
    }
    for (const car of this.cars) {
      car.racer.paint = wornPace(car.wear);
      this.smoke(car, now);
    }
  }

  /** La manche : la zone, les moteurs qui chauffent, les épaves, le dernier qui roule */
  private fight(now: number) {
    const clock = this.clock(now);
    const { arena } = this.host;
    const t = Math.min(1, Math.max(0, (clock - CLOSING_AT) / CLOSING_TIME));
    this.radius = arena.radius - (arena.radius - LAST_RADIUS) * t;
    const closed = clock > CLOSING_AT + CLOSING_TIME;
    let left = 0;
    let last: Car | null = null;
    for (const car of this.cars) {
      if (car.wreckedAt >= 0) {
        continue;
      }
      heatUp(car.wear, PHYSICS_STEP);
      if (t > 0 && this.outside(car.racer)) {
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
    const { x, y } = car.racer;
    this.puffs.blast(now, x, y, this.host.heightAt(x, y), "fire", 1.5);
    this.host.wrecked?.(car.racer, now);
    this.lastWreck = car.racer.name;
    this.thrill = 1;
    const by = car.hitBy;
    if (by && now - car.hitAt < CREDIT_TIME) {
      by.wrecks++;
      this.score(by, "wreck", WRECK_POINTS, now);
    }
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
  }

  /** Tous neufs, à leur place de départ, un nouveau décompte */
  private nextRound(now: number) {
    this.round++;
    this.winner = null;
    this.watching = null;
    this.lastWreck = null;
    this.radius = this.host.arena.radius;
    this.hitAt.fill(-Infinity);
    for (const car of this.cars) {
      Object.assign(car.wear, newWear());
      car.wreckedAt = -1;
      car.yaw = car.turned = 0;
      car.spunBy = car.hitBy = car.prey = car.runUp = null;
      car.hitAt = -Infinity;
      car.until = 0;
      car.reversing = false;
      this.host.replace?.(car.racer, car.start, now);
    }
    this.setPhase("ready", now);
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

  private skippable(now: number): boolean {
    return (
      this.phase === "fight" &&
      this.me.wreckedAt >= 0 &&
      now - this.me.wreckedAt > WRECK_WATCHED
    );
  }

  // ---- Les chocs ----

  contact(a: Racer, b: Racer, now: number) {
    const one = this.byRacer.get(a);
    const two = this.byRacer.get(b);
    if (this.phase !== "fight" || !one || !two) {
      return;
    }
    const i = this.cars.indexOf(one) * this.cars.length;
    const pair = i + this.cars.indexOf(two);
    if (now - this.hitAt[pair] < HIT_AGAIN) {
      return;
    }
    const impact = impactOf(a, b);
    if (!impact) {
      return;
    }
    this.hitAt[pair] = now;
    this.thrill = Math.max(this.thrill, Math.min(1, impact.force - 0.35));
    // (une épave ne rapporte plus rien, mais elle abîme encore)
    const live = one.wreckedAt < 0 && two.wreckedAt < 0;
    this.strike(one, two, impact.a, impact.force, live, now);
    this.strike(two, one, impact.b, impact.force, live, now);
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
      if (car.yaw === 0) {
        car.turned = 0;
        car.spunBy = null;
      }
      car.yaw = blow.yaw;
      if (live && 1 - blow.share > 0.15) {
        car.spunBy = other;
      }
      car.racer.accelerationLevel *= 0.6;
    }
  }

  /** Un pas de son tête-à-queue, et sa direction faussée */
  private turn(car: Car, now: number) {
    const { racer } = car;
    if (car.yaw !== 0) {
      racer.rotation = (racer.rotation + car.yaw + 360) % 360;
      car.turned += car.yaw;
      car.yaw *= YAW_FADE;
      if (Math.abs(car.yaw) < 0.4) {
        this.endSpin(car, now);
      }
      return;
    }
    const pull = this.holds(racer) ? 0 : wornPull(car.wear);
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
    if (car !== this.me) {
      return;
    }
    // (un petit choc ne cache pas le tête-à-queue qui vient d'être gagné)
    if (
      kind === "hit" &&
      this.gain &&
      this.gain.kind !== "hit" &&
      now - this.gainAt < GAIN_TIME
    ) {
      return;
    }
    this.gain = { id: ++this.gains, kind, points };
    this.gainAt = now;
    if (kind !== "hit") {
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
    if (gearSlips(car.wear, now + this.cars.indexOf(car) * 700)) {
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
        if (hunter !== car && hunter.wreckedAt < 0 && hunter.prey === other) {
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
    if (seen && (seen.wreckedAt < 0 || now - seen.wreckedAt < 900)) {
      return this.watching;
    }
    // (d'abord celui qui l'a mis hors course, puis le mieux placé)
    let next: Car | null = null;
    const by = this.me.hitBy;
    if (!seen && by && by.wreckedAt < 0) {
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

  // ---- Ce qui se voit ----

  private smoke(car: Car, now: number) {
    const { wear, racer } = car;
    const strength =
      car.wreckedAt >= 0
        ? 1
        : Math.max(wear.heat, (wornOut(wear) - 0.3) * 0.9, wear.front - 0.55);
    if (strength <= 0.05 || now < car.smokeAt || !racer.design?.obj?.visible) {
      return;
    }
    car.smokeAt = now + SMOKE_SLOW + (SMOKE_FAST - SMOKE_SLOW) * strength;
    const burning = car.wreckedAt >= 0 && Math.random() < 0.35;
    const ahead = 3;
    const at = racer.design.obj.position;
    this.puffs.puff(
      now,
      burning ? "fire" : "smoke",
      [
        at.x + Math.sin(racer.angle) * ahead,
        at.y - Math.cos(racer.angle) * ahead,
        at.z + 4,
      ],
      [(Math.random() - 0.5) * 0.004, (Math.random() - 0.5) * 0.004, 0.011],
      burning ? 0.8 : 0.45 + strength * 0.4,
      burning ? -0.0008 : 0.0008,
      burning ? 450 : 900
    );
  }

  render(now: number) {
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
      left: this.cars.filter((car) => car.wreckedAt < 0).length,
      points: me.points,
      wear,
      heat: Math.round(me.wear.heat * 20) / 20,
      wrecked: me.wreckedAt >= 0,
      lastWreck: this.lastWreck,
      gain: now - this.gainAt < GAIN_TIME ? this.gain : null,
      winner: this.phase === "end" && this.winner ? who(this.winner) : null,
      watched: watched?.name ?? null,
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
      car.smokeAt += waited;
      car.until += waited;
    }
    for (let i = 0; i < this.hitAt.length; i++) {
      this.hitAt[i] += waited;
    }
    this.gainAt += waited;
    this.dome.shift(waited);
    this.puffs.shift(waited);
  }

  samples(): Object3D[] {
    return this.puffs.samples();
  }

  dispose() {
    for (const { racer } of this.cars) {
      racer.paint = undefined;
      racer.reverse = undefined;
    }
    this.dome.dispose();
    this.puffs.dispose();
  }
}

/** Les mains en l'air */
const IDLE: Actions = {
  [MoveAction.no_move]: true,
  [MoveAction.no_turn]: true,
};
