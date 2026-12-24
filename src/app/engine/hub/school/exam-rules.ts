import { POWERS, PowerAim } from "../../models/power";
import { LOB_MIN_SHARE, aimFor, aimWay, keyAim } from "../../world/power-aim";
import { rotationOf } from "../challenges/challenge-courses";
import {
  ThemeRules,
  ThemeSample,
  ThemeState,
  ThemeStep,
  ThemeText,
} from "../challenges/theme-rules";
import { ExamLock, ExamSpec, SCHOOL_SITE, examTargets } from "./exam-specs";
import { NO_BOOST, WEAPON_POWER, WeaponBoost } from "./weapon-school";

/**
 * Les règles d'un EXAMEN de l'école des armes (exam-specs.ts), sans le jeu autour,
 * de la même forme que celles des défis thématiques (theme-rules.ts `ThemeRules`) :
 * le service des défis les nourrit du kart et de la touche d'objet à chaque image.
 *
 * Les armes y sont celles de la course (world/powers.ts), simulées ici en plus simple,
 * aux mêmes valeurs (vitesses, portées, souffles ; px/s = px par pas × 60) et aux
 * améliorations des permis déjà obtenus (`boost` : l'examen majeur se passe avec le
 * missile du débutant) :
 * - missile : verrouillé sur la cible la plus proche devant (portée 460 px : tout le stand depuis les plots), il la
 *   suit en tournant (5 rad/s au plus) et explose sur elle (souffle de 24 px) ;
 * - rocher : lancé en cloche (la portée : le temps tenu ou le doigt glissé, de 40 à
 *   100 % de 144 px, plus l'élan du kart), il explose à l'atterrissage (34 px) ;
 * - shuriken : droit devant (ou derrière), 270 px/s plus la vitesse du kart, 1,33 s ;
 *   il s'arrête sur la première cible touchée ; une cible à moins de ~7° du tir le
 *   prend droit sur elle (SHURIKEN_ASSIST) ;
 * - huile : une flaque posée 14 px derrière le kart (rayon 8 px), 20 s ;
 * - bouclier : un bouclier d'ENTRAÎNEMENT, 2,5 s (le quart du vrai : sinon un seul
 *   suffirait à tout l'examen), allongé par le permis comme le vrai ; il pare un tir.
 *
 * La visée comme en course (race/kart-items.ts PowerKey) : un objet sans visée part à
 * l'appui ; un objet visé se vise tant que la touche est tenue, part au lâcher.
 */

/** Les armes de l'examen (px, px/s, s) */
export const EXAM_WEAPONS = {
  missile: { speed: 300, turn: 5, life: 4, hit: 6, blast: 24, lock: 460 },
  rock: { reach: 144, flight: 0.5, blast: 34 },
  shuriken: { speed: 270, life: 1.33, radius: 5 },
  oil: { behind: 14, radius: 8, life: 20, touch: 3 },
  shield: { time: 2.5 },
  bolt: { radius: 6, life: 3.5, charge: 0.7, lead: 0.6 },
  pursuer: { turn: 2.4, catch: 8 },
};
/** Une cible : son rayon (px) */
export const TARGET_RADIUS = 5;
/** « En roulant » : au moins cette part de la vitesse de pointe */
export const MOVING_SHARE = 0.4;
/**
 * L'allure d'un kart qui vise sur le stand (px/s) : un peu plus de la mi-régime en 200cc
 * (à fond, on en fait le tour en deux secondes), celle pour laquelle les examens sont
 * réglés (exam-pilot.spec.ts)
 */
export const EXAM_PACE = 86;
/** L'allure des poursuivants, fois leur `pace` (px/s) : entre viser et fuir à fond */
const PURSUIT_PACE = 118;
/** Les points : par cible, par seconde restante, par tir pas utilisé (tout réussi) */
export const EXAM_POINTS = { target: 100, second: 10, ammo: 25 };
/** Une explosion, une cible qui tombe : montrées ce temps (s) */
const BLAST_TIME = 0.5;
/** Le missile verrouille une cible dans ce cône devant (cos) */
const LOCK_CONE = 0.3;
/**
 * Le shuriken visé : une cible (son point de rencontre, une cible mobile menée) à moins
 * de cet angle du tir (rad, ~7°) le prend pour cible, droit sur elle. Essai Chrome du
 * maître (en dérapage, le kart tourne de ~100°/s) : sans cette aide, il fallait viser à
 * ±2,5° près à l'image près, aucun tir ne passait
 */
