import type { Challenge } from "../challenges/challenge-catalog";
import {
  type CourseGate,
  type TrialCourse,
  rotationOf,
} from "../challenges/challenge-courses";
import { TrialProgress } from "../challenges/challenge-rules";
import {
  type ThemeRules,
  type ThemeSample,
  type ThemeStep,
  type ThemeText,
  emptyState,
} from "../challenges/theme-rules";
import { Mover } from "./air-traffic";
import { HANGAR, LEVEL, PLANES, PLANE_SIZES, TARGET } from "./airport-layout";
import { ROUNDS } from "./flight-path";

/**
 * Les règles des trois défis de l'aéroport (air-catalog.ts), de la même forme que les défis
 * thématiques. Pures, sans hasard : essayées dans air-rules.spec.ts avec la vraie conduite.
 */
export function airRules(challenge: Challenge): ThemeRules {
  switch (challenge.air) {
    case "takeoff":
      return new TakeoffRules();
    case "bags":
      return new BagRules(challenge.medals[0]);
    default:
      return new LandingRules();
  }
}

/** Ce que l'aéroport dessine d'un défi en cours */
export interface AirPlay {
  /** L'avion qu'on affronte, là où il en est */
  plane?: Mover;
  /** La porte à passer (GATES.length : l'arrivée) */
  gate?: number;
  /** Les valises à bord, la première à livrer d'abord (indices de BAG_PLANES) */
  bags?: readonly number[];
  /** Combien de valises livrées ; la dernière, à qui */
  given?: number;
  last?: number;
  /** Le combientième saut : le kart est emmené dans l'avion quand il change */
  flight?: number;
  /** Là où il s'est posé */
  flag?: { x: number; y: number } | null;
}

const tenth = (n: number) => Math.round(n * 10) / 10;

// ---- Plus vite que l'avion ----

const gate = (
  x: number,
  y: number,
  dx: number,
  dy: number,
  half = 38
): CourseGate => ({ x, y, z: LEVEL, rotation: rotationOf(dx, dy), half });
/** Vers le nord sur la voie des avions, demi-tour, puis la piste jusqu'au bout */
export const GATES: readonly CourseGate[] = [
  gate(655, 13_270, 0, -1),
  gate(604, 13_040, 0, -1),
  gate(660, 12_850, 0, -1),
  gate(515, 12_690, -1, 0),
  gate(390, 12_880, 0, 1),
  gate(470, 13_130, 0, 1),
  gate(385, 13_380, 0, 1),
  gate(470, 13_630, 0, 1),
  gate(385, 13_880, 0, 1),
  gate(465, 14_110, 0, 1),
];
export const LINE: CourseGate = gate(430, 14_300, 0, 1, 85);
const COURSE = {
  gates: GATES,
  finish: LINE,
} as unknown as TrialCourse;

const RIVAL = ROUNDS.find(({ id }) => id === "jaune")!;
const RIVAL_PLANE = PLANES.find(({ id }) => id === RIVAL.id)!;
/** Son allure : une conduite propre arrive avec lui, une belle conduite avant lui */
const HURRY = 0.79;
/** L'avion a passé la ligne depuis si longtemps : il ne se retourne plus (s) */
const GIVE_UP = 20;

/** Au-dessus de la ligne d'arrivée, en bout de piste */
const crossed = (one: Mover) =>
  one.pose.y >= LINE.y && Math.abs(one.pose.x - LINE.x) < 60;

/** Le temps de l'avion, du départ à la ligne (s) */
export const PLANE_TIME: number = (() => {
  const one = new Mover(RIVAL_PLANE);
  one.start(RIVAL.away);
  let time = 0;
  while (!crossed(one) && time < 120) {
    one.tick(HURRY / 60, Infinity, false);
    time += 1 / 60;
  }
  return time;
})();

export class TakeoffRules implements ThemeRules {
  readonly state = emptyState();
  readonly plane = new Mover(RIVAL_PLANE);
  private readonly trial = new TrialProgress(COURSE);
  private readonly play: AirPlay = { plane: this.plane, gate: 0 };

