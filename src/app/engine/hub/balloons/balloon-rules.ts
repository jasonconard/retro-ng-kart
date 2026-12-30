import type { Challenge } from "../challenges/challenge-catalog";
import {
  type ThemeRules,
  type ThemeSample,
  type ThemeStep,
  type ThemeText,
  emptyState,
} from "../challenges/theme-rules";
import {
  CROWN,
  HOPS,
  LEVEL,
  PADS,
  RAMPS,
  STAGES,
  type Top,
} from "./balloons-layout";

/**
 * Les règles des deux défis du camp (balloon-catalog.ts), de la même forme que les défis
 * thématiques. Pures, sans hasard : essayées dans balloons.spec.ts avec la vraie conduite.
 */
export function balloonRules(challenge: Challenge): ThemeRules {
  return challenge.balloon === "hop"
    ? new HopRules()
    : new LanternRules(challenge.window);
}

/** Un lampion qui monte : px de la carte, hauteur ; doré : plus loin, il vaut plus */
export interface Lantern {
  x: number;
  y: number;
  h: number;
  gold: boolean;
}
/** Ce que le camp dessine d'un défi en cours */
export interface BalloonPlay {
  /** Le ballon à toucher (HOPS.length : le sommet du grand) ; -1 : aucun */
  hop: number;
  lanterns: readonly Lantern[] | null;
  /** Passages franchis, lampions pris ; doré, et son rang dans l'envol */
  caught: number;
  gold?: boolean;
  chain?: number;
}

// ---- Saute-ballons ----

/** Sur un sommet : si près de lui, juste relancé (px, px par pas) */
const TOUCH = 9;
const targets: readonly Top[] = [...STAGES.map((k) => HOPS[k]), CROWN];

export class HopRules implements ThemeRules {
  readonly state = emptyState();
  falls = 0;
  /** Les passages pris ; ils le restent après une chute */
  private passed = 0;
  /** Le prochain ballon à viser */
  private next = 0;
  private up = false;
  private readonly play: BalloonPlay = { hop: 0, lanterns: null, caught: 0 };

  constructor() {
    this.state.balloon = this.play;
    this.look({ key: "th.hop.how" });
  }

  private look(line: ThemeText) {
    const { state, play } = this;
    state.count = [this.passed, targets.length];
    state.line = line;
    play.hop = this.up ? this.next : -1;
    // (au sol : le coussin du dernier passage pris)
    const pad = PADS[Math.min(this.passed, PADS.length - 1)];
    const to = this.next < HOPS.length ? HOPS[this.next] : CROWN;
    const { x, y, top } = this.up ? to : pad;
    state.aim = { x, y, z: top };
  }

  step(s: ThemeSample, elapsed: number): ThemeStep {
    if (!s.airborne) {
      if (this.up) {
        this.up = false;
        this.falls++;
        this.next = this.passed ? STAGES[this.passed - 1] : 0;
        this.look({ key: "th.hop.fell" });
      }
      return {};
    }
    if (!this.up && s.h > LEVEL + 14) {
      this.up = true;
      this.look({ key: "th.hop.line" });
    }
    if (s.vz <= 0) {
      return {};
    }
    const on = (one: Top) =>
      Math.abs(s.h - one.top) < 3 &&
      Math.hypot(s.x - one.x, s.y - one.y) < one.r + TOUCH;
    const hit = on(CROWN) ? HOPS.length : HOPS.findIndex((one) => on(one));
    if (hit < 0 || hit < this.next) {
      return {};
    }
    // (sauter par-dessus un ballon est permis, par-dessus un passage non)
    const goal = STAGES[this.passed] ?? HOPS.length;
    if (hit > goal) {
      return {};
    }
    this.next = hit + 1;
    if (hit < goal) {
      this.look({ key: "th.hop.line" });
      return {};
    }
    this.passed++;
    this.play.caught++;
    this.look({ key: "th.hop.line" });
    if (this.passed < targets.length) {
      return {
        gain: {
          key: "th.gate",
          params: { n: this.passed, total: targets.length },
          points: 0,
        },
      };
    }
    const { falls } = this;
    return {
      done: {
        value: elapsed,
        detail: [
          falls > 0
            ? { key: "th.hop.falls", params: { n: falls } }
            : { key: "th.hop.clean" },
        ],
      },
    };
  }
}

// ---- Le lâcher de lampions ----

