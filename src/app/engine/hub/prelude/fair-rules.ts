import {
  KART_TOP,
  RoutePath,
  type ThemeRules,
  type ThemeSample,
  type ThemeStep,
  type ThemeText,
  emptyState,
} from "../challenges/theme-rules";
import { onBoostPad, type BoostPad } from "../hub-boost";
import { StartGauge, type StartResult } from "../../race/start-gauge";
import {
  DRAFT_FAR,
  DRAFT_MIN_SPEED,
  DRAFT_NEAR,
  DRAFT_TICKS,
  DRAFT_WIDE,
} from "../../race/slipstream";
import { CROSSES, START_LANE, type FairRun } from "./fair-catalog";
import { FAIR_LAP, FAIR_PADS } from "./fair-race";

/**
 * Les épreuves de la kermesse qui se jouent en roulant (fair-catalog.ts), de la même
 * forme que les défis thématiques (theme-rules.ts) : le service des défis les nourrit du
 * kart à chaque image. Pures : fair-rules.spec.ts.
 *
 * Chacune apprend un geste : sa ligne d'aide (`line`) dit quoi faire maintenant, puis ce
 * qui a manqué. Le tampon (`learned`) vient dès que le geste est réussi une fois.
 */

export function fairRules(run: FairRun): ThemeRules {
  switch (run) {
    case "start":
      return new StartRules();
    case "carpet":
      return new CarpetRules();
    case "treasure":
      return new TreasureRules();
  }
}

// ---- Les Feux de Rustine : le départ turbo ----

export const STARTS = 3;
export const START_POINTS: Readonly<Record<StartResult, number>> = {
  turbo: 100,
  good: 50,
  normal: 10,
  stall: 0,
};
/** Avant les feux, leur compte à rebours, puis le kart lancé (s) */
const READY = 1.4;
const COUNT = 3;
const ROLL = 2.6;

/** Trois départs : la vraie jauge des courses, le kart ramené sur sa ligne entre deux */
export class StartRules implements ThemeRules {
  readonly state = emptyState();
  /** Les départs donnés */
  readonly results: StartResult[] = [];
  private gauge = new StartGauge();
  private clock = 0;

  constructor() {
    this.state.points = 0;
    this.ready({ key: "fair.start.how" });
  }

  private ready(line: ThemeText) {
    const { state } = this;
    this.gauge = new StartGauge();
    this.clock = 0;
    state.hold = true;
    state.gauge = null;
    state.lights = null;
    state.line = line;
    state.count = [this.results.length + 1, STARTS];
  }

  step(s: ThemeSample, _elapsed: number, dt: number): ThemeStep {
    const { state, gauge } = this;
    this.clock += dt;
    const go = READY + COUNT;
    const ms = this.clock * 1000;
    if (this.clock < READY) {
      return {};
    }
    if (this.clock < go) {
      gauge.step(!!s.throttle, dt * 1000);
      state.lights = Math.ceil(go - this.clock);
      state.gauge = gauge.hud(ms, true);
      return {};
    }
    const result = gauge.resolve(ms);
    state.gauge = gauge.hud(ms, false);
    if (result) {
      const points = START_POINTS[result];
      this.results.push(result);
      state.hold = false;
      state.lights = 0;
      state.points = (state.points ?? 0) + points;
      state.line = { key: `fair.start.${result}` };
      return {
        start: result,
        gain: { key: "fair.points", params: { n: points }, points },
      };
    }
    if (this.clock < go + ROLL) {
      return {};
    }
    const last = this.results.at(-1)!;
    if (this.results.length < STARTS) {
      this.ready({ key: `fair.start.${last}` });
      return { again: true };
    }
    const learned = this.results.some((r) => r === "turbo" || r === "good");
    return {
      done: {
        value: state.points,
        learned,
        detail: [
          learned
            ? {
                key: "fair.start.done",
                params: { n: this.results.filter((r) => r === "turbo").length },
              }
            : { key: "fair.start.how" },
        ],
      },
    };
  }
}

// ---- Le Tapis volant : l'aspiration et les planches ----

export const CARPET = {
  laps: 2,
  // (les planches valent plus : suivre le lièvre sans les prendre donne l'argent au mieux)
  pad: 100,
  draft: 50,
  /** Le lièvre se laisse suivre à cette distance (px) */
  gap: 42,
  /** Sa vitesse : jamais sous ce minimum, jamais au-delà (px/s) */
  slow: 70,
  fast: KART_TOP * 1.55,
  /** Ce qu'il gagne ou perd par px d'écart (px/s) */
  pull: 2.2,
  /** Au-delà, l'épreuve s'arrête (s) */
  window: 120,
} as const;

/**
 * Deux tours de la piste derrière un lièvre : rester dans son sillage donne un coup
 * d'accélérateur, chaque planche aussi. Le lièvre règle son allure sur le kart : il ne
 * s'échappe pas, il ne gêne pas.
 */
export class CarpetRules implements ThemeRules {
  readonly state = emptyState();
  readonly path: RoutePath;
  drafts = 0;
  pads = 0;
  /** Où en sont le kart et son lièvre (px le long du tracé) */
  private at = 0;
  hare: number = CARPET.gap + 20;
  private pace = 0;
  private ticks = 0;
  private on = -1;

