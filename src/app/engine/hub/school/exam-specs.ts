import type { Challenge } from "../challenges/challenge-catalog";
import {
  CourseStart,
  forwardOf,
  rotationOf,
} from "../challenges/challenge-courses";
import {
  EXAM_LEVELS,
  ExamLevel,
  WEAPONS,
  WeaponId,
  examId,
} from "./weapon-school";

/**
 * Les EXAMENS de l'école des armes (étape 3 des défis) : un par arme et par permis,
 * passés sur le STAND DE TIR à côté du village de départ (SCHOOL_SITE : un pré plat et
 * libre, contrôlé par tools/challenges/plan-school.ts sur les données de l'île).
 *
 * Le stand : un terrain rond (SCHOOL_SITE.radius), au sud du village (1 000 px : le
 * premier pré entièrement libre et plat, sans arbre ni rocher dans son rond), les cinq
 * PLOTS de départ côte à côte sur son bord nord (un par arme, face au sud : vers le
 * terrain, dos au village), la guérite de l'instructeur à côté des plots. Chaque
 * examen pose ses cibles dans le terrain, en px dans le repère des plots (x : devant,
 * vers le terrain ; y : à droite) :
 * - `posts` : des cibles fixes (un disque sur un poteau) ;
 * - `movers` : des karts-cibles qui tournent en rond (cibles mobiles) ;
 * - `crosses` : des croix au sol où poser une flaque (l'huile) ;
 * - `pursuers` : des karts qui te pourchassent (l'huile : les faire glisser) ;
 * - `turrets` / `bolts` : des tourelles qui te tirent dessus (le bouclier).
 *
 * `rule` : « any » (tirer comme on veut), « moving » (en roulant : un tir à l'arrêt est
 * refusé), « drift » (en dérapage). `ammo` : les tirs (les boucliers) donnés.
 *
 * Les MÉDAILLES (examMedals) : 100 points par cible ; le bronze à 60 % des cibles (le
 * PERMIS s'obtient au bronze), l'argent à toutes, l'or à toutes avec un quart du temps
 * en réserve (10 points par seconde restante, 25 par tir pas utilisé). Le bouclier :
 * 100 points par tir évité (paré ou esquivé) ; bronze 60 %, argent 85 %, or tous.
 */

/** Le stand de tir : son milieu (px de la carte), son rayon, le cap des plots */
export const SCHOOL_SITE = {
  x: 10_895,
  y: 12_469,
  radius: 300,
  /** Le cap des karts sur les plots (degrés : 0, vers le sud) */
  rotation: 0,
  /** Sorti au-delà de ce rayon : « reviens sur le stand » ; plus loin encore : fini */
  warn: 340,
  out: 430,
};

/** Le repère des plots : devant (vers le terrain), à droite */
const [FX, FY] = forwardOf(SCHOOL_SITE.rotation);
const [RX, RY] = [-FY, FX];

/** Un point du stand dans le repère des plots (x devant, y à droite) sur la carte */
export function siteAt(dx: number, dy: number): { x: number; y: number } {
  return {
    x: SCHOOL_SITE.x + FX * dx + RX * dy,
    y: SCHOOL_SITE.y + FY * dx + RY * dy,
  };
}

/** Les plots de départ : sur le bord du terrain côté village, espacés */
export const PAD_GAP = 46;
const PAD_X = -250;

/** Le plot de départ d'une arme (son milieu, le cap du kart) */
export function padOf(weapon: WeaponId): CourseStart {
  const i = WEAPONS.indexOf(weapon);
  return {
    ...siteAt(PAD_X, (i - (WEAPONS.length - 1) / 2) * PAD_GAP),
    rotation: SCHOOL_SITE.rotation,
  };
}

/** La guérite de l'instructeur : à gauche des plots, tournée vers eux */
const INSTRUCTOR_AT = siteAt(PAD_X - 18, -150);
export const INSTRUCTOR = {
  ...INSTRUCTOR_AT,
  /** Son cap (degrés du kart : il regarde par là, vers le milieu des plots) */
  rotation: rotationOf(
    siteAt(PAD_X, 0).x - INSTRUCTOR_AT.x,
    siteAt(PAD_X, 0).y - INSTRUCTOR_AT.y
  ),
};

/** Une cible mobile : un kart-cible sur un cercle (son milieu, rayon, vitesse px/s) */
export interface ExamMover {
  cx: number;
  cy: number;
  r: number;
  /** px/s le long du cercle (le signe : le sens) */
  speed: number;
  /** Son angle de départ (rad) */
  phase: number;
}