  constructor() {
    this.plane.start(RIVAL.away);
    this.state.air = this.play;
    this.look({ key: "th.takeoff.how" });
  }

  private look(line: ThemeText) {
    const { state, trial, play } = this;
    play.gate = trial.next;
    state.aim = trial.aim;
    state.count = [trial.next, GATES.length];
    state.line = line;
  }

  step(s: ThemeSample, elapsed: number, dt: number): ThemeStep {
    const { plane, trial, state } = this;
    const { pose } = plane;
    // (il ne freine pour personne : il saute par-dessus)
    const [sin, cos] = [Math.sin(pose.turn), Math.cos(pose.turn)];
    const [dx, dy] = [s.x - pose.x, s.y - pose.y];
    const [u, v] = [-dx * sin - dy * cos, dx * cos - dy * sin];
    const { long } = PLANE_SIZES[plane.plane.kind];
    const under =
      pose.z < LEVEL + 60 &&
      u > -long * 0.6 &&
      u < long * 0.5 + Math.max(50, plane.v * 0.9) &&
      Math.abs(v) < 34;
    plane.tick(dt * HURRY, Infinity, under);
    const passed = trial.step(s.x, s.y);
    if (passed === "finish") {
      const value = tenth(elapsed - PLANE_TIME);
      return {
        done: {
          value,
          detail: [
            {
              key: value <= 0 ? "th.takeoff.won" : "th.takeoff.lost",
              params: { s: tenth(Math.abs(value)) },
            },
          ],
        },
      };
    }
    if (elapsed > PLANE_TIME + GIVE_UP) {
      return { done: { value: null, detail: [{ key: "th.takeoff.gone" }] } };
    }
    if (elapsed > PLANE_TIME) {
      this.look({ key: "th.takeoff.off" });
    } else if (pose.z > LEVEL + 2) {
      this.look({ key: "th.takeoff.lifts" });
    } else if (trial.next > 0) {
      this.look({ key: "th.takeoff.line" });
    }
    state.danger = Math.min(1, elapsed / PLANE_TIME) ** 3;
    return passed === "gate"
      ? {
          gain: {
            key: "th.gate",
            params: { n: trial.next, total: GATES.length },
            points: 0,
          },
        }
      : {};
  }
}

// ---- La livraison des bagages ----

/** Les avions à servir, dans l'ordre de PLANES : rouge, bleu, jaune, vert */
export const BAG_PLANES = PLANES.filter(({ kind }) => kind !== "tour");
/** Où l'on livre : devant leur nez (px) */
export const DROPS = BAG_PLANES.map(({ id, y }) => ({ id, x: 668, y, r: 40 }));
/** Deux piles : on livre d'abord la valise du dessus */
export const LOADS: readonly (readonly number[])[] = [
  [0, 2, 1, 3],
  [1, 3, 0, 2],
];
export const BAGS = LOADS.flat().length;
/** Dans l'allée du hangar, on charge */
const LOADING = { x0: HANGAR.x0 + 20, x1: HANGAR.x1 - 20, half: 40 } as const;
const PILE = { x: (HANGAR.x0 + HANGAR.x1) / 2, y: HANGAR.y } as const;
/** Bien après le bronze, on s'arrête */
const TOO_LONG = 1.8;

export class BagRules implements ThemeRules {
  readonly state = emptyState();
  private load = 0;
  private bags: number[] = [];
  private given = 0;
  private readonly play: AirPlay = { bags: this.bags, given: 0, last: -1 };

  constructor(private readonly bronze: number) {
    this.state.air = this.play;
    this.look();
  }

  private look() {
    const { state, bags, given } = this;
    const [next] = bags;
    state.count = [given, BAGS];
    if (next === undefined) {
      state.aim = PILE;
      state.line = { key: given ? "th.bags.back" : "th.bags.how" };
    } else {
      state.aim = DROPS[next];
      state.line = { key: `th.bags.to.${DROPS[next].id}` };
    }
  }

