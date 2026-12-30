import type { Challenge } from "../challenges/challenge-catalog";
import {
  type ThemeRules,
  type ThemeSample,
  type ThemeStep,
  type ThemeText,
  emptyState,
} from "../challenges/theme-rules";
import { RACE_FROM, SLALOM_FROM } from "./bayou-catalog";
import {
  BANK,
  CHANNEL,
  LANE,
  LEVEL,
  ROOTS,
  WICKS,
  angleOf,
  polar,
} from "./bayou-layout";

/**
 * Les règles des trois défis du bayou, de la même forme que les défis thématiques. Pures,
 * sans hasard : essayées dans bayou.spec.ts avec la vraie conduite.
 */
export function bayouRules(challenge: Challenge): ThemeRules {
  switch (challenge.bayou) {
    case "wicks":
      return new WickRules();
    case "airboat":
      return new AirboatRules();
    default:
      return new RootRules();
  }
}

/** Ce que le bayou dessine d'un défi en cours */
export interface BayouPlay {
  /** Lesquelles brûlent ; null : pas ce défi */
  lit: readonly boolean[] | null;
  /** L'hydroglisseur : le chemin fait (rad depuis le départ) ; -1 : pas là */
  boat: number;
  /** Le palétuvier à passer, et de quel côté (-1 vers l'eau, 1 vers les marais) */
  root: number;
  side: number;
  /** Lanternes, portes ou tours : pour les notes */
  caught: number;
  missed: number;
}
const play = (): BayouPlay => ({
  lit: null,
  boat: -1,
  root: -1,
  side: 0,
  caught: 0,
  missed: 0,
});
const tenth = (t: number) => Math.round(t * 10) / 10;

// ---- L'allumeur de lanternes ----

export const WICK_REACH = 26;

export class WickRules implements ThemeRules {
  readonly state = emptyState();
  private readonly lit = WICKS.map(() => false);
  private readonly play = { ...play(), lit: this.lit };

  constructor() {
    this.state.bayou = this.play;
    this.state.count = [0, WICKS.length];
    this.state.line = { key: "th.wicks.how" };
  }

  step(s: ThemeSample, elapsed: number): ThemeStep {
    const { state, lit, play: shown } = this;
    let best = Infinity;
    let gain: ThemeStep["gain"];
    for (const [k, { x, y, h }] of WICKS.entries()) {
      if (lit[k]) {
        continue;
      }
      const away = Math.hypot(x - s.x, y - s.y);
      if (away < WICK_REACH && Math.abs(h - s.h) < 13) {
        lit[k] = true;
        shown.caught++;
        state.count = [shown.caught, WICKS.length];
        state.line = {
          key: "th.wicks.line",
          params: { n: shown.caught, total: WICKS.length },
        };
        gain = {
          key: "th.wicks.lit",
          params: { n: shown.caught, total: WICKS.length },
          points: 0,
        };
      } else if (away < best) {
        best = away;
        state.aim = { x, y, z: h };
      }
    }
    return shown.caught === WICKS.length
      ? { done: { value: elapsed, detail: [{ key: "th.wicks.done" }] } }
      : { gain };
  }
}

// ---- Un tour de berge, compté ----

const RAD = Math.PI / 180;
/** Un détour par l'eau est permis, pas une traversée (rad) */
const CUT = 0.5;
const middle = polar(0, 0);
const farOut = (s: ThemeSample) => Math.hypot(s.x - middle[0], s.y - middle[1]);

/** L'angle parcouru dans le sens des aiguilles (rad) */
class Around {
  gone = 0;
  /** Dans la lagune, ou ressorti trop loin : il reprend où il a quitté la berge */
  wet = false;
  private last: number | null = null;

  step(s: ThemeSample) {
    const a = angleOf(s.x, s.y) * RAD;
    this.last ??= a;
    const by = Math.atan2(Math.sin(a - this.last), Math.cos(a - this.last));
    this.wet = farOut(s) < BANK - 14 || Math.abs(by) > CUT;
    if (!this.wet) {
      this.gone += by;
      this.last = a;
    }
  }
}

// ---- Contre l'hydroglisseur ----

export const LAPS = 3;
const WAY = LAPS * Math.PI * 2;
/** Son allure (px/s) sur la lagune ; il démarre doucement (s) */
export const BOAT_PACE = 98;
const START = 1.6;
const boatAt = (t: number) =>
  (BOAT_PACE / CHANNEL) * (t < START ? (t * t) / (2 * START) : t - START / 2);
