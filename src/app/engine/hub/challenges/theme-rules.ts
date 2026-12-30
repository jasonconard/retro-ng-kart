import { TrialCourse, forwardOf, rotationOf } from "./challenge-courses";
import { TrialProgress } from "./challenge-rules";
import type { ThemeItem, ThemePad, ThemeRing } from "./theme-courses";
import type { PowerAim } from "../../models/power";
import type { AirPlay } from "../airport/air-rules";
import type { BalloonPlay } from "../balloons/balloon-rules";
import type { BayouPlay } from "../bayou/bayou-rules";
import type { StarPlay } from "../meteorite/star-rules";
import type { ExamView } from "../school/exam-rules";
import type { StartHud, StartResult } from "../../race/start-gauge";

/**
 * Les règles des défis THÉMATIQUES (theme-courses.ts), sans le jeu autour : le
 * service des défis (challenge.service.ts) les nourrit du kart à chaque image et lit
 * ce qu'elles disent (`ThemeState`) pour le HUD, l'île (le rival, le front, les objets
 * pris) et la fin. Une classe par famille, toutes de la même forme (`ThemeRules`).
 *
 * Les textes : des clés (i18n fr.ts / en.ts, « th.… ») et leurs valeurs, le service
 * les traduit.
 */

/** Ce que les règles lisent du kart à une image */
export interface ThemeSample {
  x: number;
  y: number;
  /** Sa hauteur (px) */
  h: number;
  /** Sa vitesse (px par pas de physique, 60 par seconde) */
  speed: number;
  airborne: boolean;
  /** Sa vitesse verticale (px par pas ; < 0 : il tombe) */
  vz: number;
  /** Ses chocs contre un mur, un arbre, un rocher depuis le départ (Racer.wallHits) */
  wallHits: number;
  /**
   * L'école des armes (étape 3) : le sens du kart (rad : il va vers (sin, cos)), en
   * dérapage, la touche d'objet tenue, Bas tenu, la visée d'un doigt glissé sur le
   * bouton d'objet ou du stick droit (null : aucune, les touches visent)
   */
  angle?: number;
  drifting?: boolean;
  fire?: boolean;
  back?: boolean;
  aim?: PowerAim | null;
  /** Les Feux de Rustine : l'accélérateur tenu */
  throttle?: boolean;
}

/** Un kart (le rival, le fuyard) où il est : x, y, son cap (degrés du kart) */
export interface ThemePose {
  x: number;
  y: number;
  rotation: number;
}

/** Une ligne de texte : sa clé, ses valeurs */
export interface ThemeText {
  key: string;
  params?: Record<string, string | number>;
}

export interface ThemeState {
  /** Le chiffre du HUD : des points, ou rien (le temps : celui du service) */
  points: number | null;
  /** Où aller (la flèche du HUD, la flèche dorée sur l'île) */
  aim: { x: number; y: number; z?: number } | null;
  /** Le rival ou le fuyard sur l'île */
  rival: ThemePose | null;
  /** Le front d'une fuite : où il en est sur le tracé (px), null : aucun */
  front: number | null;
  /** La ligne sous le chiffre (« Le champion : 1,2 s devant ») */
  line: ThemeText | null;
  /** n sur total (anneaux, cibles, objets ; chocs d'une livraison) */
  count: [number, number] | null;
  /** Le danger (0 loin, 1 sur toi) : le front, le fuyard qui s'échappe, la casse */
  danger: number;
  /** Les anneaux passés, les objets pris, les cibles faites (leurs indices) */
  taken: readonly number[];
  /** La cible ou l'anneau à faire maintenant (-1 : aucun) */
  next: number;
  /** Un examen de l'école des armes : ses cibles, ses tirs (le dessin), absent : aucun */
  exam?: ExamView;
  /** La kermesse (prelude/fair-rules.ts) : le kart retenu sur sa ligne */
  hold?: boolean;
  /** La jauge de départ, son compte à rebours (0 : « GO ! », null : aucun) */
  gauge?: StartHud | null;
  lights?: number | null;
  /** La part de l'aspiration (0..1) */
  draft?: number;
  /** Un défi du cratère (meteorite/star-rules.ts) : ce qui tombe, ce qui est attrapé */
  star?: StarPlay;
  /** Un défi de l'aéroport (airport/air-rules.ts) : son avion, ses valises, ses sauts */
  air?: AirPlay;
  /** Un défi des montgolfières (balloons/balloon-rules.ts) */
  balloon?: BalloonPlay;
  /** Un défi du bayou (bayou/bayou-rules.ts) */
  bayou?: BayouPlay;
}

