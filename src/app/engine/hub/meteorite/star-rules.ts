import type { Challenge } from "../challenges/challenge-catalog";
import {
  type ThemeRules,
  type ThemeSample,
  type ThemeStep,
  type ThemeText,
  emptyState,
} from "../challenges/theme-rules";
import { LEVEL, MID, ROCKS } from "./meteorite-layout";

/**
 * Les règles des deux défis du cratère (star-catalog.ts), de la même forme que les défis
 * thématiques : le service des défis les nourrit du kart à chaque image. Pures, sans hasard :
 * essayées dans meteorite.spec.ts avec la vraie conduite.
 */
export function starRules(challenge: Challenge): ThemeRules {
  return challenge.star === "ascent"
    ? new AscentRules(challenge.medals)
    : new ShardRules(challenge.medals, challenge.window);
}

/** Ce que l'hôte dit à la fin, selon la médaille */
const word = (
  game: string,
  medals: readonly number[],
  reached: (goal: number) => boolean
): ThemeText => ({
  key: `th.${game}.word.${medals.filter((goal) => reached(goal)).length}`,
});

// ---- L'ascension ----

/** Sur un rocher : si près de son dessus, si peu hors de son bord (px) */
const ON_TOP = 3;
const ON_EDGE = 4;

/**
 * Les points de passage : un rocher sur deux, le cœur au bout. On saute par-dessus celui du
 * milieu : le double saut, le geste du cratère
 */
export const CHECKPOINTS: readonly number[] = [...ROCKS.keys()].filter(
  (k) => k % 2 === 1
);

export class AscentRules implements ThemeRules {
  readonly state = emptyState();
  falls = 0;
  /** Les points de passage pris ; ils le restent après une chute */
  private passed = 0;
  private up = false;
  private readonly play = { drops: null, caught: 0, rock: CHECKPOINTS[0] };

  constructor(private readonly medals: readonly number[]) {
    this.state.star = this.play;
    this.look({ key: "th.ascent.how" });
  }

  private look(line: ThemeText) {
    const { state, passed, play } = this;
    play.rock = CHECKPOINTS[Math.min(passed, CHECKPOINTS.length - 1)];
    const { x, y, top } = ROCKS[play.rock];
    state.aim = { x, y, z: top };
    state.count = [passed, CHECKPOINTS.length];
    state.line = line;
  }

  step(s: ThemeSample, elapsed: number): ThemeStep {
    if (s.airborne) {
      return {};
    }
    const rock = ROCKS.findIndex(
      ({ x, y, r, top }) =>
        Math.abs(s.h - top) < ON_TOP &&
        Math.hypot(s.x - x, s.y - y) < r + ON_EDGE
    );
    if (rock < 0) {
      if (this.up) {
        this.up = false;
        this.falls++;
        this.look({ key: "th.ascent.fell" });
      }
      return {};
    }
    this.up = true;
    if (rock !== CHECKPOINTS[this.passed]) {
      return {};
    }
    this.passed++;
    this.play.caught++;
    this.look({
      key: "th.ascent.line",
      params: { n: this.passed, total: CHECKPOINTS.length },
    });
    if (this.passed < CHECKPOINTS.length) {
      return {};
    }
    const { falls } = this;
    return {
      done: {
        value: elapsed,
        detail: [
          falls > 0
            ? { key: "th.ascent.falls", params: { n: falls } }
            : { key: "th.ascent.clean" },
          word("ascent", this.medals, (goal) => elapsed <= goal),
        ],
      },
    };
  }
}

// ---- La pluie d'éclats ----

/** Un éclat qui tombe : px de la carte, hauteur, où il s'éteint */
export interface Drop {
  x: number;
  y: number;
  h: number;
  floor: number;
  /** Doré : il tombe sur un rocher, il vaut plus */
  gold: boolean;
}
/** Ce que le cratère dessine d'un défi en cours */
export interface StarPlay {
  drops: readonly Drop[] | null;
  /** Combien d'éclats attrapés, de points de passage pris */
  caught: number;
  /** L'ascension : le rocher où aller */
  rock?: number;
  /** Le dernier éclat attrapé : doré, et son rang dans l'envol (1 : le premier) */
  gold?: boolean;
  chain?: number;
  /** Combien d'éclats se sont brisés au sol tout près */
  broken?: number;
}