  constructor(
    lap: readonly (readonly [number, number])[] = FAIR_LAP,
    private readonly boards: readonly BoostPad[] = FAIR_PADS
  ) {
    const line = [...lap];
    for (let k = 1; k < CARPET.laps; k++) {
      line.push(...lap.slice(1));
    }
    this.path = new RoutePath(line);
    this.state.points = 0;
    this.state.rival = this.path.at(this.hare);
    this.state.line = { key: "fair.carpet.how" };
    this.state.count = [1, CARPET.laps];
  }

  step(s: ThemeSample, elapsed: number, dt: number): ThemeStep {
    const { state, path } = this;
    const before = this.at;
    this.at = Math.max(before, path.progress(s.x, s.y, before, 260));
    // (son allure : celle du kart, corrigée de l'écart, lissée)
    const mine = s.speed * 60;
    const want = mine + (CARPET.gap - (this.hare - this.at)) * CARPET.pull;
    const next = Math.min(CARPET.fast, Math.max(CARPET.slow, want));
    this.pace += (next - this.pace) * Math.min(1, dt * 5);
    this.hare = Math.min(path.length, this.hare + this.pace * dt);
    const pose = path.at(this.hare);
    state.rival = pose;
    state.aim = pose;
    const lap = path.length / CARPET.laps;
    state.count = [
      Math.min(CARPET.laps, Math.floor(this.at / lap) + 1),
      CARPET.laps,
    ];

    const pad = this.boards.findIndex((one) => onBoostPad(one, s.x, s.y));
    const fresh = pad >= 0 && pad !== this.on && !s.airborne;
    this.on = pad;
    const drafted = this.draft(s, pose, dt);
    state.draft = Math.round((this.ticks / DRAFT_TICKS) * 20) / 20;
    this.pads += fresh ? 1 : 0;
    this.drafts += drafted ? 1 : 0;
    state.points = this.pads * CARPET.pad + this.drafts * CARPET.draft;
    state.line = {
      key: this.drafts
        ? this.pads
          ? "fair.carpet.more"
          : "fair.carpet.pads"
        : "fair.carpet.how",
    };

    if (this.at >= path.length - 40 || elapsed > CARPET.window) {
      const learned = this.pads > 0 && this.drafts > 0;
      return {
        drafted,
        done: {
          value: state.points,
          learned,
          detail: [
            {
              key: "fair.carpet.done",
              params: { pads: this.pads, drafts: this.drafts },
            },
            ...(learned
              ? []
              : [
                  { key: this.drafts ? "fair.carpet.pads" : "fair.carpet.how" },
                ]),
          ],
        },
      };
    }
    const points = (fresh ? CARPET.pad : 0) + (drafted ? CARPET.draft : 0);
    return points
      ? {
          drafted,
          gain: {
            key: drafted ? "fair.carpet.draft" : "fair.carpet.pad",
            params: { n: points },
            points,
          },
        }
      : {};
  }

  /** Dans le sillage du lièvre (les cotes des courses) ; vrai : la jauge pleine */
  private draft(s: ThemeSample, hare: { x: number; y: number }, dt: number) {
    const a = s.angle ?? 0;
    const [dx, dy] = [hare.x - s.x, hare.y - s.y];
    const ahead = dx * Math.sin(a) + dy * Math.cos(a);
    const side = Math.abs(dx * Math.cos(a) - dy * Math.sin(a));
    const behind =
      s.speed * 60 > KART_TOP * DRAFT_MIN_SPEED &&
      ahead > DRAFT_NEAR &&
      ahead < DRAFT_FAR &&
      side < DRAFT_WIDE;
    this.ticks = Math.max(0, this.ticks + (behind ? 60 : -120) * dt);
    if (this.ticks < DRAFT_TICKS) {
      return false;
    }
    this.ticks = 0;
    return true;
  }
}

// ---- La Chasse au trésor : la carte ----

/** Une croix trouvée à moins de (px) */
export const CROSS_REACH = 30;

/**
 * Trois croix rouges, dans l'ordre qu'on veut, marquées sur la carte et nulle part
 * ailleurs. Chacune présente un coin du jeu : les défis, les quêtes, le garage
 */
export class TreasureRules implements ThemeRules {
  readonly state = emptyState();
  private readonly found: number[] = [];

  constructor(private readonly crosses = CROSSES) {
    this.state.line = { key: "fair.treasure.how" };
    this.state.count = [0, crosses.length];
    this.state.taken = this.found;
  }

  step(s: ThemeSample, elapsed: number): ThemeStep {
    const { state, found, crosses } = this;
    const k = crosses.findIndex(
      ([x, y], i) =>
        !found.includes(i) && Math.hypot(x - s.x, y - s.y) < CROSS_REACH
    );
    if (k < 0) {
      return {};
    }
    found.push(k);
    const n = found.length;
    state.count = [n, crosses.length];
    state.line = { key: `fair.treasure.${n}` };
    if (n === crosses.length) {
      return {
        done: {
          value: Math.round(elapsed * 10) / 10,
          learned: true,
          detail: [{ key: "fair.treasure.3" }],
        },
      };
    }
    return {
      gain: {
        key: "fair.treasure.cross",
        params: { n, total: crosses.length },
        points: 0,
      },
    };
  }
}

/** La ligne de départ des Feux (le kart y est ramené) */
export const startLine = () => START_LANE;