/** Une image : un gain à montrer, ou la fin (sa valeur : null raté ; son détail) */
export interface ThemeStep {
  gain?: ThemeText & { points: number };
  /** Le kart touché (un tir de tourelle, un poursuivant) : il part en tête-à-queue */
  hit?: boolean;
  /** La kermesse : un départ donné, une aspiration réussie, le kart ramené au départ */
  start?: StartResult;
  drafted?: boolean;
  again?: boolean;
  /** (`learned` : le geste compris, une attraction de la kermesse) */
  done?: { value: number | null; detail: ThemeText[]; learned?: boolean };
}

export interface ThemeRules {
  state: ThemeState;
  /** Une image : `elapsed` secondes depuis le départ, `dt` depuis la dernière */
  step(s: ThemeSample, elapsed: number, dt: number): ThemeStep;
}

// ---- Le tracé et ceux qui le suivent ----

/**
 * Le kart en ligne droite, à fond (px par seconde) : en 200cc (la cylindrée de l'île,
 * rules.ts ROAM_CLASS), ~2,65 px par pas (driver.service.ts getCarMaxSpeed), 60 pas par
 * seconde
 */
export const KART_TOP = 158;
/** L'accélération et le freinage d'un kart qui suit le tracé (px/s²) : mesurés */
const PATH_ACCEL = 110;
const PATH_BRAKE = 200;

/**
 * Un tracé (les points d'un contre-la-montre, ~64 px d'écart) : sa longueur, le point
 * à une distance, la distance d'un point (le plus proche, près d'une distance donnée),
 * la vitesse d'un kart qui le suit (ralenti dans les virages)
 */
export class RoutePath {
  readonly cum: number[] = [0];
  readonly length: number;

  /**
   * `grip` : le sol à chaque point (island.ground : 1 la route, 0,84 le sable, 0,78 le
   * marais) — le kart y va moins vite, le rival et le front aussi (essai Chrome
   * 2026-12-22 : le fuyard s'éloignait dans les dunes) ; absent : 1 partout
   */
  constructor(
    readonly points: readonly (readonly [number, number])[],
    readonly grip: readonly number[] = []
  ) {
    for (let i = 1; i < points.length; i++) {
      this.cum.push(
        this.cum[i - 1] +
          Math.hypot(
            points[i][0] - points[i - 1][0],
            points[i][1] - points[i - 1][1]
          )
      );
    }
    this.length = this.cum.at(-1) ?? 0;
  }

  /** Le point à `s` px du départ, le cap là */
  at(s: number): ThemePose {
    const points = this.points;
    if (points.length < 2) {
      return { x: points[0]?.[0] ?? 0, y: points[0]?.[1] ?? 0, rotation: 0 };
    }
    const d = Math.max(0, Math.min(this.length, s));
    let i = 1;
    while (i < points.length - 1 && this.cum[i] < d) {
      i++;
    }
    const [ax, ay] = points[i - 1];
    const [bx, by] = points[i];
    const span = this.cum[i] - this.cum[i - 1] || 1;
    const t = (d - this.cum[i - 1]) / span;
    return {
      x: ax + (bx - ax) * t,
      y: ay + (by - ay) * t,
      rotation: rotationOf(bx - ax, by - ay),
    };
  }

  /**
   * La distance le long du tracé du point le plus proche de (x, y), cherché à moins de
   * `window` px de `hint` (le kart ne saute pas d'un bout à l'autre)
   */
  progress(x: number, y: number, hint = 0, window = 600): number {
    let best = hint;
    let near = Infinity;
    const points = this.points;
    for (let i = 1; i < points.length; i++) {
      if (this.cum[i] < hint - window || this.cum[i - 1] > hint + window) {
        continue;
      }
      const [ax, ay] = points[i - 1];
      const [bx, by] = points[i];
      const dx = bx - ax;
      const dy = by - ay;
      const l2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
      const d = Math.hypot(ax + dx * t - x, ay + dy * t - y);
      if (d < near) {
        near = d;
        best = this.cum[i - 1] + Math.sqrt(l2) * t;
      }
    }
    return best;
  }