/** Un poursuivant : entre en jeu après `delay` s, au bord du stand, à `pace` du kart */
export interface ExamPursuer {
  delay: number;
  pace: number;
  /** D'où il part : l'angle autour du milieu du stand (rad sur la carte, 0 : l'est) */
  from: number;
}

/** Une tourelle : où elle est (px de la carte) */
export interface ExamTurret {
  x: number;
  y: number;
}

export type ExamRule = "any" | "moving" | "drift";

export interface ExamSpec {
  id: string;
  weapon: WeaponId;
  level: ExamLevel;
  rule: ExamRule;
  /** Le temps (s) */
  window: number;
  /** Les tirs donnés (le bouclier : les boucliers) */
  ammo: number;
  start: CourseStart;
  posts: { x: number; y: number }[];
  crosses: { x: number; y: number }[];
  movers: ExamMover[];
  pursuers: ExamPursuer[];
  turrets: ExamTurret[];
  /** Le bouclier : les tirs des tourelles, leur rythme (s), leur vitesse (px/s) */
  bolts: { count: number; first: number; every: number; speed: number } | null;
  /**
   * Le missile : sa portée de verrouillage (px), son cône (cos) et son virage, plus
   * courts aux permis majeur et maître (absent : ceux de l'arme, exam-rules.ts)
   */
  lock?: ExamLock;
  /** La part du temps à garder en réserve pour l'or (absent : EXAM_GOLD_SHARE) */
  gold?: number;
}

/**
 * Le verrouillage du missile : sa portée (px), son cône devant (cos), son virage
 * (rad/s : moins agile, il peut manquer une cible qui file en travers)
 */
export interface ExamLock {
  range: number;
  cone: number;
  turn: number;
  /** Sa durée de vol (s ; absent : celle de l'arme) : il explose au bout, raté */
  life?: number;
  /**
   * L'ESQUIVE des karts-cibles (absent : aucune) : un missile verrouillé sur l'un d'eux
   * qui vole depuis `react` s et arrive à moins de `radius` px le voit venir ; le
   * kart-cible fait demi-tour sur son cercle en accélérant (`boost` × sa vitesse
   * pendant `burst` s). Tiré de loin, le missile (peu agile) le manque ; tiré de près
   * (moins de ~vitesse × react + radius), il touche avant qu'il ne réagisse.
   */
  dodge?: { radius: number; react: number; burst: number; boost: number };
}

type Offset = [number, number];

interface ExamLayout {
  rule: ExamRule;
  window: number;
  ammo: number;
  posts?: Offset[];
  crosses?: Offset[];
  movers?: { c: Offset; r: number; speed: number; phases: number[] }[];
  pursuers?: ExamPursuer[];
  turrets?: Offset[];
  bolts?: { count: number; first: number; every: number; speed: number };
  lock?: ExamLock;
  gold?: number;
}

const TAU = Math.PI * 2;
const thirds = (from: number) => [from, from + TAU / 3, from + (2 * TAU) / 3];
const quarters = [0, TAU / 4, TAU / 2, (3 * TAU) / 4];

/**
 * Les examens, en px autour du milieu du stand dans le repère des plots (x devant,
 * y à droite ; les plots à x = −250 ; les poursuivants : leur angle dans ce repère) : débutant (cibles fixes), majeur (cibles mobiles, en roulant),
 * maître (en dérapage, plus vite)
 *
 * Le missile et le rocher durcis au majeur et au maître (2026-12-22 : un pilote
 * automatique les avait en or en 3 à 11 s, exam-pilot.spec.ts) : le missile verrouille
 * moins loin et moins large, ses cibles tournent plus vite sur deux cercles ; le rocher
 * a ses cibles par paires écartées (un rocher n'en prend deux que posé pile entre
 * elles) puis mobiles sur deux cercles ; moins de tirs, moins de temps.
 */
