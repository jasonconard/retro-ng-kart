import type { Racer } from "../../models/racer";
import { SHRINK_FITS } from "./shrink";

/**
 * LE GRIMPEUR (la capacité « grimpeur », abilities.ts) : des pneus à griffes. Sur une
 * PAROI MARQUÉE (glace, roche striée, lierre : climb-places.ts), le kart lancé dedans
 * monte à la verticale, tourne, redescend, et bascule en haut sur la corniche. Pur : ni
 * dessin (climb-rig.ts, climb-view.ts), ni son.
 *
 * Une paroi est un plan vertical au-dessus de son pied, une droite de la carte. Dessus,
 * le kart a deux coordonnées : `u`, le long du pied (vers la gauche de qui la regarde),
 * et sa hauteur `h` ; et un cap `dir` : 0 vers le haut, + vers la gauche, 180 vers le
 * bas. Sur la carte il reste juste devant le pied (CLIMB_OUT), si bien que tout ce qui
 * lit sa place marche encore. Le gaz lâché, il glisse doucement ; sorti de la bande, ou
 * d'un saut, il se décroche et retombe au pied, sans dommage.
 *
 * Son rocher (Crag) est un sol de plus, plus haut que l'île : son dessus se conduit, ses
 * flancs sont des falaises (RacerService.isCliff) pour qui n'a pas de griffes.
 *
 * Distances en px de la carte, caps en degrés, un pas = 1/60 s.
 */

export type ClimbLook = "glace" | "roche" | "lierre";
export type ClimbStone = "neige" | "ocre";

export interface ClimbWall {
  id: string;
  /** Le milieu de son pied, le cap d'un kart qui va droit dedans */
  x: number;
  y: number;
  way: number;
  /** Le sol à son pied, sa hauteur */
  base: number;
  height: number;
  /** La bande marquée ; son rocher : sa largeur, sa profondeur derrière elle */
  width: number;
  rock: number;
  depth: number;
  /**
   * Adossé à un relief qui monte à sa hauteur : passé ce recul, le dessus de son rocher
   * plonge juste sous le sol (sinon les deux se dessinent au même endroit)
   */
  ledge?: number;
  look: ClimbLook;
  /** Sa pierre, si ce n'est pas celle de sa bande (climb-models.ts) */
  stone?: ClimbStone;
  /**
   * Ce qu'on trouve en haut, une fois (climb.service.ts) ; `at` : où, `u` et `d` depuis
   * le milieu de son pied (absent : au milieu de son rocher)
   */
  treasure?: { coins: number; name: string; at?: readonly [number, number] };
  /** Le lieu dont elle fait partie (son milieu, son étendue) : dessinés ensemble */
  hold?: { x: number; y: number; reach: number };
  /**
   * Pour un kart rapetissé (oldtree/) : ses distances à cette échelle, l'allure de ses
   * griffes ; sans rocher ni dessin à elle (`bare` : le lieu les fait)
   */
  scale?: number;
  pace?: number;
  bare?: boolean;
  /**
   * Un mur d'eau (la cascade de la Carpe céleste) : son courant ramène le kart vers le bas
   * (px par pas, moins fort tout au pied). Touché, il est emporté au lieu de tomber ; on
   * n'en saute pas
   */
  current?: number;
}