  /**
   * Les vitesses (px/s) d'un kart qui le suit à `top` en ligne droite : ralenti selon
   * le virage à chaque point (l'angle sur ±2 points), puis lissé (il freine avant le
   * virage, réaccélère après)
   */
  speeds(top: number): number[] {
    const points = this.points;
    const n = points.length;
    const v = Array.from({ length: n }, (_, i) => {
      const a = points[Math.max(0, i - 2)];
      const b = points[i];
      const c = points[Math.min(n - 1, i + 2)];
      const h1 = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const h2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
      let turn = Math.abs(h2 - h1);
      if (turn > Math.PI) {
        turn = 2 * Math.PI - turn;
      }
      return top * Math.max(0.55, 1 - 0.6 * turn) * this.gripAtPoint(i);
    });
    // (au départ arrêté)
    v[0] = Math.min(v[0], 20);
    for (let i = 1; i < n; i++) {
      const ds = this.cum[i] - this.cum[i - 1];
      v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * PATH_ACCEL * ds));
    }
    for (let i = n - 2; i >= 0; i--) {
      const ds = this.cum[i + 1] - this.cum[i];
      v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * PATH_BRAKE * ds));
    }
    return v;
  }

  /** Les mêmes vitesses, étirées pour qu'il arrive au bout en `seconds` s */
  speedsIn(seconds: number): number[] {
    const speeds = this.speeds(KART_TOP);
    const k = this.timeOf(speeds) / Math.max(1, seconds);
    return speeds.map((v) => v * k);
  }

  /** Le sol au point i (1 sans donnée) */
  gripAtPoint(i: number): number {
    return this.grip[i] ?? 1;
  }

  /** Le sol à `s` px du départ */
  gripAt(s: number): number {
    if (this.grip.length === 0) {
      return 1;
    }
    let i = 1;
    while (i < this.cum.length - 1 && this.cum[i] < s) {
      i++;
    }
    return s - this.cum[i - 1] < this.cum[i] - s
      ? this.gripAtPoint(i - 1)
      : this.gripAtPoint(i);
  }

  /** Le temps (s) pour aller de `from` px au bout à ces vitesses */
  timeOf(speeds: readonly number[], from = 0): number {
    let time = 0;
    for (let i = 1; i < this.points.length; i++) {
      const a = Math.max(from, this.cum[i - 1]);
      const b = this.cum[i];
      if (b <= a) {
        continue;
      }
      const v = Math.max(5, (speeds[i - 1] + speeds[i]) / 2);
      time += (b - a) / v;
    }
    return time;
  }
}

/** Un kart (le rival, le fuyard) qui suit un tracé à ses vitesses */
export class PathKart {
  s: number;

  constructor(
    readonly path: RoutePath,
    readonly speeds: readonly number[],
    from = 0
  ) {
    this.s = from;
  }

  get done(): boolean {
    return this.s >= this.path.length - 1;
  }

  /** La vitesse là où il est (px/s) */
  speed(): number {
    const cum = this.path.cum;
    let i = 1;
    while (i < cum.length - 1 && cum[i] < this.s) {
      i++;
    }
    const span = cum[i] - cum[i - 1] || 1;
    const t = Math.max(0, Math.min(1, (this.s - cum[i - 1]) / span));
    return Math.max(
      5,
      this.speeds[i - 1] + (this.speeds[i] - this.speeds[i - 1]) * t
    );
  }

  advance(dt: number) {
    this.s = Math.min(this.path.length, this.s + this.speed() * dt);
  }

  pose(): ThemePose {
    return this.path.at(this.s);
  }
}

export const emptyState = (): ThemeState => ({
  points: null,
  aim: null,
  rival: null,
  front: null,
  line: null,
  count: null,
  danger: 0,
  taken: [],
  next: -1,
});

const tenth = (n: number) => Math.round(n * 10) / 10;

// ---- Le duel ----

/**
 * Le champion : son temps, tant de fois celui d'une conduite propre (challenge-catalog.ts
 * referenceOf ; divisé par son `pace`). Il se bat avec une petite faute, pas deux
 */
export const DUEL = { time: 1.15, giveUp: 20 };
/**
 * Le champion part à côté du kart (px, à droite du tracé), pas dedans, et rejoint le
 * tracé en tant de px
 */
export const DUEL_GRID = { aside: 13, merge: 340 };

/**
 * Le duel contre le champion de la zone : le tracé et ses portes comme un
 * contre-la-montre (TrialProgress), le champion qui le suit à ses vitesses (PathKart).
 * La valeur : ton temps moins le sien (s ; négatif : gagné). Abandonné si tu
 * n'arrives pas DUEL.giveUp s après lui.
 */
export class DuelRules implements ThemeRules {
  readonly state = emptyState();
  readonly path: RoutePath;
  readonly rival: PathKart;
  readonly rivalTime: number;
  private readonly trial: TrialProgress;
  private kartS = 0;