export const RAIN = {
  drops: 9,
  /** Un sur trois est doré */
  goldEvery: 3,
  points: 100,
  gold: 250,
  /** Attrapés dans le même envol : le deuxième compte double, le troisième triple… */
  chain: 3,
  /** Il apparaît si haut au-dessus de son sol, tombe à cette vitesse (px, px/s) */
  high: 118,
  fall: 11,
  /** On l'attrape d'aussi loin, d'aussi haut ou bas (px, du milieu du kart) */
  grab: 28,
  grabHigh: 17,
} as const;
const KART_MIDDLE = 6;
/** Hors des rochers, devant le kart : ces rayons autour de la météorite */
const LANES = [244, 268, 254, 278, 238, 262] as const;
/** Les dorés : au-dessus des premiers rochers de la spirale, où l'on monte vite */
const GOLD_ROCKS = 5;
/** Deux éclats ne tombent pas si près l'un de l'autre (px) */
const APART = 48;
const wave = (k: number, by: number) => (((k * by) % 1) + 1) % 1;

/** Un éclat qui se brise s'entend d'aussi loin (px) */
const BREAK_HEARD = 240;

export class ShardRules implements ThemeRules {
  readonly state = emptyState();
  readonly drops: readonly Drop[];
  private readonly play: StarPlay & { broken: number };
  private chain = 0;
  best = 0;
  private turn = 0;
  private ready = false;

  constructor(
    private readonly medals: readonly number[],
    private readonly window: number
  ) {
    this.drops = Array.from({ length: RAIN.drops }, (_, k) => ({
      x: 0,
      y: 0,
      h: 0,
      floor: 0,
      gold: k % RAIN.goldEvery === RAIN.goldEvery - 1,
    }));
    this.play = {
      drops: this.drops,
      caught: 0,
      gold: false,
      chain: 0,
      broken: 0,
    };
    this.state.star = this.play;
    this.state.points = 0;
    this.state.line = { key: "th.shards.how" };
  }

  /** Une nouvelle place, vers le kart ; jamais deux fois la même suite */
  private put(drop: Drop, kartX: number, kartY: number) {
    const here = Math.atan2(kartY - MID.y, kartX - MID.x);
    for (let tries = 0; tries < 8; tries++) {
      const n = ++this.turn;
      if (drop.gold) {
        const rock = ROCKS[n % GOLD_ROCKS];
        const a = n * 2.4;
        drop.x = rock.x + Math.cos(a) * rock.r * 0.45;
        drop.y = rock.y + Math.sin(a) * rock.r * 0.45;
        drop.floor = rock.top;
      } else {
        const a = here + (wave(n, 0.618) - 0.5) * 2.4;
        const r = LANES[n % LANES.length];
        drop.x = MID.x + Math.cos(a) * r;
        drop.y = MID.y + Math.sin(a) * r;
        drop.floor = LEVEL;
      }
      if (
        this.drops.every(
          (one) =>
            one === drop || Math.hypot(one.x - drop.x, one.y - drop.y) > APART
        )
      ) {
        break;
      }
    }
    drop.h = drop.floor + RAIN.high;
  }

  step(s: ThemeSample, elapsed: number, dt: number): ThemeStep {
    const { state, drops, play } = this;
    if (!this.ready) {
      this.ready = true;
      for (const [k, drop] of drops.entries()) {
        this.put(drop, s.x, s.y);
        // (dès le départ : à toutes les hauteurs)
        drop.h -= RAIN.high * 0.75 * wave(k, 0.618);
      }
    }
    if (!s.airborne) {
      this.chain = 0;
    }
    let gain: ThemeStep["gain"];
    let near = Infinity;
    state.aim = null;
    for (const drop of drops) {
      drop.h -= RAIN.fall * dt;
      const away = Math.hypot(drop.x - s.x, drop.y - s.y);
      if (
        s.airborne &&
        away < RAIN.grab &&
        Math.abs(drop.h - s.h - KART_MIDDLE) < RAIN.grabHigh
      ) {
        this.chain++;
        this.best = Math.max(this.best, this.chain);
        play.caught++;
        play.gold = drop.gold;
        play.chain = this.chain;
        const times = Math.min(RAIN.chain, this.chain);
        const points = (drop.gold ? RAIN.gold : RAIN.points) * times;
        state.points = (state.points ?? 0) + points;
        gain = {
          key: times > 1 ? "th.shards.chain" : "th.shards.got",
          params: { p: points, n: times },
          points,
        };
        this.put(drop, s.x, s.y);
        continue;
      }
      if (drop.h < drop.floor) {
        play.broken += away < BREAK_HEARD ? 1 : 0;
        this.put(drop, s.x, s.y);
        continue;
      }
      if (away < near) {
        near = away;
        state.aim = { x: drop.x, y: drop.y, z: drop.h };
      }
    }
    state.line = play.caught
      ? { key: "th.shards.line", params: { n: play.caught } }
      : { key: "th.shards.how" };
    if (elapsed < this.window) {
      return gain ? { gain } : {};
    }
    const points = state.points ?? 0;
    return {
      done: {
        value: points,
        detail: [
          {
            key: "th.shards.done",
            params: { n: play.caught, chain: this.best },
          },
          word("shards", this.medals, (goal) => points >= goal),
        ],
      },
    };
  }
}