/** Le kart, sur la carte, se tient à cette distance du pied */
export const CLIMB_OUT = 5;
/** Posé en haut (au pied) : à cette distance de l'arête */
export const CLIMB_IN = 8;
/** Il s'accroche d'aussi loin du pied, plus sa course d'un pas (px) */
export const CLIMB_REACH = 9;
/** … s'il va dedans à moins de cet angle ; par le haut, vers le vide */
export const CLIMB_AIM = 52;
export const CLIMB_DOWN_AIM = 48;
/** Sa vitesse sur la paroi (px par pas : la route, environ 1,5) ; en marche arrière */
export const CLIMB_SPEED = 1.05;
export const CLIMB_BACK = 0.5;
/** Le courant d'un mur d'eau : entier à cette hauteur (px) ; touché, tant de fois plus fort */
const CURRENT_FULL = 40;
const CURRENT_HIT = 1.7;
/** Sans gaz, il glisse vers le bas : jusqu'à cette vitesse */
export const CLIMB_SLIP = 0.42;
/** Son cap change d'autant par pas ; sa vitesse rattrape la voulue d'autant */
export const CLIMB_TURN = 3.4;
/** Il ralentit en tournant : un demi-tour tient dans la moitié de la bande */
const CLIMB_TURN_PACE = 0.6;
const CLIMB_EASE = 0.09;
/** Décroché, il ne se raccroche pas tout de suite (pas) */
export const CLIMB_AGAIN = 26;
/** Décroché, il recule de la paroi en tombant (part de sa vitesse de pointe) */
export const CLIMB_DROP_PACE = 0.42;
/** Ses griffes sortent quand il est aussi près d'une paroi (px) */
export const CLAW_REACH = 70;

export interface ClimbInput {
  forward: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
  /** La touche de saut vient d'être enfoncée */
  jump: boolean;
  /** La capacité : gagnée, ou prêtée */
  may: boolean;
  /** Touché, il lâche prise */
  hit?: boolean;
}

/**
 * Ce qu'un pas a fait : accroché, arrivé en haut, reposé au pied, décroché (hors de la
 * bande, un coup reçu), sauté ; `refused` : dans la paroi sans les griffes
 */
export type ClimbEvent =
  "grip" | "top" | "foot" | "fall" | "hop" | "refused" | null;

/** Le kart sur une paroi */
export interface Climb {
  wall: ClimbWall;
  u: number;
  h: number;
  dir: number;
  speed: number;
  /** Poussé le long de la paroi à ce pas (une bourrasque), px */
  push: number;
}

const rad = (degrees: number) => (degrees * Math.PI) / 180;
const wrap = (degrees: number) => ((((degrees + 180) % 360) + 360) % 360) - 180;

/** Le repère d'une paroi sur la carte : dedans (fx, fy), à gauche (lx, ly) */
export function wallAxes(wall: ClimbWall) {
  const a = rad(wall.way);
  return {
    fx: Math.sin(a),
    fy: Math.cos(a),
    lx: Math.cos(a),
    ly: -Math.sin(a),
  };
}

/** Un point dans le repère d'une paroi : `d` au-delà du pied, `u` à gauche du milieu */
export function wallPoint(wall: ClimbWall, x: number, y: number) {
  const { fx, fy, lx, ly } = wallAxes(wall);
  const dx = x - wall.x;
  const dy = y - wall.y;
  return { d: dx * fx + dy * fy, u: dx * lx + dy * ly };
}

export const wallTop = (wall: ClimbWall) => wall.base + wall.height;

/** Le point de la carte à `u` le long du pied, `d` au-delà */
export function wallSpot(wall: ClimbWall, u: number, d: number) {
  const { fx, fy, lx, ly } = wallAxes(wall);
  return { x: wall.x + lx * u + fx * d, y: wall.y + ly * u + fy * d };
}

/**
 * Un rocher dont le dessus se conduit : une boîte (celle d'une paroi), un disque, ou une
 * masse (un contour convexe : les replats et les murs d'un lieu, climb-sites.ts)
 */
export type Crag =
  | { kind: "wall"; wall: ClimbWall }
  | {
      kind: "mass";
      points: readonly (readonly [number, number])[];
      top: number;
    }
  | { kind: "round"; x: number; y: number; r: number; top: number }
  | { kind: "run"; run: FrostRun };

/**
 * Une langue de glace (frost-runs.ts, studs.ts) : un ruban en pente, large de deux fois
 * `half` ; ses points (x, y, hauteur) du bas vers le haut
 */