  constructor(
    readonly route: TrialCourse,
    readonly pace = 1,
    grip: readonly number[] = [],
    reference?: number
  ) {
    this.path = new RoutePath(route.path, grip);
    const speeds = this.path.speedsIn(
      ((reference ?? this.path.timeOf(this.path.speeds(KART_TOP))) *
        DUEL.time) /
        pace
    );
    this.rival = new PathKart(this.path, speeds);
    this.rivalTime = this.path.timeOf(speeds);
    this.trial = new TrialProgress(route);
    // (sur la ligne dès le décompte)
    this.state.rival = this.pose();
  }

  /** Le champion où il est : sur le tracé, à côté du kart au départ (DUEL_GRID) */
  private pose(): ThemePose {
    const at = this.rival.pose();
    const left = 1 - this.rival.s / DUEL_GRID.merge;
    if (left <= 0) {
      return at;
    }
    const aside = DUEL_GRID.aside * left * left * (3 - 2 * left);
    const [fx, fy] = forwardOf(at.rotation);
    return {
      x: at.x - fy * aside,
      y: at.y + fx * aside,
      rotation: at.rotation,
    };
  }

  step(s: ThemeSample, elapsed: number, dt: number): ThemeStep {
    this.rival.advance(dt);
    this.kartS = this.path.progress(s.x, s.y, this.kartS);
    const passed = this.trial.step(s.x, s.y);
    const state = this.state;
    state.rival = this.pose();
    state.aim = this.trial.aim;
    state.count = [this.trial.next, this.route.gates.length];
    // (devant ou derrière : l'écart le long du tracé, en secondes à son allure)
    const gap = (this.rival.s - this.kartS) / Math.max(30, this.rival.speed());
    state.line = this.rival.done
      ? { key: "th.duel.rivalIn", params: { s: tenth(this.rivalTime) } }
      : {
          key: gap > 0 ? "th.duel.ahead" : "th.duel.behind",
          params: { s: tenth(Math.abs(gap)) },
        };
    state.danger = Math.max(0, Math.min(1, gap / 4));
    if (passed === "finish") {
      const value = tenth(elapsed - this.rivalTime);
      return {
        done: {
          value,
          detail: [
            {
              key: value <= 0 ? "th.duel.won" : "th.duel.lost",
              params: { s: tenth(Math.abs(value)) },
            },
          ],
        },
      };
    }
    if (elapsed > this.rivalTime + DUEL.giveUp) {
      return { done: { value: null, detail: [{ key: "th.duel.tooLate" }] } };
    }
    if (passed === "gate") {
      return {
        gain: {
          key: "th.gate",
          params: { n: this.trial.next, total: this.route.gates.length },
          points: 0,
        },
      };
    }
    return {};
  }
}

// ---- La poursuite ----

/**
 * Le fuyard : son avance au départ (px le long du tracé), son temps pour tout le tracé
 * (tant de fois celui d'une conduite propre, divisé par son `pace`), la distance à
 * laquelle on l'attrape (px). Le temps vient de la vraie conduite, pas de la vitesse de
 * pointe : dans les dunes, un fuyard compté sur elle s'éloignait (Chrome, 2026-12-22)
 */
export const CHASE = {
  lead: 520,
  time: 1.42,
  catch: 24,
  // (2026-12-29 : on ne le voyait pas au départ ; il part de là, bien en vue, et prend
  // son avance en autant de secondes)
  shown: 95,
  dash: 3.5,
};

/**
 * La poursuite : un fuyard part devant toi sur le tracé ; le rattraper (à moins de
 * CHASE.catch px) avant qu'il arrive au bout. La valeur : le temps qu'il t'a fallu.
 */
export class ChaseRules implements ThemeRules {
  readonly state = emptyState();
  readonly path: RoutePath;
  readonly thief: PathKart;
  /** Le temps (s) qu'il met à arriver au bout : au-delà, raté */
  readonly escapeTime: number;

  constructor(
    readonly route: TrialCourse,
    readonly pace = 1,
    grip: readonly number[] = [],
    reference?: number
  ) {
    this.path = new RoutePath(route.path, grip);
    const speeds = this.path.speedsIn(
      ((reference ?? this.path.timeOf(this.path.speeds(KART_TOP))) *
        CHASE.time) /
        pace
    );
    const lead = Math.min(CHASE.lead, this.path.length / 4);
    this.thief = new PathKart(this.path, speeds, lead);
    this.escapeTime = this.path.timeOf(speeds, lead);
  }