export const SHURIKEN_ASSIST = 0.12;

export type ExamShotKind = "missile" | "rock" | "shuriken" | "bolt";

/** Ce que l'île dessine d'un examen (school/hub-school.ts) */
export interface ExamView {
  posts: { x: number; y: number; down: boolean }[];
  /** Les karts-cibles : où, leur cap (degrés du kart) */
  movers: { x: number; y: number; rotation: number; down: boolean }[];
  crosses: { x: number; y: number; down: boolean }[];
  pursuers: {
    x: number;
    y: number;
    rotation: number;
    state: "wait" | "run" | "down" | "caught";
  }[];
  /** Les tourelles : leur charge avant un tir (0 rien … 1 le tir part) */
  turrets: { x: number; y: number; charge: number }[];
  shots: {
    kind: ExamShotKind;
    x: number;
    y: number;
    /** Sa hauteur au-dessus du sol (px) */
    z: number;
    rotation: number;
  }[];
  slicks: { x: number; y: number; r: number }[];
  /** Les explosions : leur rayon, leur âge (0 … 1) */
  blasts: { x: number; y: number; r: number; age: number }[];
  /** Le bouclier du kart : le temps qu'il lui reste (s, 0 : aucun) */
  shield: number;
  ammo: number;
}

interface Target {
  kind: "post" | "mover" | "cross" | "pursuer";
  index: number;
  x: number;
  y: number;
  down: boolean;
  /** Un poursuivant qui t'a rattrapé : raté */
  failed: boolean;
  /** Un kart-cible : son angle sur le cercle (rad), son sens (±1), sa fuite (s) */
  angle?: number;
  dir?: number;
  burst?: number;
}

interface Shot {
  kind: ExamShotKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  /** Un missile : sa cible ; un rocher : où il tombe */
  target: Target | null;
  land?: { x: number; y: number };
  from?: { x: number; y: number };
}

interface Pursuer {
  x: number;
  y: number;
  heading: number;
  state: "wait" | "run" | "down" | "caught";
}

export class ExamRules implements ThemeRules {
  readonly state: ThemeState;
  readonly total: number;
  private readonly targets: Target[] = [];
  private readonly shots: Shot[] = [];
  private readonly slicks: { x: number; y: number; r: number; age: number }[] =
    [];
  private readonly blasts: { x: number; y: number; r: number; age: number }[] =
    [];
  private readonly pursuers: Pursuer[] = [];
  private ammo: number;
  private shield = 0;
  private points = 0;
  /** La touche d'objet tenue à l'image d'avant ; visée depuis (s, -1 : non) */
  private held = false;
  private since = -1;
  private aim: PowerAim = { x: 0, y: 1, reach: 1 };
  /** Le bouclier : les tirs partis, parés ou évités, encaissés */
  private boltsFired = 0;
  private avoided = 0;
  private taken = 0;
  /** Le temps de l'examen (s) à cette image (la charge des tourelles) */
  private clock = 0;
  /** Les karts-cibles avancés jusqu'à cet instant (s) */
  private moversAt = 0;
  /** Les esquives des karts-cibles (les tests) */
  dodgeCount = 0;

  constructor(
    readonly spec: ExamSpec,
    private readonly boost: WeaponBoost = NO_BOOST
  ) {
    this.total = examTargets(spec);
    this.ammo = spec.ammo;
    spec.posts.forEach((p, i) =>
      this.targets.push({
        kind: "post",
        index: i,
        ...p,
        down: false,
        failed: false,
      })
    );
    spec.movers.forEach((m, i) =>
      this.targets.push({
        kind: "mover",
        index: i,
        x: m.cx + Math.cos(m.phase) * m.r,
        y: m.cy + Math.sin(m.phase) * m.r,
        down: false,
        failed: false,
        angle: m.phase,
        dir: 1,
        burst: 0,
      })
    );
    spec.crosses.forEach((c, i) =>
      this.targets.push({
        kind: "cross",
        index: i,
        ...c,
        down: false,
        failed: false,
      })
    );
    spec.pursuers.forEach((p, i) => {
      const r = SCHOOL_SITE.radius * 0.95;
      const x = SCHOOL_SITE.x + Math.cos(p.from) * r;
      const y = SCHOOL_SITE.y + Math.sin(p.from) * r;
      this.pursuers.push({ x, y, heading: p.from + Math.PI, state: "wait" });
      this.targets.push({
        kind: "pursuer",
        index: i,
        x,
        y,
        down: false,
        failed: false,
      });
    });
    this.state = {
      points: 0,
      aim: null,
      rival: null,
      front: null,
      line: null,
      count: [0, this.total],
      danger: 0,
      taken: [],
      next: -1,
    };
    this.refresh(null, 0);
  }