export interface FrostRun {
  id: string;
  name: string;
  half: number;
  /** Pleine jusqu'à cette hauteur sous ses bords (absent : posée sur le relief) */
  foot?: number;
  points: readonly (readonly [number, number, number])[];
}

/** Un point d'une langue : sa hauteur, le sens de la montée (unitaire), sa pente */
export interface RunSpot {
  z: number;
  ux: number;
  uy: number;
  grade: number;
}

/** La langue sous un point (null : à côté) */
export function runAt(run: FrostRun, x: number, y: number): RunSpot | null {
  const { points, half } = run;
  let best = half;
  let found = -1;
  let along = 0;
  for (let k = 0; k + 1 < points.length; k++) {
    const [ax, ay] = points[k];
    const [bx, by] = points[k + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const t = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy);
    // (ses bouts sont droits : rien au-delà)
    if ((k === 0 && t < 0) || (k + 2 === points.length && t > 1)) {
      continue;
    }
    const s = Math.min(1, Math.max(0, t));
    const away = Math.hypot(x - ax - dx * s, y - ay - dy * s);
    if (away <= best) {
      best = away;
      found = k;
      along = s;
    }
  }
  if (found < 0) {
    return null;
  }
  const [ax, ay, az] = points[found];
  const [bx, by, bz] = points[found + 1];
  const long = Math.hypot(bx - ax, by - ay);
  return {
    z: az + (bz - az) * along,
    ux: (bx - ax) / long,
    uy: (by - ay) / long,
    grade: (bz - az) / long,
  };
}

/** Dans un contour convexe (tourné dans un sens ou dans l'autre) */
function insideMass(
  points: readonly (readonly [number, number])[],
  x: number,
  y: number
): boolean {
  let side = 0;
  for (let k = 0; k < points.length; k++) {
    const [ax, ay] = points[k];
    const [bx, by] = points[(k + 1) % points.length];
    const turn = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    if (turn !== 0) {
      if (side * turn < 0) {
        return false;
      }
      side = turn;
    }
  }
  return true;
}

/** Le milieu d'un rocher et le rayon qui le contient tout entier */
function cragCircle(crag: Crag): { x: number; y: number; reach: number } {
  switch (crag.kind) {
    case "round": {
      return { x: crag.x, y: crag.y, reach: crag.r };
    }
    case "wall": {
      const { wall } = crag;
      const reach = Math.hypot(wall.depth, wall.rock / 2);
      return { x: wall.x, y: wall.y, reach };
    }
    case "run": {
      const { points, half } = crag.run;
      const x = (points[0][0] + points.at(-1)![0]) / 2;
      const y = (points[0][1] + points.at(-1)![1]) / 2;
      const far = points.map((p) => Math.hypot(p[0] - x, p[1] - y));
      return { x, y, reach: Math.max(...far) + half };
    }
    case "mass": {
      const { points } = crag;
      const x = points.reduce((sum, p) => sum + p[0], 0) / points.length;
      const y = points.reduce((sum, p) => sum + p[1], 0) / points.length;
      const reach = Math.max(
        ...points.map((p) => Math.hypot(p[0] - x, p[1] - y))
      );
      return { x, y, reach };
    }
  }
}

/** Le dessus d'un rocher en (x, y), NaN à côté */
export function cragAt(crag: Crag, x: number, y: number): number {
  if (crag.kind === "round") {
    return Math.hypot(x - crag.x, y - crag.y) <= crag.r ? crag.top : Number.NaN;
  }
  if (crag.kind === "mass") {
    return insideMass(crag.points, x, y) ? crag.top : Number.NaN;
  }
  if (crag.kind === "run") {
    return runAt(crag.run, x, y)?.z ?? Number.NaN;
  }
  const { wall } = crag;
  const { d, u } = wallPoint(wall, x, y);
  return d >= 0 && d <= wall.depth && Math.abs(u) <= wall.rock / 2
    ? wallTop(wall)
    : Number.NaN;
}