  step(s: ThemeSample, elapsed: number, dt: number): ThemeStep {
    this.thief.advance(dt);
    const k = Math.min(1, elapsed / CHASE.dash);
    const from = Math.min(CHASE.shown, this.thief.s);
    const pose = this.path.at(
      // (d'un coup : un départ turbo ne le cueille pas)
      from + (this.thief.s - from) * k * (2 - k)
    );
    const state = this.state;
    state.rival = pose;
    state.aim = { x: pose.x, y: pose.y };
    const d = Math.hypot(pose.x - s.x, pose.y - s.y);
    state.line = { key: "th.chase.away", params: { m: Math.round(d / 8) } };
    state.danger = Math.min(1, this.thief.s / this.path.length);
    if (d <= CHASE.catch) {
      return {
        done: {
          value: tenth(elapsed),
          detail: [{ key: "th.chase.caught", params: { s: tenth(elapsed) } }],
        },
      };
    }
    if (this.thief.done) {
      return { done: { value: null, detail: [{ key: "th.chase.escaped" }] } };
    }
    return {};
  }
}

// ---- La fuite ----

/**
 * Le front d'une fuite : son retard au départ (px derrière toi sur le tracé), son temps
 * pour arriver à l'abri (tant de fois celui d'une conduite propre) ; il accélère
 * (`rise`, pendant `ramp` s)
 */
export const ESCAPE = { behind: 420, time: 1.55, rise: 0.25, ramp: 14 };
/** La flèche d'une fuite : le point du tracé à cette distance devant le kart (px) */
export const ESCAPE_LOOK = 340;

/**
 * La fuite : un danger (avalanche, coulée, marée) avance derrière toi le long du
 * tracé ; arriver au bout (l'abri) avant qu'il te rattrape. La valeur : ton temps.
 */
export class EscapeRules implements ThemeRules {
  readonly state = emptyState();
  readonly path: RoutePath;
  /** Où en est le front (px le long du tracé) */
  front: number;
  /** Le temps (s) que met le front à arriver au bout, son allure de départ (px/s) */
  readonly frontTime: number;
  private pace: number;
  private kartS = 0;
  private readonly finish: TrialProgress;

  constructor(
    readonly route: TrialCourse,
    grip: readonly number[] = [],
    reference?: number
  ) {
    this.path = new RoutePath(route.path, grip);
    this.front = -ESCAPE.behind;
    const goal =
      (reference ?? this.path.timeOf(this.path.speeds(KART_TOP))) * ESCAPE.time;
    // (son allure : celle qui l'amène à l'abri à ce temps, cherchée en quelques essais)
    this.pace = (this.path.length + ESCAPE.behind) / goal;
    for (let k = 0; k < 6; k++) {
      this.pace *= this.arrival() / goal;
    }
    this.frontTime = tenth(this.arrival());
    this.finish = new TrialProgress({ ...route, gates: [] });
  }

  /** L'allure du front (px/s) au bout de `t` s, sur le sol où il est */
  private speed(t: number, s: number): number {
    return (
      this.pace *
      (1 + ESCAPE.rise * Math.min(1, t / ESCAPE.ramp)) *
      this.path.gripAt(s)
    );
  }

  /** Le temps (s) du front jusqu'à l'abri (intégré à pas d'un dixième) */
  private arrival(): number {
    let s = -ESCAPE.behind;
    let t = 0;
    while (s < this.path.length && t < 600) {
      const v = this.speed(t, s);
      const step = Math.min(0.1, (this.path.length - s) / v);
      s += v * step + 1e-6;
      t += step;
    }
    return t;
  }

  step(s: ThemeSample, elapsed: number, dt: number): ThemeStep {
    this.front += this.speed(elapsed, this.front) * dt;
    this.kartS = this.path.progress(s.x, s.y, this.kartS);
    const state = this.state;
    state.front = this.front;
    // (la flèche : le tracé un peu devant toi, pas l'abri en ligne droite — essai
    // Chrome de la coulée : le tracé fait un grand détour, le front est compté sur lui,
    // et droit vers l'abri on se faisait rattraper sans avoir rien vu venir)
    const ahead = this.path.at(
      Math.min(this.path.length, this.kartS + ESCAPE_LOOK)
    );
    state.aim =
      this.path.length - this.kartS < ESCAPE_LOOK
        ? { x: this.route.finish.x, y: this.route.finish.y }
        : { x: ahead.x, y: ahead.y };
    const gap = this.kartS - this.front;
    state.line = {
      key: "th.escape.gap",
      params: { m: Math.max(0, Math.round(gap / 8)) },
    };
    state.danger = Math.max(0, Math.min(1, 1 - gap / 700));
    if (this.finish.step(s.x, s.y) === "finish") {
      return {
        done: {
          value: tenth(elapsed),
          detail: [
            { key: "th.escape.safe", params: { m: Math.round(gap / 8) } },
          ],
        },
      };
    }
    if (gap <= 0) {
      return { done: { value: null, detail: [{ key: "th.escape.caught" }] } };
    }
    return {};
  }
}