  /** Le tir de l'arme (sa vitesse, son souffle) avec les permis */
  get missileSpeed(): number {
    return EXAM_WEAPONS.missile.speed * this.boost.missileSpeed;
  }

  get rockBlast(): number {
    return EXAM_WEAPONS.rock.blast * this.boost.rockBlast;
  }

  get shurikenSpeed(): number {
    return EXAM_WEAPONS.shuriken.speed * this.boost.shurikenSpeed;
  }

  get slickRadius(): number {
    return EXAM_WEAPONS.oil.radius * this.boost.oilSize;
  }

  get shieldTime(): number {
    return EXAM_WEAPONS.shield.time * this.boost.shieldTime;
  }

  step(s: ThemeSample, elapsed: number, dt: number): ThemeStep {
    const spec = this.spec;
    this.clock = elapsed;
    const gains: ThemeText[] = [];
    let gained = 0;
    let hit = false;
    const score = (key: string, points: number) => {
      gains.push({ key });
      gained += points;
      this.points += points;
    };
    if (this.moveMovers(elapsed)) {
      gains.push({ key: "ex.gain.dodge" });
    }
    // (la touche d'objet : un tir, ou rien)
    const shot = this.press(s, elapsed);
    if (shot === "refused") {
      gains.push({ key: `ex.refused.${spec.rule}` });
    } else if (shot) {
      this.shoot(shot, s);
    }
    // (les tirs en vol, les flaques, les explosions)
    for (const down of this.fly(dt)) {
      score(
        down === "cross" ? "ex.gain.slick" : "ex.gain.hit",
        EXAM_POINTS.target
      );
    }
    // (les poursuivants)
    const pursued = this.chase(s, elapsed, dt);
    for (const event of pursued) {
      if (event === "down") {
        score("ex.gain.slip", EXAM_POINTS.target);
      } else {
        gains.push({ key: "ex.gain.caught" });
        hit = true;
      }
    }
    // (les tourelles et leurs tirs)
    if (spec.bolts) {
      for (const event of this.fire(s, elapsed, dt)) {
        if (event === "hit") {
          gains.push({ key: "ex.gain.taken" });
          hit = true;
        } else {
          score(`ex.gain.${event}`, EXAM_POINTS.target);
        }
      }
    }
    this.shield = Math.max(0, this.shield - dt);
    for (const list of [this.slicks, this.blasts]) {
      for (const item of list) {
        item.age += dt;
      }
    }
    prune(this.slicks, (slick) => slick.age < EXAM_WEAPONS.oil.life);
    prune(this.blasts, (blast) => blast.age < BLAST_TIME);
    // (sorti du stand : fini)
    const away = Math.hypot(s.x - SCHOOL_SITE.x, s.y - SCHOOL_SITE.y);
    const done = this.end(elapsed, away);
    this.refresh(s, away);
    const step: ThemeStep = {};
    if (gains.length > 0) {
      step.gain = { ...gains.at(-1)!, points: gained };
    }
    if (hit) {
      step.hit = true;
    }
    if (done) {
      step.done = done;
    }
    return step;
  }

  /** Les karts-cibles sur leur cercle (une esquive : demi-tour, plus vite un moment) */
  private moveMovers(elapsed: number): boolean {
    let dodged = false;
    const dt = Math.max(0, elapsed - this.moversAt);
    this.moversAt = elapsed;
    const dodge = this.spec.lock?.dodge;
    for (const target of this.targets) {
      if (target.kind !== "mover" || target.down) {
        continue;
      }
      const m = this.spec.movers[target.index];
      if (dodge && target.burst! <= 0 && this.threatened(target, dodge)) {
        target.dir = -target.dir!;
        target.burst = dodge.burst;
        this.dodgeCount++;
        dodged = true;
        // (décroché : le missile file tout droit et explose au bout de son vol)
        for (const shot of this.shots) {
          if (shot.target === target) {
            shot.target = null;
          }
        }
      }
      const boost = dodge && target.burst! > 0 ? dodge.boost : 1;
      target.burst = Math.max(0, target.burst! - dt);
      target.angle! += ((target.dir! * m.speed * boost) / m.r) * dt;
      target.x = m.cx + Math.cos(target.angle!) * m.r;
      target.y = m.cy + Math.sin(target.angle!) * m.r;
    }
    return dodged;
  }