export const BOAT_TIME = (WAY * CHANNEL) / BOAT_PACE + START / 2;
const GIVE_UP = 15;

export class AirboatRules implements ThemeRules {
  readonly state = emptyState();
  private readonly around = new Around();
  private readonly play = { ...play(), boat: 0 };

  constructor() {
    this.state.bayou = this.play;
    this.look(0, { key: "th.airboat.how" });
  }

  private look(lap: number, line: ThemeText) {
    this.state.count = [lap, LAPS];
    this.state.line = line;
  }

  step(s: ThemeSample, elapsed: number): ThemeStep {
    const { around, state, play: shown } = this;
    around.step(s);
    shown.boat = boatAt(elapsed);
    const ahead = RACE_FROM + around.gone / RAD + 26;
    const [x, y] = polar(ahead, LANE);
    state.aim = { x, y, z: LEVEL };
    if (around.gone >= WAY) {
      const value = tenth(elapsed - BOAT_TIME);
      return {
        done: {
          value,
          detail: [
            {
              key: value <= 0 ? "th.airboat.won" : "th.airboat.lost",
              params: { s: tenth(Math.abs(value)) },
            },
          ],
        },
      };
    }
    if (elapsed > BOAT_TIME + GIVE_UP) {
      return { done: { value: null, detail: [{ key: "th.airboat.gone" }] } };
    }
    const lap = Math.max(0, Math.floor(around.gone / (Math.PI * 2)));
    let key: ThemeText["key"] = "th.airboat.how";
    if (around.wet) {
      key = "th.airboat.wet";
    } else if (elapsed > 4) {
      key =
        around.gone >= shown.boat ? "th.airboat.ahead" : "th.airboat.behind";
    }
    this.look(lap, { key });
    state.danger = Math.min(1, elapsed / BOAT_TIME) ** 3;
    if (lap > shown.caught) {
      shown.caught = lap;
      return {
        gain: {
          key: "th.airboat.lap",
          params: { n: lap, total: LAPS },
          points: 0,
        },
      };
    }
    return {};
  }
}

// ---- Le slalom des racines ----

/** Un arbre passé du mauvais côté coûte (s) */
export const PENALTY = 2;
/** Le premier par les marais, le suivant par l'eau, et ainsi de suite */
export const sideOf = (k: number) => (k % 2 ? -1 : 1);

export class RootRules implements ThemeRules {
  readonly state = emptyState();
  private readonly around = new Around();
  private readonly play = { ...play(), root: 0, side: sideOf(0) };
  /** L'angle de chaque arbre depuis le départ (rad), puis le tour fini */
  private readonly at = [
    ...ROOTS.map(({ angle }) => (angle - SLALOM_FROM) * RAD),
    Math.PI * 2,
  ];

  constructor() {
    this.state.bayou = this.play;
    this.look({ key: "th.roots.how" });
  }

  private look(line: ThemeText) {
    const { state, play: shown } = this;
    const k = shown.root;
    state.count = [k, ROOTS.length];
    state.line = line;
    const last = k >= ROOTS.length;
    const [x, y] = polar(
      last ? SLALOM_FROM : ROOTS[k].angle,
      LANE + (last ? 0 : sideOf(k) * 30)
    );
    state.aim = { x, y, z: LEVEL };
  }

  step(s: ThemeSample, elapsed: number): ThemeStep {
    const { around, play: shown } = this;
    around.step(s);
    if (around.gone < this.at[shown.root]) {
      return {};
    }
    if (shown.root >= ROOTS.length) {
      const { missed } = shown;
      return {
        done: {
          value: elapsed + missed * PENALTY,
          detail: [
            missed
              ? { key: "th.roots.missed", params: { n: missed, s: PENALTY } }
              : { key: "th.roots.clean" },
          ],
        },
      };
    }
    const side = Math.sign(farOut(s) - LANE) || 1;
    const good = side === sideOf(shown.root);
    shown.root++;
    shown.side = shown.root < ROOTS.length ? sideOf(shown.root) : 0;
    shown.caught += good ? 1 : 0;
    shown.missed += good ? 0 : 1;
    this.look({ key: good ? "th.roots.line" : "th.roots.oops" });
    return {
      gain: good
        ? {
            key: "th.gate",
            params: { n: shown.root, total: ROOTS.length },
            points: 0,
          }
        : { key: "th.roots.penalty", params: { s: PENALTY }, points: 0 },
    };
  }
}