// ---- La livraison ----

/**
 * La livraison : les chocs (un mur, un arbre, un rocher : Racer.wallHits ; un
 * atterrissage trop dur), la casse au-delà, la pénalité par choc (s), le temps entre
 * deux chocs comptés (s)
 */
export const DELIVERY = {
  breaks: 3,
  penalty: 5,
  /** Un atterrissage à moins de ça (px par pas, vers le bas) */
  landing: -1.5,
  cooldown: 0.8,
};

/**
 * La livraison d'un objet fragile de A à B : chaque choc compte (DELIVERY) ; au
 * DELIVERY.breaks-ième, il casse (raté). La valeur : ton temps, plus la pénalité de
 * chaque choc.
 */
export class DeliveryRules implements ThemeRules {
  readonly state = emptyState();
  hits = 0;
  private walls: number | null = null;
  private wasAirborne = false;
  private lastVz = 0;
  private lastHit = -Infinity;
  private readonly finish: TrialProgress;

  constructor(
    readonly route: TrialCourse,
    readonly limit = Infinity
  ) {
    this.finish = new TrialProgress({ ...route, gates: [] });
    this.state.count = [0, DELIVERY.breaks];
  }

  step(s: ThemeSample, elapsed: number): ThemeStep {
    const state = this.state;
    state.aim = { x: this.route.finish.x, y: this.route.finish.y };
    const hit =
      (this.walls !== null && s.wallHits > this.walls) ||
      (this.wasAirborne && !s.airborne && this.lastVz <= DELIVERY.landing);
    this.walls = s.wallHits;
    this.wasAirborne = s.airborne;
    this.lastVz = s.airborne ? s.vz : 0;
    let gain: ThemeStep["gain"];
    if (hit && elapsed - this.lastHit >= DELIVERY.cooldown) {
      this.lastHit = elapsed;
      this.hits++;
      state.count = [this.hits, DELIVERY.breaks];
      state.danger = this.hits / DELIVERY.breaks;
      if (this.hits >= DELIVERY.breaks) {
        return {
          done: { value: null, detail: [{ key: "th.delivery.broken" }] },
        };
      }
      gain = {
        key: "th.delivery.bump",
        params: { n: this.hits, total: DELIVERY.breaks },
        points: 0,
      };
    }
    state.line = {
      key: this.hits === 0 ? "th.delivery.intact" : "th.delivery.hits",
      params: { n: this.hits, total: DELIVERY.breaks },
    };
    if (this.finish.step(s.x, s.y) === "finish") {
      const value = tenth(elapsed + DELIVERY.penalty * this.hits);
      return {
        done: {
          value,
          detail: [
            {
              key: this.hits === 0 ? "th.delivery.perfect" : "th.delivery.done",
              params: { n: this.hits, s: DELIVERY.penalty * this.hits },
            },
          ],
        },
      };
    }
    if (elapsed > this.limit) {
      return { done: { value: null, detail: [{ key: "th.timeUp" }] } };
    }
    return gain ? { gain } : {};
  }
}

// ---- Le parcours de nuit ou de brouillard ----

/** La nuit (ou le brouillard) : ses portes, des lanternes, comme un contre-la-montre */
export class NightRules implements ThemeRules {
  readonly state = emptyState();
  private readonly trial: TrialProgress;

  constructor(
    readonly route: TrialCourse,
    readonly limit: number
  ) {
    this.trial = new TrialProgress(route);
  }

  step(s: ThemeSample, elapsed: number): ThemeStep {
    const passed = this.trial.step(s.x, s.y);
    const state = this.state;
    state.aim = this.trial.aim;
    state.count = [this.trial.next, this.route.gates.length];
    state.line =
      this.trial.gatesLeft > 0
        ? {
            key: "th.night.lantern",
            params: { n: this.trial.next + 1, total: this.route.gates.length },
          }
        : { key: "th.night.finish" };
    if (passed === "finish") {
      return { done: { value: tenth(elapsed), detail: [] } };
    }
    if (elapsed > this.limit) {
      return { done: { value: null, detail: [{ key: "th.timeUp" }] } };
    }
    if (passed === "gate") {
      return {
        gain: {
          key: "th.night.passed",
          params: { n: this.trial.next, total: this.route.gates.length },
          points: 0,
        },
      };
    }
    return {};
  }
}