export const RELEASE = {
  lanterns: 12,
  /** Un sur quatre est doré */
  goldEvery: 4,
  points: 100,
  gold: 250,
  chain: 3,
  /** Il monte à cette vitesse (px/s), s'éteint si haut */
  rise: 9,
  /** Cueilli, un autre prend sa place, si longtemps après (s) */
  again: 3,
  high: 104,
  grab: 25,
  grabHigh: 18,
} as const;
const KART_MIDDLE = 6;
const wave = (k: number, by: number) => (((k * by) % 1) + 1) % 1;

export class LanternRules implements ThemeRules {
  readonly state = emptyState();
  readonly lanterns: readonly Lantern[];
  private readonly play: BalloonPlay;
  private chain = 0;
  best = 0;
  private turn = 0;

  constructor(private readonly window: number) {
    this.lanterns = Array.from({ length: RELEASE.lanterns }, (_, k) => ({
      x: 0,
      y: 0,
      h: 0,
      gold: k % RELEASE.goldEvery === RELEASE.goldEvery - 1,
    }));
    for (const [k, one] of this.lanterns.entries()) {
      this.put(one, k);
      // (dès le départ : à toutes les hauteurs)
      one.h += RELEASE.high * 0.8 * wave(k, 0.618);
    }
    this.play = { hop: -1, lanterns: this.lanterns, caught: 0 };
    this.state.balloon = this.play;
    this.state.points = 0;
    this.state.line = { key: "th.lanterns.how" };
  }

  /** Devant le bout de son tremplin, là où passe l'envol ; les dorés, plus loin */
  private put(one: Lantern, k: number) {
    const n = ++this.turn;
    const { lip, ux, uy } = RAMPS[k % RAMPS.length];
    const far = one.gold ? 118 + 22 * wave(n, 0.47) : 34 + 74 * wave(n, 0.618);
    const side = (wave(n, 0.755) - 0.5) * (one.gold ? 40 : 28);
    one.x = lip[0] + ux * far - uy * side;
    one.y = lip[1] + uy * far + ux * side;
    one.h = LEVEL + 12;
  }

  step(s: ThemeSample, elapsed: number, dt: number): ThemeStep {
    const { state, lanterns, play } = this;
    if (!s.airborne) {
      this.chain = 0;
    }
    let gain: ThemeStep["gain"];
    for (const [k, one] of lanterns.entries()) {
      one.h += RELEASE.rise * dt;
      if (
        s.airborne &&
        Math.hypot(one.x - s.x, one.y - s.y) < RELEASE.grab &&
        Math.abs(one.h - s.h - KART_MIDDLE) < RELEASE.grabHigh
      ) {
        this.chain++;
        this.best = Math.max(this.best, this.chain);
        play.caught++;
        play.gold = one.gold;
        play.chain = this.chain;
        const times = Math.min(RELEASE.chain, this.chain);
        const points = (one.gold ? RELEASE.gold : RELEASE.points) * times;
        state.points = (state.points ?? 0) + points;
        gain = {
          key: times > 1 ? "th.shards.chain" : "th.shards.got",
          params: { p: points, n: times },
          points,
        };
        this.put(one, k);
        // (rallumé plus tard : il remonte de sous l'herbe)
        one.h -= RELEASE.rise * RELEASE.again;
      } else if (one.h > LEVEL + RELEASE.high) {
        this.put(one, k);
      }
    }
    state.aim = this.ramp(s);
    if (play.caught) {
      state.line = { key: "th.lanterns.line", params: { n: play.caught } };
    }
    if (elapsed < this.window) {
      return gain ? { gain } : {};
    }
    return {
      done: {
        value: state.points ?? 0,
        detail: [
          {
            key: "th.lanterns.done",
            params: { n: play.caught, chain: this.best },
          },
        ],
      },
    };
  }

  private readonly aim = { x: 0, y: 0, z: LEVEL };
  /** Le pied du prochain tremplin, devant lui sur l'anneau */
  private ramp(s: ThemeSample) {
    let best = Infinity;
    for (const { foot, lip, ux, uy } of RAMPS) {
      const ahead = (foot[0] - s.x) * ux + (foot[1] - s.y) * uy;
      const away = Math.hypot(lip[0] - s.x, lip[1] - s.y);
      if (ahead > -20 && away < best) {
        best = away;
        [this.aim.x, this.aim.y] = foot;
      }
    }
    return this.aim;
  }
}