const LAYOUTS: Readonly<Record<WeaponId, Record<ExamLevel, ExamLayout>>> = {
  missile: {
    1: {
      rule: "any",
      window: 60,
      ammo: 8,
      posts: [
        [-40, -110],
        [40, -30],
        [90, 90],
        [150, -150],
        [200, 40],
      ],
    },
    2: {
      rule: "moving",
      // (l'or : les six en ~10 s sur 25 ; l'argent, le bronze : tout le temps)
      window: 25,
      gold: 0.66,
      ammo: 7,
      // (2026-12-22, retour joueur : l'or en 12 s au clavier, le missile touchait
      // presque toujours) : les karts-cibles esquivent un missile tiré de loin, le
      // missile vole moins longtemps ; l'or demande d'aller les chercher de près
      lock: {
        range: 200,
        cone: 0.8,
        turn: 2.2,
        life: 1.3,
        dodge: { radius: 70, react: 0.35, burst: 0.8, boost: 2 },
      },
      posts: [
        [-90, 200],
        [230, -150],
      ],
      movers: [
        { c: [40, 0], r: 90, speed: 70, phases: [quarters[0], quarters[2]] },
        { c: [40, 0], r: 190, speed: -65, phases: [quarters[1], quarters[3]] },
      ],
    },
    3: {
      rule: "drift",
      window: 40,
      ammo: 7,
      lock: { range: 160, cone: 0.9, turn: 4 },
      movers: [
        { c: [40, 0], r: 90, speed: 85, phases: thirds(0) },
        { c: [40, 0], r: 200, speed: -80, phases: thirds(TAU / 6) },
      ],
    },
  },
  rock: {
    1: {
      rule: "any",
      window: 60,
      ammo: 8,
      posts: [
        [-130, -40],
        [-90, 60],
        [-30, -100],
        [20, 40],
        [80, -20],
      ],
    },
    2: {
      rule: "moving",
      window: 50,
      ammo: 6,
      // (quatre paires écartées de 76 px : un rocher n'en prend deux que posé pile
      // entre elles, à ~6 px près ; six rochers pour huit cibles)
      posts: [
        [-110, -130],
        [-110, -54],
        [10, 120],
        [64, 174],
        [90, -150],
        [150, -103],
        [200, 30],
        [200, 106],
      ],
    },
    3: {
      rule: "moving",
      window: 55,
      ammo: 7,
      movers: [
        { c: [40, 0], r: 100, speed: 70, phases: thirds(0) },
        { c: [40, 0], r: 200, speed: -65, phases: thirds(TAU / 6) },
      ],
    },
  },
  shuriken: {
    1: {
      rule: "any",
      window: 60,
      ammo: 10,
      posts: [
        [-120, -70],
        [-60, 60],
        [0, -20],
        [70, 110],
        [110, -120],
        [180, 20],
      ],
    },
    2: {
      rule: "moving",
      window: 70,
      ammo: 10,
      posts: [
        [-100, 100],
        [150, -140],
        [200, 80],
      ],
      movers: [{ c: [30, 0], r: 110, speed: 45, phases: thirds(0) }],
    },
    3: {
      rule: "drift",
      window: 75,
      ammo: 9,
      movers: [
        { c: [40, 0], r: 90, speed: 50, phases: thirds(0) },
        { c: [40, 0], r: 190, speed: -45, phases: thirds(TAU / 6) },
      ],
    },
  },
  oil: {
    1: {
      rule: "any",
      window: 60,
      ammo: 9,
      // (un slalom de croix : passer dessus, poser la flaque pile)
      crosses: [
        [-170, 0],
        [-100, -60],
        [-30, 0],
        [40, 60],
        [110, 0],
        [180, -60],
      ],
    },
    2: {
      rule: "any",
      window: 70,
      ammo: 9,
      crosses: [
        [-140, -50],
        [-40, 50],
        [60, -50],
        [160, 50],
      ],
      pursuers: [
        { delay: 6, pace: 0.8, from: 0 },
        { delay: 16, pace: 0.85, from: TAU / 6 },
      ],
    },
    3: {
      rule: "any",
      window: 60,
      ammo: 7,
      pursuers: [
        { delay: 4, pace: 0.85, from: 0 },
        { delay: 10, pace: 0.88, from: -TAU / 6 },
        { delay: 16, pace: 0.92, from: TAU / 6 },
        { delay: 22, pace: 0.95, from: TAU / 2 },
      ],
    },
  },
  shield: {
    1: {
      rule: "any",
      window: 30,
      ammo: 5,
      turrets: [[180, 0]],
      bolts: { count: 8, first: 3, every: 3, speed: 140 },
    },
    2: {
      rule: "any",
      window: 33,
      ammo: 6,
      turrets: [
        [180, -120],
        [180, 120],
      ],
      bolts: { count: 12, first: 3, every: 2.2, speed: 160 },
    },
    3: {
      rule: "any",
      window: 36,
      ammo: 7,
      turrets: [
        [200, 0],
        [60, -200],
        [60, 200],
      ],
      bolts: { count: 16, first: 3, every: 1.8, speed: 180 },
    },
  },
};