/** Tous les rochers de l'île : leur sol (hub-tunnels.ts), la caméra hors d'eux */
export class CragGround {
  private readonly groups = new Map<string, readonly Crag[]>();
  private all: { crag: Crag; x: number; y: number; reach: number }[] = [];

  /** Les rochers d'un lieu (`key`) posés, remplacés, ou ôtés (vide) */
  set(key: string, crags: readonly Crag[]) {
    this.groups.set(key, crags);
    this.all = [...this.groups.values()]
      .flat()
      .map((crag) => ({ crag, ...cragCircle(crag) }));
  }

  at(x: number, y: number): number {
    let top = Number.NaN;
    for (const one of this.all) {
      if (Math.abs(x - one.x) > one.reach || Math.abs(y - one.y) > one.reach) {
        continue;
      }
      const h = cragAt(one.crag, x, y);
      if (!Number.isNaN(h) && !(h <= top)) {
        top = h;
      }
    }
    return top;
  }

  /**
   * La part du chemin (0..1) du kart (kx, ky), haut de `h`, vers sa caméra (cx, cy)
   * qui reste hors des rochers plus hauts que lui
   */
  clear(kx: number, ky: number, h: number, cx: number, cy: number): number {
    const steps = Math.max(1, Math.ceil(Math.hypot(cx - kx, cy - ky)));
    for (let k = 1; k <= steps; k++) {
      const top = this.at(
        kx + ((cx - kx) * k) / steps,
        ky + ((cy - ky) * k) / steps
      );
      if (top > h + 4) {
        return Math.max(0, k - 1.5) / steps;
      }
    }
    return 1;
  }
}

/** Le kart grimpeur : sur une paroi ou non */
export class Climber {
  climb: Climb | null = null;
  /** La dernière paroi tenue (le dessin y finit sa bascule) */
  last: ClimbWall | null = null;
  /** Décroché ou posé : son élan (part de sa vitesse de pointe, < 0 : à reculons) */
  pace = 0;
  private again = 0;
  /** Déjà prévenu, sans les griffes, devant cette paroi */
  private told: string | null = null;

  constructor(public walls: readonly ClimbWall[]) {}

  get on(): boolean {
    return this.climb !== null;
  }

  /** La paroi la plus proche du kart à moins de `reach` px de son pied (null : aucune) */
  near(x: number, y: number, reach: number): ClimbWall | null {
    let best: ClimbWall | null = null;
    let least = reach;
    for (const wall of this.walls) {
      // (celles du petit monde : de tout près, à leur échelle)
      if (
        wall.scale &&
        Math.hypot(wall.x - x, wall.y - y) > reach * wall.scale
      ) {
        continue;
      }
      const away = Math.hypot(wall.x - x, wall.y - y) - wall.width / 2;
      if (away < least) {
        least = away;
        best = wall;
      }
    }
    return best;
  }

  /** Lâché sans rien d'autre (téléporté, une course qui part) */
  reset() {
    this.climb = null;
    this.last = null;
    this.again = 0;
    this.pace = 0;
    this.told = null;
  }

  /**
   * Avant la conduite de toujours. `ground` : le sol en un point de la carte. Accroché
   * (`on`), le kart n'est conduit que par ici
   */
  tick(
    racer: Racer,
    input: ClimbInput,
    ground: (x: number, y: number) => number
  ): ClimbEvent {
    if (this.again > 0) {
      this.again--;
    }
    return this.climb
      ? this.ride(racer, this.climb, input, ground)
      : this.take(racer, input);
  }

