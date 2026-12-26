import { type Actions, findLineIndex } from "../../../ai/ai-driver";
import type { RacingLine } from "../../../ai/racing-line";
import { type AiState, MoveAction, type Racer } from "../../../models/racer";
import type { Rules } from "../../../models/rules";
import { topSpeed } from "../../../race/kart-items";
import { AUTOPILOT_PACE, HubRace, type HubRaceHost } from "../../race/hub-race";
import { type HubRaceCourse, crosses } from "../../race/hub-race-data";
import {
  type DiveEvent,
  type DiveKeys,
  type DiveMotion,
  type DiveWater,
  diveKeys,
  diveMotion,
  divePitch,
  diveRoll,
  diveStep,
  noDiveKeys,
  stopDive,
} from "../../progression/dive";
import { onLevel } from "../../../models/checkpoint";
import { DEEP_ORIGIN } from "../deep-layout";
import {
  CITY_BOOST,
  CITY_BOOSTS,
  CITY_HIGH,
  CITY_TRACK,
  type CityPoint,
  FORK,
  highLine,
} from "./city-course";

/**
 * La Cité engloutie courue : les règles des courses de l'île (HubRace), la conduite de
 * la plongée (progression/dive.ts) pour tous les karts, et des adversaires qui suivent
 * le tracé en hauteur aussi. Pur, sans three.js.
 */

/** Sous l'eau, un kart file à cette part de sa vitesse sur la route */
export const CITY_PACE = 0.92;
/** Deux karts plus loin que ça en hauteur (px) passent l'un sur l'autre */
export const CITY_APART = 13;
/** Un kart à moins de ça du tracé (à plat, px) est sur la route */
const ROAD_HALF = 82;
/** Le tracé suivi par un objet lancé : sa part de l'écart rattrapée à chaque pas */
const RAIL_LIFT = 0.16;

// ---- Les adversaires ----

/** Ils visent devant eux : tant de px, et tant par px de vitesse */
const LOOK = { base: 20, speed: 15 } as const;
/** Ils règlent leur hauteur sur le tracé tant de pas plus loin */
const LOOK_UP = 16;
/** Plus loin que ça de la bonne hauteur (px) : ils montent, ils piquent */
const UP_ROOM = 2;
const DOWN_ROOM = 5;
/** L'écart de cap (degrés) où leur stick est à fond, où ils freinent */
const FULL_STEER = 16;
const BRAKE_ANGLE = 62;
/** Presque arrêtés si longtemps (pas) : ils reculent tant de pas */
const STUCK = { speed: 0.16, ticks: 45, back: 42 } as const;

/** Un angle entre -180 et 180 */
const turnTo = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;

/** Les touches d'un adversaire : il suit `line`, ses hauteurs comprises */
export function cityPilot(
  racer: Racer,
  ai: AiState,
  line: RacingLine,
  lift: number,
  out: Actions = {}
): Actions {
  const points = line.points;
  const heights = line.heights ?? [];
  const n = points.length;
  ai.lineIndex = findLineIndex(racer, line, ai.lineIndex);
  const pace = Math.abs(racer.speed);
  const step = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
  const ahead = (px: number) =>
    (ai.lineIndex + Math.max(1, Math.round(px / step))) % n;
  const index = ahead(LOOK.base + LOOK.speed * pace);
  const at = points[index];
  const next = points[(index + 1) % n];
  const long = Math.hypot(next.x - at.x, next.y - at.y) || 1;
  // (son écart à lui, vers la droite : ils ne se suivent pas tous sur un fil)
  const off = ai.offset;
  const x = at.x - ((next.y - at.y) / long) * off;
  const y = at.y + ((next.x - at.x) / long) * off;
  const want = (Math.atan2(x - racer.x, y - racer.y) * 180) / Math.PI;
  const gap = turnTo(want - racer.rotation);

  for (const key of Object.keys(out)) {
    delete (out as Record<string, unknown>)[key];
  }
  const height =
    heights[ahead(pace * LOOK_UP)] - (racer.h + lift * LOOK_UP * 0.6);
  out[MoveAction.jump] = height > UP_ROOM;
  out[MoveAction.dive] = height < -DOWN_ROOM;

  if (ai.recoverTicks > 0) {
    ai.recoverTicks--;
    out[MoveAction.go_backward] = true;
    out.steer = gap > 0 ? 0.6 : -0.6;
    return out;
  }
  if (pace < STUCK.speed) {
    ai.stuckTicks++;
    if (ai.stuckTicks > STUCK.ticks) {
      ai.stuckTicks = 0;
      ai.recoverTicks = STUCK.back;
    }
  } else {
    ai.stuckTicks = 0;
  }
  // (la gauche fait monter le cap : -1 au stick)
  out.steer = Math.max(-1, Math.min(1, -gap / FULL_STEER));
  if (Math.abs(gap) > BRAKE_ANGLE && pace > 0.6) {
    out[MoveAction.brake_turn] = true;
  } else {
    out[MoveAction.go_forward] = true;
  }
  return out;
}