// ---- Les anneaux ----

/** Un anneau : ses points, le bonus par seconde restante quand tous sont passés */
export const RINGS = { points: 100, perSecond: 10, kartMiddle: 5 };

/** Le kart passé dans l'anneau de (x0, y0, z0) à (x1, y1, z1) (dans son sens, ou non) */
export function throughThemeRing(
  ring: ThemeRing,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number
): boolean {
  const [fx, fy] = forwardOf(ring.rotation);
  const s0 = (x0 - ring.x) * fx + (y0 - ring.y) * fy;
  const s1 = (x1 - ring.x) * fx + (y1 - ring.y) * fy;
  if (s0 < 0 === s1 < 0 || s0 === s1) {
    return false;
  }
  const t = s0 / (s0 - s1);
  const x = x0 + (x1 - x0) * t;
  const y = y0 + (y1 - y0) * t;
  const z = z0 + (z1 - z0) * t;
  const across = (x - ring.x) * -fy + (y - ring.y) * fx;
  return Math.hypot(across, z - ring.z) <= ring.r;
}

/**
 * Les anneaux : passer dans chaque anneau en l'air (au-dessus de ses tremplins) :
 * RINGS.points chacun ; tous passés : la fin, plus le bonus du temps qui reste. Le
 * temps écoulé : la fin, avec ceux passés.
 */
export class RingsRules implements ThemeRules {
  readonly state = emptyState();
  private prev: { x: number; y: number; z: number } | null = null;
  private readonly passed = new Set<number>();

  constructor(
    readonly rings: readonly ThemeRing[],
    readonly window: number
  ) {
    this.state.points = 0;
    this.state.count = [0, rings.length];
    this.state.next = 0;
  }

  step(s: ThemeSample, elapsed: number): ThemeStep {
    const z = s.h + RINGS.kartMiddle;
    const prev = this.prev;
    this.prev = { x: s.x, y: s.y, z };
    const state = this.state;
    let gain: ThemeStep["gain"];
    if (prev) {
      this.rings.forEach((ring, i) => {
        if (
          !this.passed.has(i) &&
          throughThemeRing(ring, prev.x, prev.y, prev.z, s.x, s.y, z)
        ) {
          this.passed.add(i);
          gain = {
            key: "th.rings.through",
            params: { n: this.passed.size, total: this.rings.length },
            points: RINGS.points,
          };
        }
      });
    }
    const next = this.rings.findIndex((_, i) => !this.passed.has(i));
    state.next = next;
    state.taken = [...this.passed];
    state.count = [this.passed.size, this.rings.length];
    state.points = this.passed.size * RINGS.points;
    const ring = this.rings[next];
    state.aim = ring ? { x: ring.x, y: ring.y } : null;
    state.line = {
      key: "th.rings.line",
      params: { n: this.passed.size, total: this.rings.length },
    };
    if (next < 0) {
      const left = Math.max(0, Math.floor(this.window - elapsed));
      return {
        done: {
          value: state.points + RINGS.perSecond * left,
          detail: [{ key: "th.rings.all", params: { s: left } }],
        },
      };
    }
    if (elapsed >= this.window) {
      return {
        done: {
          value: state.points,
          detail: [
            {
              key: "th.rings.some",
              params: { n: this.passed.size, total: this.rings.length },
            },
          ],
        },
      };
    }
    return gain ? { gain } : {};
  }
}

// ---- La précision ----

/**
 * La précision : s'arrêter (vitesse sous `still` px par pas pendant `hold` s) sur la
 * cible allumée : centre 100, milieu 50, bord 25 ; à côté, rien (on repart). Les
 * cibles dans l'ordre ; le temps écoulé : la fin avec celles faites.
 */
export const PRECISION = {
  still: 0.06,
  hold: 0.45,
  rings: [0.3, 0.62] as const,
};

export function padPoints(pad: ThemePad, x: number, y: number): number {
  const d = Math.hypot(x - pad.x, y - pad.y) / pad.r;
  if (d > 1) {
    return 0;
  }
  return d <= PRECISION.rings[0] ? 100 : d <= PRECISION.rings[1] ? 50 : 25;
}