const at = ([dx, dy]: Offset) => siteAt(dx, dy);
/** Le sens « devant » des plots sur la carte (rad) : les angles du repère tournés */
const TURN = Math.atan2(FY, FX);

/** L'examen d'une arme à un niveau, posé sur le stand */
export function examSpec(weapon: WeaponId, level: ExamLevel): ExamSpec {
  const layout = LAYOUTS[weapon][level];
  return {
    id: examId(weapon, level),
    weapon,
    level,
    rule: layout.rule,
    window: layout.window,
    ammo: layout.ammo,
    start: padOf(weapon),
    posts: (layout.posts ?? []).map(at),
    crosses: (layout.crosses ?? []).map(at),
    movers: (layout.movers ?? []).flatMap((ring) =>
      ring.phases.map((phase) => {
        const c = at(ring.c);
        return { cx: c.x, cy: c.y, r: ring.r, speed: ring.speed, phase };
      })
    ),
    pursuers: (layout.pursuers ?? []).map((p) => ({
      ...p,
      from: p.from + TURN,
    })),
    turrets: (layout.turrets ?? []).map(at),
    bolts: layout.bolts ?? null,
    ...(layout.lock ? { lock: layout.lock } : {}),
    ...(layout.gold ? { gold: layout.gold } : {}),
  };
}

/** Les cibles d'un examen (le bouclier : les tirs à éviter) */
export function examTargets(spec: ExamSpec): number {
  return spec.bolts
    ? spec.bolts.count
    : spec.posts.length +
        spec.crosses.length +
        spec.movers.length +
        spec.pursuers.length;
}

/** Les points de l'or au-delà de toutes les cibles : un quart du temps en réserve */
export const EXAM_GOLD_SHARE = 0.25;

/** Les médailles d'un examen (points) : bronze (le permis), argent, or */
export function examMedals(spec: ExamSpec): [number, number, number] {
  const n = examTargets(spec);
  if (spec.bolts) {
    return [100 * Math.ceil(n * 0.6), 100 * Math.ceil(n * 0.85), 100 * n];
  }
  return [
    100 * Math.ceil(n * 0.6),
    100 * n,
    100 * n + 10 * Math.round(spec.window * (spec.gold ?? EXAM_GOLD_SHARE)),
  ];
}

/** Les noms des armes et des permis (français, anglais) */
export const WEAPON_NAMES: Readonly<Record<WeaponId, [string, string]>> = {
  missile: ["Missile", "Missile"],
  rock: ["Rocher explosif", "Exploding rock"],
  shuriken: ["Shuriken", "Shuriken"],
  oil: ["Trace d'huile", "Oil slick"],
  shield: ["Bouclier électrique", "Electric shield"],
};

export const LEVEL_NAMES: Readonly<Record<ExamLevel, [string, string]>> = {
  1: ["débutant", "beginner"],
  2: ["majeur", "major"],
  3: ["maître", "master"],
};

/** Le lieu des départs des examens (le nom du stand) */
export const SCHOOL_NAME = "École des armes";

/** Un examen comme un défi de l'île (challenge.service.ts le fait passer) */
function examChallenge(weapon: WeaponId, level: ExamLevel): Challenge {
  const spec = examSpec(weapon, level);
  const [fr, en] = WEAPON_NAMES[weapon];
  const [lfr, len] = LEVEL_NAMES[level];
  return {
    id: spec.id,
    kind: "exam",
    region: "campagne",
    name: `Permis ${fr.toLowerCase()} · ${lfr}`,
    nameEn: `${en} licence · ${len}`,
    start: { x: spec.start.x, y: spec.start.y, name: SCHOOL_NAME },
    rotation: spec.start.rotation,
    finish: null,
    finishRadius: 0,
    window: spec.window,
    tries: 0,
    medals: examMedals(spec),
    lower: false,
    legacy: null,
    exam: spec,
  };
}

/** Les quinze examens (cinq armes, trois permis), dans l'ordre des filières */
export const EXAM_CHALLENGES: readonly Challenge[] = WEAPONS.flatMap((weapon) =>
  EXAM_LEVELS.map((level) => examChallenge(weapon, level))
);