/** Le chemin d'un adversaire à ce tour-ci : l'aqueduc par le haut, ou par le bas */
export function takesHigh(rank: number, turn: number): boolean {
  return (rank * 7 + Math.max(0, turn) * 5) % 9 < 4;
}

// ---- La route ----

const CELL = 10;
/** Les cases à moins de ROAD_HALF px du tracé (l'un ou l'autre chemin) */
const ROAD = (() => {
  const cells = new Set<number>();
  const reach = Math.ceil(ROAD_HALF / CELL);
  for (const track of [CITY_TRACK, CITY_HIGH]) {
    for (const [k, p] of track.entries()) {
      if (track === CITY_HIGH && (k < FORK.from || k > FORK.to)) {
        continue;
      }
      const i = Math.round(p.u / CELL);
      const j = Math.round(p.v / CELL);
      for (let a = -reach; a <= reach; a++) {
        for (let b = -reach; b <= reach; b++) {
          if (Math.hypot(a, b) * CELL <= ROAD_HALF) {
            cells.add((j + b) * 1000 + i + a);
          }
        }
      }
    }
  }
  return cells;
})();

export function cityRoad(x: number, y: number): boolean {
  const i = Math.round((x - DEEP_ORIGIN.x) / CELL);
  const j = Math.round((y - DEEP_ORIGIN.y) / CELL);
  return ROAD.has(j * 1000 + i);
}

/**
 * La hauteur de la route sous un objet lancé ou posé en (x, y) à peu près à la hauteur
 * `level` : celle du tracé le plus proche ; loin de lui, la sienne, ou le fond
 */
export function cityLevel(
  x: number,
  y: number,
  level: number | undefined,
  floor: number
): number {
  if (level === undefined || Number.isNaN(level)) {
    return floor;
  }
  const u = x - DEEP_ORIGIN.x;
  const v = y - DEEP_ORIGIN.y;
  let best = level;
  let least = 70 * 70;
  const look = (p: CityPoint) => {
    const du = p.u - u;
    const dv = p.v - v;
    const dh = p.h - level;
    if (dh > 34 || dh < -34) {
      return;
    }
    const d = du * du + dv * dv + dh * dh;
    if (d < least) {
      least = d;
      best = p.h;
    }
  };
  for (const p of CITY_TRACK) {
    look(p);
  }
  for (let k = FORK.from; k <= FORK.to; k++) {
    look(CITY_HIGH[k]);
  }
  return Math.max(floor, best);
}

// ---- Les karts ----

/** Un kart sous l'eau : son élan, ses touches lues, s'il a été conduit à ce pas */
interface Swim {
  motion: DiveMotion;
  keys: DiveKeys;
  driven: boolean;
  /** Les pas qui restent d'un cercle de vitesse */
  rush: number;
}

/** Tous les karts d'une course, chacun son élan ; les portes qu'ils passent */
export class CityKarts {
  private readonly swims = new Map<Racer, Swim>();
  /** Un kart vient de passer dans un cercle de vitesse */
  onRing: ((racer: Racer) => void) | null = null;
  /** Le dernier cercle passé, et combien en tout : la vue le fait sauter */
  lastRing = -1;
  ringsPassed = 0;

  constructor(
    private readonly course: HubRaceCourse,
    private readonly water: DiveWater,
    /** Ce qui arrive à un kart : un choc, le fond touché */
    private readonly tell: (racer: Racer, event: DiveEvent) => void = () =>
      undefined
  ) {}

  of(racer: Racer): Swim {
    let swim = this.swims.get(racer);
    if (!swim) {
      swim = {
        motion: diveMotion(),
        keys: noDiveKeys(),
        driven: false,
        rush: 0,
      };
      this.swims.set(racer, swim);
    }
    return swim;
  }