export class PrecisionRules implements ThemeRules {
  readonly state = emptyState();
  private stillFor = 0;
  /**
   * Déjà arrêté à cet endroit (il faut repartir pour réessayer) ; vrai au départ : le
   * kart arrêté sur sa ligne ne compte pas pour « à côté »
   */
  private stopped = true;
  private readonly scores: number[] = [];

  constructor(
    readonly pads: readonly ThemePad[],
    readonly window: number
  ) {
    this.state.points = 0;
    this.state.next = 0;
    this.state.count = [0, pads.length];
  }

  step(s: ThemeSample, elapsed: number, dt: number): ThemeStep {
    const state = this.state;
    const pad = this.pads[state.next];
    let gain: ThemeStep["gain"];
    if (s.speed < PRECISION.still && !s.airborne) {
      this.stillFor += dt;
    } else {
      this.stillFor = 0;
      if (s.speed > PRECISION.still * 4) {
        this.stopped = false;
      }
    }
    if (pad && !this.stopped && this.stillFor >= PRECISION.hold) {
      this.stopped = true;
      const points = padPoints(pad, s.x, s.y);
      if (points > 0) {
        this.scores.push(points);
        state.points = (state.points ?? 0) + points;
        state.taken = [...state.taken, state.next];
        state.next++;
        gain = {
          key: points === 100 ? "th.precision.bull" : "th.precision.hit",
          params: { p: points },
          points,
        };
      } else {
        gain = { key: "th.precision.miss", points: 0 };
      }
    }
    const now = this.pads[state.next];
    state.aim = now ? { x: now.x, y: now.y } : null;
    state.count = [state.next, this.pads.length];
    state.line = now
      ? {
          key: "th.precision.line",
          params: { n: state.next + 1, total: this.pads.length },
        }
      : null;
    if (state.next >= this.pads.length || elapsed >= this.window) {
      return {
        done: {
          value: state.points ?? 0,
          detail: [
            {
              key: "th.precision.detail",
              params: { list: this.scores.join(" · ") || "—" },
            },
          ],
        },
      };
    }
    return gain ? { gain } : {};
  }
}

// ---- La collecte ----

/** Un objet : ses points, à moins de `reach` px (et `high` px en hauteur), le bonus/s */
export const COLLECT = { points: 100, reach: 18, high: 24, perSecond: 10 };

/**
 * La collecte : ramasser les objets éparpillés (passer dessus) : COLLECT.points
 * chacun ; tous pris : la fin, plus le bonus du temps qui reste ; le temps écoulé :
 * la fin avec ceux pris.
 */
export class CollectRules implements ThemeRules {
  readonly state = emptyState();
  private readonly got = new Set<number>();

  constructor(
    readonly items: readonly ThemeItem[],
    readonly window: number
  ) {
    this.state.points = 0;
    this.state.count = [0, items.length];
  }

  step(s: ThemeSample, elapsed: number): ThemeStep {
    const state = this.state;
    let gain: ThemeStep["gain"];
    let nearest: ThemeItem | null = null;
    let near = Infinity;
    this.items.forEach((item, i) => {
      if (this.got.has(i)) {
        return;
      }
      const d = Math.hypot(item.x - s.x, item.y - s.y);
      if (d <= COLLECT.reach && Math.abs(s.h - item.z) <= COLLECT.high) {
        this.got.add(i);
        gain = {
          key: "th.collect.got",
          params: { n: this.got.size, total: this.items.length },
          points: COLLECT.points,
        };
        return;
      }
      if (d < near) {
        near = d;
        nearest = item;
      }
    });
    state.taken = [...this.got];
    state.count = [this.got.size, this.items.length];
    state.points = this.got.size * COLLECT.points;
    const aim = nearest as ThemeItem | null;
    state.aim = aim ? { x: aim.x, y: aim.y } : null;
    state.line = {
      key: "th.collect.line",
      params: { n: this.got.size, total: this.items.length },
    };
    if (this.got.size >= this.items.length) {
      const left = Math.max(0, Math.floor(this.window - elapsed));
      return {
        done: {
          value: state.points + COLLECT.perSecond * left,
          detail: [{ key: "th.collect.all", params: { s: left } }],
        },
      };
    }
    if (elapsed >= this.window) {
      return {
        done: {
          value: state.points,
          detail: [
            {
              key: "th.collect.some",
              params: { n: this.got.size, total: this.items.length },
            },
          ],
        },
      };
    }
    return gain ? { gain } : {};
  }
}