  /** Un missile verrouillé sur ce kart-cible le voit venir (assez vieux, assez près) */
  private threatened(
    target: Target,
    dodge: NonNullable<ExamLock["dodge"]>
  ): boolean {
    return this.shots.some(
      (shot) =>
        shot.kind === "missile" &&
        shot.target === target &&
        shot.age >= dodge.react &&
        shot.age < shot.life &&
        Math.hypot(shot.x - target.x, shot.y - target.y) < dodge.radius
    );
  }

  /**
   * Où sera un kart-cible dans `ahead` s s'il garde son cap (null : tombé) : le pilote
   * automatique des tests, la visée menée
   */
  moverAhead(index: number, ahead: number): { x: number; y: number } | null {
    const target = this.targets.find(
      (t) => t.kind === "mover" && t.index === index
    );
    if (!target || target.down) {
      return null;
    }
    const m = this.spec.movers[target.index];
    const boost =
      this.spec.lock?.dodge && target.burst! > 0
        ? this.spec.lock.dodge.boost
        : 1;
    const a = target.angle! + ((target.dir! * m.speed * boost) / m.r) * ahead;
    return { x: m.cx + Math.cos(a) * m.r, y: m.cy + Math.sin(a) * m.r };
  }

  /**
   * La touche d'objet à cette image : le tir qui part (sa visée), refusé (la règle de
   * l'examen pas suivie : rien de dépensé), ou rien
   */
  private press(s: ThemeSample, elapsed: number): PowerAim | "refused" | null {
    const pressed = !!s.fire;
    const power = WEAPON_POWER[this.spec.weapon];
    const kind = POWERS[power].aim;
    let out: PowerAim | "refused" | null = null;
    if (this.ammo <= 0) {
      this.held = pressed;
      this.since = -1;
      return null;
    }
    if (kind === "none") {
      if (pressed && !this.held) {
        out = { x: 0, y: s.back ? -1 : 1, reach: 1 };
      }
    } else if (pressed && !this.held) {
      this.since = elapsed;
    } else if (pressed && this.since >= 0) {
      this.aim = s.aim ?? keyAim(!!s.back, (elapsed - this.since) * 1000);
    } else if (!pressed && this.since >= 0) {
      this.since = -1;
      out = this.aim;
    }
    this.held = pressed;
    if (out && !this.allowed(s)) {
      return "refused";
    }
    return out;
  }

  /** Le tir permis par la règle de l'examen (en roulant, en dérapage) */
  allowed(s: ThemeSample): boolean {
    switch (this.spec.rule) {
      case "moving":
        return Math.abs(s.speed) * 60 >= MOVING_SHARE * EXAM_PACE;
      case "drift":
        return !!s.drifting;
      default:
        return true;
    }
  }

  /** Le sens du kart, sa vitesse (px/s) */
  private kart(s: ThemeSample) {
    const angle = s.angle ?? 0;
    const speed = Math.max(0, s.speed) * 60;
    return {
      fx: Math.sin(angle),
      fy: Math.cos(angle),
      speed,
      angle,
    };
  }