  /** Lancé dans une paroi, ou par-dessus son arête : il s'accroche */
  private take(racer: Racer, input: ClimbInput): ClimbEvent {
    if (racer.fallStart >= 0 || Number.isNaN(racer.h) || input.hit) {
      return null;
    }
    let close = false;
    for (const wall of this.walls) {
      // (à chaque pas : rien d'alloué loin des parois)
      const wide = wall.width / 2 + CLAW_REACH * 2;
      if (
        Math.abs(racer.x - wall.x) > wide ||
        Math.abs(racer.y - wall.y) > wide
      ) {
        continue;
      }
      const { d, u } = wallPoint(wall, racer.x, racer.y);
      const step = Math.abs(racer.speed);
      if (
        Math.abs(u) > wall.width / 2 + CLAW_REACH ||
        Math.abs(d) > CLAW_REACH
      ) {
        continue;
      }
      const k = wall.scale ?? 1;
      const p = wall.pace ?? 1;
      if (wall.scale && (racer.size ?? 1) > SHRINK_FITS) {
        continue;
      }
      close ||= wall.id === this.told;
      const inBand = Math.abs(u) <= wall.width / 2 - k;
      const turn = wrap(racer.rotation - wall.way);
      const top = wallTop(wall);
      if (
        inBand &&
        input.forward &&
        d < 0 &&
        d >= -CLIMB_REACH * k - 2 * step &&
        racer.h < top - 6 * k &&
        racer.h > wall.base - 25 * k &&
        Math.abs(turn) <= CLIMB_AIM
      ) {
        if (!input.may) {
          if (this.told === wall.id) {
            return null;
          }
          this.told = wall.id;
          return "refused";
        }
        if (this.again > 0) {
          return null;
        }
        this.climb = {
          wall,
          u,
          h: racer.h,
          dir: turn,
          speed: Math.min(CLIMB_SPEED * 1.4 * p, Math.max(0.3 * p, step)),
          push: 0,
        };
        this.settle(racer, this.climb, racer.h);
        return "grip";
      }
      if (
        inBand &&
        input.may &&
        this.again === 0 &&
        !racer.airborne &&
        racer.jumpStart < 0 &&
        racer.speed > 0 &&
        Math.abs(racer.h - top) < 3 * k &&
        d >= 0 &&
        d <= k + step &&
        Math.abs(wrap(turn - 180)) <= CLIMB_DOWN_AIM
      ) {
        this.climb = {
          wall,
          u,
          h: top - 4 * k,
          dir: turn,
          speed: Math.min(CLIMB_SPEED * p, step),
          push: 0,
        };
        this.settle(racer, this.climb, racer.h);
        return "grip";
      }
    }
    if (!close) {
      this.told = null;
    }
    return null;
  }

  private ride(
    racer: Racer,
    climb: Climb,
    input: ClimbInput,
    ground: (x: number, y: number) => number
  ): ClimbEvent {
    const { wall } = climb;
    const p = wall.pace ?? 1;
    const { current } = wall;
    if (!input.may || (input.hit && !current)) {
      return this.drop(racer, climb, "fall");
    }
    if (input.jump && !current) {
      return this.drop(racer, climb, "hop");
    }
    const turn = input.hit ? 0 : (input.left ? 1 : 0) - (input.right ? 1 : 0);
    climb.dir = wrap(climb.dir + turn * CLIMB_TURN);
    let want = 0;
    if (input.hit) {
      // (emporté par le courant)
    } else if (input.forward) {
      want = CLIMB_SPEED * p * (turn ? CLIMB_TURN_PACE : 1);
    } else if (input.back) {
      want = -CLIMB_BACK * p;
    }
    climb.speed += (want - climb.speed) * CLIMB_EASE;
    // (sans gaz ses griffes glissent, d'autant plus qu'il est arrêté)
    let slip = want === 0 ? CLIMB_SLIP * (p - Math.abs(climb.speed)) : 0;
    if (current) {
      const share = Math.max(0.15, (climb.h - wall.base) / CURRENT_FULL);
      slip = current * Math.min(1, share) * (input.hit ? CURRENT_HIT : 1);
    }
    const a = rad(climb.dir);
    const before = climb.h;
    climb.u += Math.sin(a) * climb.speed + climb.push;
    climb.h += Math.cos(a) * climb.speed - Math.max(0, slip);
    climb.push = 0;
    if (climb.h >= wallTop(wall)) {
      return this.over(racer, climb);
    }
    if (wall.bare) {
      // (un puits se referme de chaque côté : on y glisse le long du bord)
      const side = wall.width / 2;
      climb.u = Math.max(-side, Math.min(side, climb.u));
    }
    if (Math.abs(climb.u) > wall.width / 2 + 2 * (wall.scale ?? 1)) {
      return this.drop(racer, climb, "fall");
    }
    const foot = wallSpot(wall, climb.u, -CLIMB_OUT * (wall.scale ?? 1));
    const floor = ground(foot.x, foot.y);
    if (climb.h <= floor && climb.h < before) {
      return this.land(racer, climb, floor);
    }
    climb.h = Math.max(climb.h, floor);
    this.settle(racer, climb, before);
    return null;
  }