  step(s: ThemeSample, elapsed: number): ThemeStep {
    const { bags, play } = this;
    if (elapsed > this.bronze * TOO_LONG) {
      return { done: { value: null, detail: [{ key: "th.bags.late" }] } };
    }
    if (s.h > LEVEL + 26) {
      return {};
    }
    if (bags.length === 0) {
      const inside =
        s.x > LOADING.x0 &&
        s.x < LOADING.x1 &&
        Math.abs(s.y - HANGAR.y) < LOADING.half;
      if (!inside) {
        return {};
      }
      bags.push(...LOADS[this.load++]);
      this.look();
      return { gain: { key: "th.bags.loaded", points: 0 } };
    }
    const { x, y, r } = DROPS[bags[0]];
    if (Math.hypot(s.x - x, s.y - y) > r) {
      return {};
    }
    play.last = bags.shift();
    play.given = ++this.given;
    this.look();
    if (this.given === BAGS) {
      return {
        done: { value: elapsed, detail: [{ key: "th.bags.done" }] },
      };
    }
    return {
      gain: {
        key: "th.bags.given",
        params: { n: this.given, total: BAGS },
        points: 0,
      },
    };
  }
}

// ---- L'atterrissage de précision ----

export const JUMPS = 2;
/** Le plein centre : tous les points d'aussi près (px) */
const CENTRE = 8;
export const landingPoints = (d: number): number =>
  Math.max(
    0,
    Math.round(100 * Math.min(1, 1 - (d - CENTRE) / (TARGET.r - CENTRE)))
  );
/** Posé, on regarde son drapeau ; perdu en route, l'avion revient (s) */
const LOOK = 1.7;
const LOST = 75;

export class LandingRules implements ThemeRules {
  readonly state = emptyState();
  private readonly scores: number[] = [];
  private stage: "aboard" | "falling" | "down" = "aboard";
  private since = 0;
  private readonly play: AirPlay = { flight: 0, flag: null };

  constructor() {
    const { state } = this;
    state.air = this.play;
    state.points = 0;
    state.aim = { x: TARGET.x, y: TARGET.y, z: LEVEL };
    state.count = [0, JUMPS];
    state.line = { key: "th.landing.how" };
  }

  step(s: ThemeSample, elapsed: number): ThemeStep {
    const { state, play, scores } = this;
    if (play.flight === 0) {
      play.flight = 1;
      this.since = elapsed;
      return {};
    }
    const time = elapsed - this.since;
    if (this.stage === "aboard") {
      if (s.airborne && s.h > LEVEL + 40) {
        this.enter("falling", elapsed);
        state.line = { key: "th.landing.fall" };
      }
      return {};
    }
    if (this.stage === "falling") {
      if (s.airborne && time < LOST) {
        return {};
      }
      const d = Math.hypot(s.x - TARGET.x, s.y - TARGET.y);
      const flat = Math.abs(s.h - LEVEL) < 12;
      const points = flat ? landingPoints(d) : 0;
      scores.push(points);
      state.points += points;
      state.count = [scores.length, JUMPS];
      state.line = { key: points > 0 ? "th.landing.down" : "th.landing.miss" };
      play.flag = flat ? { x: s.x, y: s.y } : null;
      this.enter("down", elapsed);
      return {
        gain: { key: "th.landing.got", params: { p: points }, points },
      };
    }
    if (time < LOOK) {
      return {};
    }
    if (scores.length === JUMPS) {
      return {
        done: {
          value: state.points,
          detail: [
            {
              key: "th.landing.done",
              params: { a: scores[0], b: scores[1] },
            },
          ],
        },
      };
    }
    play.flight++;
    state.line = { key: "th.landing.again" };
    this.enter("aboard", elapsed);
    return {};
  }

  private enter(stage: "aboard" | "falling" | "down", elapsed: number) {
    this.stage = stage;
    this.since = elapsed;
  }
}