  private shoot(aim: PowerAim, s: ThemeSample) {
    const weapon = this.spec.weapon;
    const power = WEAPON_POWER[weapon];
    const kart = this.kart(s);
    const aimed = aimFor(power, aim);
    const way = aimWay(kart.angle, aimed);
    this.ammo--;
    switch (weapon) {
      case "missile": {
        const speed = Math.max(this.missileSpeed, kart.speed + 60);
        this.shots.push({
          kind: "missile",
          x: s.x + kart.fx * 6,
          y: s.y + kart.fy * 6,
          vx: way.x * speed,
          vy: way.y * speed,
          age: 0,
          life: this.spec.lock?.life ?? EXAM_WEAPONS.missile.life,
          target: this.lock(s.x, s.y, way),
        });
        break;
      }
      case "rock": {
        const w = EXAM_WEAPONS.rock;
        const reach =
          (LOB_MIN_SHARE + (1 - LOB_MIN_SHARE) * aimed.reach) * w.reach;
        const land = {
          x: s.x + way.x * reach + kart.fx * kart.speed * w.flight,
          y: s.y + way.y * reach + kart.fy * kart.speed * w.flight,
        };
        this.shots.push({
          kind: "rock",
          x: s.x,
          y: s.y,
          vx: (land.x - s.x) / w.flight,
          vy: (land.y - s.y) / w.flight,
          age: 0,
          life: w.flight,
          target: null,
          land,
          from: { x: s.x, y: s.y },
        });
        break;
      }
      case "shuriken": {
        // (sa vitesse : la sienne et l'élan du kart dans son sens ; droit sur une
        // cible proche de ce sens : `assist`)
        const speed =
          this.shurikenSpeed + kart.speed * (way.x * kart.fx + way.y * kart.fy);
        const fly = this.assist(s.x, s.y, way, speed) ?? way;
        this.shots.push({
          kind: "shuriken",
          x: s.x + fly.x * 6,
          y: s.y + fly.y * 6,
          vx: fly.x * speed,
          vy: fly.y * speed,
          age: 0,
          life: EXAM_WEAPONS.shuriken.life,
          target: null,
        });
        break;
      }
      case "oil": {
        const behind = EXAM_WEAPONS.oil.behind;
        this.slicks.push({
          x: s.x - kart.fx * behind,
          y: s.y - kart.fy * behind,
          r: this.slickRadius,
          age: 0,
        });
        break;
      }
      case "shield": {
        this.shield = this.shieldTime;
        break;
      }
    }
  }

  /**
   * Le sens d'un shuriken tiré de (x, y) vers `way` à `speed` px/s, une cible proche
   * de ce sens (SHURIKEN_ASSIST : là où on la voit, ou menée) dans sa portée : droit sur son point de rencontre
   * (une cible mobile menée le long de son cercle) ; null : aucune, le tir tel quel
   */
  assist(
    x: number,
    y: number,
    way: { x: number; y: number },
    speed: number
  ): { x: number; y: number } | null {
    const reach = speed * EXAM_WEAPONS.shuriken.life;
    let best: { x: number; y: number } | null = null;
    let bestOff = SHURIKEN_ASSIST;
    for (const target of this.alive()) {
      if (target.kind !== "post" && target.kind !== "mover") {
        continue;
      }
      // (le point de rencontre : deux passes sur le temps de vol)
      let px = target.x;
      let py = target.y;
      if (target.kind === "mover") {
        const m = this.spec.movers[target.index];
        const a0 = Math.atan2(target.y - m.cy, target.x - m.cx);
        for (let k = 0; k < 2; k++) {
          const time = Math.hypot(px - x, py - y) / speed;
          const a = a0 + ((target.dir! * m.speed) / m.r) * time;
          px = m.cx + Math.cos(a) * m.r;
          py = m.cy + Math.sin(a) * m.r;
        }
      }
      const dx = px - x;
      const dy = py - y;
      const dist = Math.hypot(dx, dy);
      if (dist < 1 || dist > reach) {
        continue;
      }
      // (visée là où on la voit, ou déjà menée)
      const seen = Math.hypot(target.x - x, target.y - y) || 1;
      const off = Math.min(
        Math.acos(Math.max(-1, Math.min(1, (dx * way.x + dy * way.y) / dist))),
        Math.acos(
          Math.max(
            -1,
            Math.min(
              1,
              ((target.x - x) * way.x + (target.y - y) * way.y) / seen
            )
          )
        )
      );
      if (off < bestOff) {
        bestOff = off;
        best = { x: dx / dist, y: dy / dist };
      }
    }
    return best;
  }