  /** Le kart sur la carte, là où il en est de la paroi */
  private settle(racer: Racer, climb: Climb, before: number) {
    const { wall } = climb;
    const at = wallSpot(wall, climb.u, -CLIMB_OUT * (wall.scale ?? 1));
    this.last = wall;
    racer.x = at.x;
    racer.y = at.y;
    racer.prevH = before;
    racer.h = climb.h;
    this.face(racer, wall.way + climb.dir);
    racer.speed = climb.speed;
    racer.vz = 0;
    // (accroché en plein vol : ni voile, ni figure en cours)
    racer.glideVz = null;
    racer.trick = false;
    racer.airborne = false;
    racer.jumpStart = -1;
    racer.againstWall = false;
  }

  private face(racer: Racer, rotation: number) {
    racer.rotation = ((rotation % 360) + 360) % 360;
    racer.heading = racer.rotation;
    racer.angle = rad(racer.rotation);
  }

  /** En haut : posé sur la corniche, il repart droit devant */
  private over(racer: Racer, climb: Climb): ClimbEvent {
    const { wall } = climb;
    const k = wall.scale ?? 1;
    const half = wall.width / 2 - k;
    const u = Math.max(-half, Math.min(half, climb.u));
    const at = wallSpot(wall, u, CLIMB_IN * k);
    racer.x = at.x;
    racer.y = at.y;
    racer.prevH = racer.h;
    racer.h = wallTop(wall);
    this.face(racer, wall.way + Math.max(-60, Math.min(60, climb.dir)));
    return this.leave(0.7, "top");
  }

  /** Au pied : reposé au sol, dans son cap */
  private land(racer: Racer, climb: Climb, floor: number): ClimbEvent {
    const at = wallSpot(
      climb.wall,
      climb.u,
      -CLIMB_IN * (climb.wall.scale ?? 1)
    );
    racer.x = at.x;
    racer.y = at.y;
    racer.prevH = racer.h;
    racer.h = floor;
    const down = Math.abs(climb.dir) > 90;
    return this.leave(
      down ? 0.55 * Math.min(1, climb.speed / (climb.wall.pace ?? 1)) : 0,
      "foot"
    );
  }

  /** Décroché : il tombe en reculant un peu, jamais contre le rocher */
  private drop(racer: Racer, climb: Climb, event: "fall" | "hop"): ClimbEvent {
    const at = wallSpot(
      climb.wall,
      climb.u,
      -CLIMB_IN * (climb.wall.scale ?? 1)
    );
    racer.x = at.x;
    racer.y = at.y;
    racer.prevH = racer.h;
    // (face à la paroi : il s'en écarte en marche arrière, la caméra ne tourne pas)
    const down = Math.abs(climb.dir) > 90;
    this.face(racer, climb.wall.way + (down ? 180 : 0));
    racer.vz = event === "hop" ? 0.55 : 0;
    racer.airborne = true;
    racer.airTicks = 0;
    return this.leave(down ? CLIMB_DROP_PACE : -CLIMB_DROP_PACE, event);
  }

  private leave(pace: number, event: ClimbEvent): ClimbEvent {
    this.pace = pace;
    this.climb = null;
    this.again = CLIMB_AGAIN;
    return event;
  }
}