  /** Un pas conduit par ses touches */
  step(racer: Racer, actions: Actions) {
    const swim = this.of(racer);
    const { motion } = swim;
    swim.driven = true;
    const keys = diveKeys(actions, swim.keys);
    if (actions[MoveAction.no_move]) {
      // (touché : il tournoie sur place, sans couler)
      keys.forward = keys.back = keys.brakeTurn = false;
      keys.up = keys.down = true;
    }
    if (actions[MoveAction.no_turn]) {
      keys.left = keys.right = false;
      keys.steer = undefined;
    }
    const top =
      topSpeed(racer) *
      CITY_PACE *
      (racer.ai?.skill ?? 1) *
      (racer.bonus || 1) *
      (swim.rush > 0 ? CITY_BOOST.top : 1);
    swim.rush = Math.max(0, swim.rush - 1);
    const { x, y, h } = racer;
    const event = diveStep(racer, motion, keys, this.water, top);
    this.through(racer, x, y);
    this.boosted(racer, swim, x, y, h);
    if (event) {
      this.tell(racer, event);
    }
  }

  /** Après `step`, ou sans lui (la comète le porte) : sa hauteur suit le tracé */
  settle(racer: Racer, line: RacingLine, index: number) {
    const swim = this.of(racer);
    if (!swim.driven) {
      const h = line.heights?.[(index + 3) % line.points.length] ?? racer.h;
      racer.prevH = racer.h;
      racer.h += (h - racer.h) * RAIL_LIFT;
      const { motion } = swim;
      motion.vx = Math.sin(racer.angle) * racer.speed;
      motion.vy = Math.cos(racer.angle) * racer.speed;
      motion.vh = racer.h - racer.prevH;
      motion.onFloor = false;
    }
    swim.driven = false;
  }

  /** Poussé (un choc, un objet) : jamais dans un mur */
  push(racer: Racer, dx: number, dy: number) {
    const x = racer.x + dx;
    const y = racer.y + dy;
    if (
      !this.water.solid?.(x, y, racer.h) &&
      this.water.floorAt(x, y) < racer.h + 3
    ) {
      const from = { x: racer.x, y: racer.y };
      racer.x = x;
      racer.y = y;
      this.through(racer, from.x, from.y);
    }
  }

  /** Posé quelque part, arrêté, à cette hauteur */
  place(racer: Racer, h: number) {
    racer.h = racer.prevH = Math.max(h, this.water.floorAt(racer.x, racer.y));
    racer.airborne = false;
    racer.vz = 0;
    racer.zBeforeJump = 0;
    stopDive(this.of(racer).motion);
  }

  /** Le kart parti de là : est-il passé dans un cercle de vitesse, dans le bon sens ? */
  private boosted(racer: Racer, swim: Swim, x: number, y: number, h: number) {
    for (const [k, ring] of CITY_BOOSTS.entries()) {
      const { way } = ring;
      const cx = DEEP_ORIGIN.x + ring.u;
      const cy = DEEP_ORIGIN.y + ring.v;
      const before = (x - cx) * way.x + (y - cy) * way.y;
      const after = (racer.x - cx) * way.x + (racer.y - cy) * way.y;
      if (before >= 0 || after < 0) {
        continue;
      }
      // (où il était en traversant son plan)
      const t = before / (before - after);
      const dx = x + (racer.x - x) * t - cx;
      const dy = y + (racer.y - y) * t - cy;
      const dh = h + (racer.h - h) * t - ring.h;
      const aside = dx * -way.y + dy * way.x;
      if (Math.hypot(aside, dh) > CITY_BOOST.radius) {
        continue;
      }
      swim.rush = CITY_BOOST.ticks;
      swim.motion.vx += Math.sin(racer.angle) * CITY_BOOST.push;
      swim.motion.vy += Math.cos(racer.angle) * CITY_BOOST.push;
      this.lastRing = k;
      this.ringsPassed++;
      this.onRing?.(racer);
    }
  }

  /** Le kart parti de (x, y) : a-t-il passé sa prochaine porte ? */
  private through(racer: Racer, x: number, y: number) {
    const { checkpoints, racingLine } = this.course;
    const index = checkpoints.indexOf(racer.checkpoint);
    if (index < 0) {
      return;
    }
    const gate = racingLine.sealedCheckpoints?.[index] ?? racer.checkpoint;
    if (
      onLevel(racer.checkpoint, racer.h) &&
      crosses(x, y, racer.x, racer.y, gate.a, gate.b)
    ) {
      racer.nbCheckpoint++;
      racer.checkpoint = checkpoints[racer.nbCheckpoint % checkpoints.length];
      racer.turn = Math.floor(racer.nbCheckpoint / checkpoints.length);
    }
  }

  /** Comment le dessiner : le nez vers le haut ou le bas, penché en virage */
  tilt(racer: Racer, out: { pitch: number; roll: number }) {
    const { motion } = this.of(racer);
    out.pitch = divePitch(motion);
    out.roll = diveRoll(motion);
    return out;
  }
}