  /** La cible du missile : la plus proche devant, dans sa portée (null : aucune) */
  lock(x: number, y: number, way: { x: number; y: number }): Target | null {
    let best: Target | null = null;
    const cone = this.spec.lock?.cone ?? LOCK_CONE;
    let bestDist = this.spec.lock?.range ?? EXAM_WEAPONS.missile.lock;
    for (const target of this.targets) {
      if (target.down || target.kind === "cross" || target.kind === "pursuer") {
        continue;
      }
      const dx = target.x - x;
      const dy = target.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist < bestDist && (dx * way.x + dy * way.y) / (dist || 1) >= cone) {
        best = target;
        bestDist = dist;
      }
    }
    return best;
  }

  /** Les tirs en vol, les flaques : les cibles qui tombent (leur sorte) */
  private fly(dt: number): Target["kind"][] {
    const downs: Target["kind"][] = [];
    const fell = (target: Target) => {
      target.down = true;
      downs.push(target.kind);
      this.blasts.push({ x: target.x, y: target.y, r: 8, age: 0 });
    };
    const blast = (x: number, y: number, r: number) => {
      this.blasts.push({ x, y, r, age: 0 });
      for (const target of this.alive()) {
        if (
          (target.kind === "post" || target.kind === "mover") &&
          Math.hypot(target.x - x, target.y - y) < r + TARGET_RADIUS
        ) {
          fell(target);
        }
      }
    };
    for (const shot of this.shots) {
      if (shot.kind === "bolt") {
        continue;
      }
      shot.age += dt;
      switch (shot.kind) {
        case "missile": {
          const w = EXAM_WEAPONS.missile;
          const target = shot.target && !shot.target.down ? shot.target : null;
          const speed = Math.hypot(shot.vx, shot.vy);
          if (target) {
            // (tourné vers sa cible, au plus `turn` rad/s)
            const want = Math.atan2(target.y - shot.y, target.x - shot.x);
            const now = Math.atan2(shot.vy, shot.vx);
            let turn = want - now;
            turn = Math.atan2(Math.sin(turn), Math.cos(turn));
            const max = (this.spec.lock?.turn ?? w.turn) * dt;
            const a = now + Math.max(-max, Math.min(max, turn));
            shot.vx = Math.cos(a) * speed;
            shot.vy = Math.sin(a) * speed;
          }
          shot.x += shot.vx * dt;
          shot.y += shot.vy * dt;
          if (
            target &&
            Math.hypot(target.x - shot.x, target.y - shot.y) <
              w.hit + TARGET_RADIUS
          ) {
            blast(shot.x, shot.y, w.blast);
            shot.age = Infinity;
          } else if (shot.age >= shot.life) {
            blast(shot.x, shot.y, w.blast);
          }
          break;
        }
        case "rock": {
          shot.x += shot.vx * dt;
          shot.y += shot.vy * dt;
          if (shot.age >= shot.life && shot.land) {
            shot.x = shot.land.x;
            shot.y = shot.land.y;
            blast(shot.x, shot.y, this.rockBlast);
          }
          break;
        }
        case "shuriken": {
          shot.x += shot.vx * dt;
          shot.y += shot.vy * dt;
          const target = this.alive().find(
            (t) =>
              (t.kind === "post" || t.kind === "mover") &&
              Math.hypot(t.x - shot.x, t.y - shot.y) <
                EXAM_WEAPONS.shuriken.radius + TARGET_RADIUS
          );
          if (target) {
            fell(target);
            shot.age = Infinity;
          }
          break;
        }
      }
    }
    prune(this.shots, (shot) => shot.kind === "bolt" || shot.age < shot.life);
    // (une flaque posée sur une croix)
    for (const slick of this.slicks) {
      if (slick.age > 0) {
        continue;
      }
      for (const target of this.alive()) {
        if (
          target.kind === "cross" &&
          Math.hypot(target.x - slick.x, target.y - slick.y) <
            slick.r + EXAM_WEAPONS.oil.touch
        ) {
          fell(target);
        }
      }
    }
    return downs;
  }

  private alive(): Target[] {
    return this.targets.filter((t) => !t.down && !t.failed);
  }

  /** Les poursuivants : entrés à leur heure, vers le kart ; une flaque les fait glisser */
  private chase(
    s: ThemeSample,
    elapsed: number,
    dt: number
  ): ("down" | "caught")[] {
    const events: ("down" | "caught")[] = [];
    const w = EXAM_WEAPONS.pursuer;
    this.pursuers.forEach((p, i) => {
      const spec = this.spec.pursuers[i];
      const target = this.targets.find(
        (t) => t.kind === "pursuer" && t.index === i
      )!;
      if (p.state === "wait" && elapsed >= spec.delay) {
        p.state = "run";
      }
      if (p.state !== "run") {
        return;
      }
      const want = Math.atan2(s.y - p.y, s.x - p.x);
      let turn = want - p.heading;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      const max = w.turn * dt;
      p.heading += Math.max(-max, Math.min(max, turn));
      const speed = spec.pace * PURSUIT_PACE;
      p.x += Math.cos(p.heading) * speed * dt;
      p.y += Math.sin(p.heading) * speed * dt;
      target.x = p.x;
      target.y = p.y;
      if (
        this.slicks.some(
          (slick) =>
            Math.hypot(slick.x - p.x, slick.y - p.y) <
            slick.r + EXAM_WEAPONS.oil.touch
        )
      ) {
        p.state = "down";
        target.down = true;
        this.blasts.push({ x: p.x, y: p.y, r: 8, age: 0 });
        events.push("down");
      } else if (Math.hypot(s.x - p.x, s.y - p.y) < w.catch) {
        p.state = "caught";
        target.failed = true;
        events.push("caught");
      }
    });
    return events;
  }

  /** Les tourelles : leurs tirs à leur heure, vers où le kart va ; parés, évités, pris */
  private fire(
    s: ThemeSample,
    elapsed: number,
    dt: number
  ): ("blocked" | "dodged" | "hit")[] {
    const bolts = this.spec.bolts!;
    const turrets = this.spec.turrets;
    const events: ("blocked" | "dodged" | "hit")[] = [];
    const w = EXAM_WEAPONS.bolt;
    while (
      this.boltsFired < bolts.count &&
      elapsed >= bolts.first + this.boltsFired * bolts.every
    ) {
      const turret = turrets[this.boltsFired % turrets.length];
      const kart = this.kart(s);
      const dist = Math.hypot(s.x - turret.x, s.y - turret.y);
      const lead = (dist / bolts.speed) * w.lead;
      const aimX = s.x + kart.fx * kart.speed * lead;
      const aimY = s.y + kart.fy * kart.speed * lead;
      const d = Math.hypot(aimX - turret.x, aimY - turret.y) || 1;
      this.shots.push({
        kind: "bolt",
        x: turret.x,
        y: turret.y,
        vx: ((aimX - turret.x) / d) * bolts.speed,
        vy: ((aimY - turret.y) / d) * bolts.speed,
        age: 0,
        life: w.life,
        target: null,
      });
      this.boltsFired++;
    }
    for (const shot of this.shots) {
      if (shot.kind !== "bolt") {
        continue;
      }
      shot.age += dt;
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      if (Math.hypot(shot.x - s.x, shot.y - s.y) < w.radius) {
        shot.age = Infinity;
        if (this.shield > 0) {
          this.shield = 0;
          this.avoided++;
          events.push("blocked");
        } else {
          this.taken++;
          events.push("hit");
        }
      } else if (shot.age >= shot.life) {
        this.avoided++;
        events.push("dodged");
      }
    }
    prune(this.shots, (shot) => shot.kind !== "bolt" || shot.age < shot.life);
    return events;
  }

  /** La fin : tout fait, plus rien à tirer, le temps, sorti du stand (null : pas fini) */
  private end(elapsed: number, away: number): ThemeStep["done"] | null {
    const spec = this.spec;
    const out = away > SCHOOL_SITE.out;
    const timeUp = elapsed >= spec.window;
    if (spec.bolts) {
      const over =
        this.avoided + this.taken >= spec.bolts.count || timeUp || out;
      if (!over) {
        return null;
      }
      return {
        value: this.points,
        detail: [
          {
            key: "ex.done.bolts",
            params: { n: this.avoided, total: spec.bolts.count },
          },
          { key: "ex.done.taken", params: { n: this.taken } },
          ...(out ? [{ key: "ex.done.out" }] : []),
        ],
      };
    }
    const down = this.targets.filter((t) => t.down).length;
    const failed = this.targets.filter((t) => t.failed).length;
    const all = down === this.total;
    const pending =
      this.shots.length > 0 ||
      (this.slicks.length > 0 &&
        this.pursuers.some((p) => p.state !== "down" && p.state !== "caught"));
    const empty = this.ammo <= 0 && !pending;
    if (!(all || down + failed >= this.total || empty || timeUp || out)) {
      return null;
    }
    const detail: ThemeText[] = [
      { key: "ex.done.targets", params: { n: down, total: this.total } },
    ];
    if (all) {
      const seconds = Math.max(0, Math.floor(spec.window - elapsed));
      this.points +=
        EXAM_POINTS.second * seconds + EXAM_POINTS.ammo * this.ammo;
      detail.push(
        { key: "ex.done.time", params: { n: seconds } },
        { key: "ex.done.ammo", params: { n: this.ammo } }
      );
    } else if (out) {
      detail.push({ key: "ex.done.out" });
    } else if (failed > 0) {
      detail.push({ key: "ex.done.caught", params: { n: failed } });
    } else if (empty) {
      detail.push({ key: "ex.done.empty" });
    }
    return { value: this.points, detail };
  }

  /** Ce que disent le HUD et l'île */
  private refresh(s: ThemeSample | null, away: number) {
    const spec = this.spec;
    const state = this.state;
    state.points = this.points;
    const down = spec.bolts
      ? this.avoided
      : this.targets.filter((t) => t.down).length;
    state.count = [down, this.total];
    state.line =
      away > SCHOOL_SITE.warn
        ? { key: "ex.line.out" }
        : spec.bolts
          ? {
              key: "ex.line.shield",
              params: { n: this.ammo, d: down, t: this.total },
            }
          : {
              key: `ex.line.${spec.rule}`,
              params: { n: this.ammo, d: down, t: this.total },
            };
    // (la flèche : la cible vivante la plus proche ; le bouclier : aucune)
    let aim: { x: number; y: number } | null = null;
    if (s && !spec.bolts) {
      let near = Infinity;
      for (const target of this.alive()) {
        if (target.kind === "pursuer") {
          continue;
        }
        const d = Math.hypot(target.x - s.x, target.y - s.y);
        if (d < near) {
          near = d;
          aim = { x: target.x, y: target.y };
        }
      }
    }
    state.aim = aim;
    // (le danger : le tir ou le poursuivant le plus proche)
    let danger = 0;
    if (s) {
      for (const shot of this.shots) {
        if (shot.kind === "bolt") {
          danger = Math.max(
            danger,
            1 - Math.hypot(shot.x - s.x, shot.y - s.y) / 120
          );
        }
      }
      for (const p of this.pursuers) {
        if (p.state === "run") {
          danger = Math.max(danger, 1 - Math.hypot(p.x - s.x, p.y - s.y) / 100);
        }
      }
    }
    state.danger = Math.max(0, Math.min(1, danger));
    state.exam = this.view();
  }

  private view(): ExamView {
    const spec = this.spec;
    const byKind = (kind: Target["kind"]) =>
      this.targets.filter((t) => t.kind === kind);
    return {
      posts: byKind("post").map((t) => ({ x: t.x, y: t.y, down: t.down })),
      movers: byKind("mover").map((t) => {
        const m = spec.movers[t.index];
        // (le cap : le long du cercle, dans son sens)
        const a = Math.atan2(t.y - m.cy, t.x - m.cx);
        const sign = (Math.sign(m.speed) || 1) * t.dir!;
        return {
          x: t.x,
          y: t.y,
          rotation: rotationOf(-Math.sin(a) * sign, Math.cos(a) * sign),
          down: t.down,
        };
      }),
      crosses: byKind("cross").map((t) => ({ x: t.x, y: t.y, down: t.down })),
      pursuers: this.pursuers.map((p) => ({
        x: p.x,
        y: p.y,
        rotation: rotationOf(Math.cos(p.heading), Math.sin(p.heading)),
        state: p.state,
      })),
      turrets: spec.turrets.map((t, i) => ({
        x: t.x,
        y: t.y,
        charge: this.charge(i),
      })),
      shots: this.shots.map((shot) => ({
        kind: shot.kind,
        x: shot.x,
        y: shot.y,
        z:
          shot.kind === "rock"
            ? 3 + 30 * (shot.age / shot.life) * (1 - shot.age / shot.life)
            : shot.kind === "missile"
              ? 4
              : 3,
        rotation: rotationOf(shot.vx, shot.vy),
      })),
      slicks: this.slicks.map((slick) => ({
        x: slick.x,
        y: slick.y,
        r: slick.r,
      })),
      blasts: this.blasts.map((b) => ({
        x: b.x,
        y: b.y,
        r: b.r,
        age: b.age / BLAST_TIME,
      })),
      shield: this.shield,
      ammo: this.ammo,
    };
  }

  /** La charge d'une tourelle avant son prochain tir (0 … 1) */
  private charge(i: number): number {
    const bolts = this.spec.bolts;
    if (!bolts) {
      return 0;
    }
    const n = this.spec.turrets.length;
    // (son prochain tir : le premier des tirs pas partis qui lui revient)
    let k = this.boltsFired;
    while (k < bolts.count && k % n !== i) {
      k++;
    }
    if (k >= bolts.count) {
      return 0;
    }
    const at = bolts.first + k * bolts.every;
    const left = at - this.clock;
    return Math.max(0, Math.min(1, 1 - left / EXAM_WEAPONS.bolt.charge));
  }
}

/** Les éléments d'une liste gardés s'ils le méritent (sur place) */
function prune<T>(list: T[], keep: (item: T) => boolean) {
  let j = 0;
  for (const item of list) {
    if (keep(item)) {
      list[j++] = item;
    }
  }
  list.length = j;
}