/** Ce que la course demande de plus : rien du terrain de l'île */
export type CityHooks = Pick<
  HubRaceHost,
  | "playerActions"
  | "playerAim"
  | "startThrottle"
  | "setBonus"
  | "cancelDrift"
  | "honk"
  | "bumped"
  | "stalled"
  | "carried"
>;

/** Les karts de la course, sur l'eau du fond au lieu du terrain de l'île */
export function cityHost(
  course: HubRaceCourse,
  karts: CityKarts,
  water: DiveWater,
  hooks: CityHooks
): HubRaceHost {
  return {
    ...hooks,
    applyActions: (racer, actions) => karts.step(racer, actions),
    // (sa hauteur : déjà réglée par la plongée ; portée, CityRace la suit)
    updateHeight: () => undefined,
    resetHeight: (racer, level) =>
      karts.place(racer, level ?? water.floorAt(racer.x, racer.y) + 20),
    push: (racer, dx, dy) => karts.push(racer, dx, dy),
    heightAt: (x, y) => water.floorAt(x, y),
    ground: () => 1,
    isWater: () => false,
    isRoad: cityRoad,
    // (le soleil n'arrive pas si bas : le talent de Luna Star)
    starlit: () => true,
  };
}

export class CityRace extends HubRace {
  /** L'autre chemin : le canal de l'aqueduc */
  private readonly high: RacingLine;
  private readonly keys = new Map<Racer, Actions>();
  /** Où en est le joueur sur le tracé (la hauteur visée, les balises) */
  playerIndex = 0;
  /** Les karts que les méduses ramènent (la même liste à chaque pas) */
  readonly carried: Racer[] = [];

  constructor(
    course: HubRaceCourse,
    rules: Rules,
    racers: Racer[],
    host: HubRaceHost,
    now: number,
    readonly karts: CityKarts
  ) {
    super(course, rules, racers, host, now);
    this.high = highLine(course);
    for (const racer of racers) {
      // (la grille : à la hauteur du départ, derrière la ligne)
      karts.place(racer, course.heights?.at(-1) ?? racer.h);
    }
    this.playerIndex = this.nearestIndex(this.player);
  }

  override tick(now: number) {
    super.tick(now);
    for (const racer of this.racers) {
      if (!this.carries.has(racer) && this.started(now)) {
        this.karts.settle(
          racer,
          this.lineOf(racer),
          racer.ai?.lineIndex ?? this.playerIndex
        );
      }
    }
    this.playerIndex = this.nearestIndex(this.player);
    this.carried.length = 0;
    for (const racer of this.racers) {
      if (this.carries.has(racer)) {
        this.carried.push(racer);
      }
    }
  }

  get lastRing(): number {
    return this.karts.lastRing;
  }
  get ringsPassed(): number {
    return this.karts.ringsPassed;
  }

  /** Le joueur a pris le canal, par le haut */
  get playerHigh(): boolean {
    return this.lineOf(this.player) === this.high;
  }

  protected override apart(a: Racer, b: Racer): boolean {
    return Math.abs(a.h - b.h) > CITY_APART;
  }

  /** Un adversaire a choisi son chemin ; le joueur : celui où il est déjà */
  protected override lineOf(racer: Racer): RacingLine {
    const main = this.course.racingLine;
    if (racer.ai) {
      return takesHigh(this.racers.indexOf(racer), racer.turn)
        ? this.high
        : main;
    }
    const k = this.playerIndex;
    const low = CITY_TRACK[k].h;
    const high = CITY_HIGH[k].h;
    return high - low > 12 && racer.h > (low + high) / 2 ? this.high : main;
  }

  /** La hauteur de la route un peu devant le joueur (la jauge) */
  aim(): number {
    const line = this.lineOf(this.player);
    const ahead = Math.round((14 + Math.abs(this.player.speed) * 14) / 8);
    return line.heights![(this.playerIndex + ahead) % line.points.length];
  }

  protected override aiActions(racer: Racer, now = 0): Actions {
    let keys = this.keys.get(racer);
    if (!keys) {
      keys = {};
      this.keys.set(racer, keys);
    }
    cityPilot(
      racer,
      racer.ai!,
      this.lineOf(racer),
      this.karts.of(racer).motion.vh,
      keys
    );
    if (racer.poisonUntil > now) {
      // (empoisonné : ses zigzags se donnent aux touches, pas au stick)
      delete keys.steer;
    }
    return keys;
  }

  protected override autopilotWay(racer: Racer, now: number): Actions {
    racer.ai!.skill = this.selfDriven && !this.result ? 1 : AUTOPILOT_PACE;
    return this.aiActions(racer, now);
  }
}
