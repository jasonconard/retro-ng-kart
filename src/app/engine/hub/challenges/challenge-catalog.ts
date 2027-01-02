import {
  CARNET_PLACES,
  inRegion,
  CARNET_REGIONS,
  CarnetPlace,
  CarnetRegionId,
} from "../carnet/carnet-catalog";
import {
  COURSES,
  DriftCourse,
  JumpCourse,
  TrialCourse,
} from "./challenge-courses";
import { COURSE_PLACES } from "./challenge-overrides";
import { THEME_COURSES, ThemeCourse, ThemeFamily } from "./theme-courses";
import { THEME_TABLE, ThemeEntry } from "./theme-table";
import { ROUTE_COURSES, RouteCourse } from "./route-courses";
import { CLIMB_MEDALS, CLIMB_RUNS } from "../progression/climb-run";
import { ChaseRules, DUEL, DuelRules, EscapeRules } from "./theme-rules";
import { HARD_TIMES, REFERENCE_TIMES } from "./challenge-times.data";
import { duringRun } from "./course-treats";
import { FORMER_MEDALS } from "./challenge-former-medals.data";
import type { ExamSpec } from "../school/exam-specs";
import type { FairGame } from "../prelude/fair-catalog";
import { AIR_CHALLENGES, type AirGame } from "../airport/air-catalog";
import {
  BALLOON_CHALLENGES,
  type BalloonGame,
} from "../balloons/balloon-catalog";
import { BAYOU_CHALLENGES, type BayouGame } from "../bayou/bayou-catalog";
import { type StarGame, STAR_CHALLENGES } from "../meteorite/star-catalog";

/**
 * The island's challenges (Roam Riders): set in each zone (the notebook's regions),
 * each with a bronze, a silver and a gold medal. The three of the zone's base (« le
 * socle », their boss wakes when all three have the bronze: boss-catalog.ts), on
 * their courses (challenge-courses.ts, laid from the map):
 *
 * - trial: a time trial through its gates, in their order, to its finish (its ghost:
 *   the best run, challenge-ghost.ts);
 * - drift: its gates of cones passed in order while drifting, the mini-turbos fired
 *   between them chained (points: challenge-rules.ts);
 * - jump: tries from its ramp, landing on its targets (points by ring, tricks);
 * - carnet: the region's places found in the notebook (no run: kept up to date).
 *
 * And one or two THEMES of the zone (étape 2, 2026-12-22: theme-table.ts), each given
 * by a character (PNJ) by its start, never waking the boss: a duel against the zone's
 * champion, a chase, an escape, a delivery, rings, precision, a collect, a course by
 * night or in the fog (their rules: theme-rules.ts; their medals: themeChallenge).
 *
 * And the ITINERARIES (2026-12-24: route-courses.ts), from a place to another by the
 * island's real roads and trails, arrows painted on the ground along the way
 * (hub-route-arrows.ts): run as a time trial, never waking the boss either.
 *
 * And the CLIMBS (progression/climb-run.ts): up the marked walls to a place on top, the
 * claw tyres won; run as a time trial too, never waking the boss.
 *
 * Their rules changed in v0.1.62 (before: a drift counted the seconds drifted, a jump
 * the longest one, a trial went the way of one's choosing): the medals won then are
 * kept (`legacy`, challenge.service.ts), the records start again.
 */
export type ChallengeKind =
  | "trial"
  | "drift"
  | "jump"
  | "carnet"
  | "exam"
  | "route"
  | "climb"
  | "fair"
  | "ascent"
  | "shards"
  | "takeoff"
  | "bags"
  | "landing"
  | "hop"
  | "lanterns"
  | "wicks"
  | "airboat"
  | "roots"
  | ThemeFamily;

/** The base's kinds (« le socle »), the notebook's; the others: a zone's themes */
export const BASE_KINDS: readonly ChallengeKind[] = ["trial", "drift", "jump"];

export interface ChallengePoint {
  x: number;
  y: number;
  name: string;
}

export interface Challenge {
  id: string;
  kind: ChallengeKind;
  region: CarnetRegionId;
  name: string;
  nameEn: string;
  /** Where it starts (none for the notebook's), the kart's heading there (degrees) */
  start: ChallengePoint | null;
  rotation: number;
  /** A time trial's finish (its finish gate's middle) */
  finish: ChallengePoint | null;
  /** A drift's time (s); a jump: each try's (s) */
  window: number;
  /** A jump's tries (0: none) */
  tries: number;
  /**
   * The medals: bronze, silver, gold. A time trial: times (s), lower is better; a
   * drift, a jump: points; the notebook: places found
   */
  medals: readonly [number, number, number];
  /** Lower is better (a time trial) */
  lower: boolean;
  /**
   * The former rules' medals (up to v0.1.61: seconds drifted, metres jumped, the time
   * from place to place): a record of then still gives its medal (none: no such run)
   */
  legacy: readonly [number, number, number] | null;
  /** Its course on the island (challenge-courses.ts) */
  trial?: TrialCourse;
  drift?: DriftCourse;
  jump?: JumpCourse;
  /** An itinerary's way (its gates in `trial` too): its arrows on the ground */
  route?: RouteCourse;
  /**
   * A theme's (étape 2: duel, chase, escape, delivery, rings, precision, collect,
   * night): its course (theme-courses.ts), its entry (theme-table.ts: its giver, its
   * hazard, its loot…)
   */
  theme?: { course: ThemeCourse; entry: ThemeEntry };
  /**
   * An exam of the weapons' school (étape 3: school/exam-specs.ts): its weapon, its
   * level, its targets on the shooting range. Not in CHALLENGES (the zones'): in
   * EXAM_CHALLENGES
   */
  exam?: ExamSpec;
  /** Une attraction de la kermesse (prelude/fair-catalog.ts) : ce qu'on y joue */
  fair?: FairGame;
  /** Un défi du Cratère de la météorite (meteorite/star-catalog.ts) */
  star?: StarGame;
  /** Un défi de l'aéroport (airport/air-catalog.ts) */
  air?: AirGame;
  /** Un défi des montgolfières (balloons/balloon-catalog.ts) */
  balloon?: BalloonGame;
  /** Un défi du bayou (bayou/bayou-catalog.ts) */
  bayou?: BayouGame;
}

/**
 * A time-based challenge's reference (s): a clean drive at 200cc (the island's class,
 * rules.ts ROAM_CLASS), without a drift nor a boost, MEASURED on the real driving
 * (tools/challenges/measure-times.ts: engine, brakes, turns, slopes and ground — the
 * bends do not follow the class). None measured: its way's length at MEAN_SPEED
 */
const MEAN_SPEED = 135;
export const referenceOf = (id: string, length: number): number =>
  REFERENCE_TIMES[id] ?? length / MEAN_SPEED;
/**
 * A time trial's medals: its reference, this many times. The same shares as the 100cc
 * medals had on a clean drive (measured on the 13 zones, 2026-12-25): gold, a good
 * drive with a small mistake; silver, a correct one; bronze, a fall or two
 */
export const TRIAL_MEDALS = [1.8, 1.4, 1.15] as const;
/**
 * Un défi à trajet qui récompense le pilotage (2026-12-29) : son or se compte sur une
 * conduite qui dérape, lâche ses turbos et prend les pièces (HARD_TIMES), avec un peu de
 * marge ; l'argent, sur une conduite propre sans un seul dérapage ; le bronze pardonne
 * une chute ou deux
 */
export const HARD_MEDALS = { bronze: 1.35, silver: 1.02, gold: 1.08 } as const;
/**
 * Sur une vraie route, déraper rapporte peu : l'or reste sous une conduite propre sans
 * pièces (`clean`), mais jamais collé au meilleur temps mesuré (`hard`)
 */
const GOLD_EDGE = { clean: 0.97, hard: 1.015 } as const;

/**
 * LES GRANDS TOURS (duels et contre-la-montre, 62 à 81 s ; le joueur, 2027-01-02) : au
 * moins `gap` s entre l'argent et l'or. `hard` y compte aussi une figure sur chaque
 * tremplin (measure-times.ts) : l'or lui laisse un peu de marge (`gold`)
 */
export const TOUR_MEDALS = { gap: 4, gold: 1.06 } as const;

/** Le temps de l'or d'un trajet refait, et celui de l'argent */
function hardTimes(id: string, clean: number, hard: number) {
  const silver = clean * HARD_MEDALS.silver;
  const tour = duringRun(id);
  const gold = Math.max(
    hard * GOLD_EDGE.hard,
    Math.min(
      hard * (tour ? TOUR_MEDALS.gold : HARD_MEDALS.gold),
      clean * GOLD_EDGE.clean,
      tour ? silver - TOUR_MEDALS.gap : Infinity
    )
  );
  return { gold, silver };
}

/**
 * Le champion d'un duel refait (HARD_TIMES) : le battre de 4 s, c'est l'or, une conduite
 * qui dérape. Le temps d'avant ses fautes et son allure, que DuelRules ajoute (DUEL.time,
 * `pace` : celle de la table, sans celle d'une revanche)
 */
export function championReference(
  region: CarnetRegionId,
  id: string,
  length: number
): number {
  const clean = referenceOf(id, length);
  const hard = HARD_TIMES[id];
  if (!hard) {
    return clean;
  }
  const pace =
    THEME_TABLE[region]?.find(({ family }) => family === "duel")?.pace ?? 1;
  const time = hardTimes(id, clean, hard).gold - THEME_MEDALS.duel[2];
  return (time * pace) / DUEL.time;
}

/** Les médailles d'un trajet au temps : ces parts de sa référence, ou HARD_MEDALS */
function timedMedals(
  id: string,
  length: number,
  shares: readonly [number, number, number]
): readonly [number, number, number] {
  const clean = referenceOf(id, length);
  const hard = HARD_TIMES[id];
  if (hard) {
    const { gold, silver } = hardTimes(id, clean, hard);
    return [round(clean * HARD_MEDALS.bronze), round(silver), round(gold)];
  }
  return [
    round(clean * shares[0]),
    round(clean * shares[1]),
    round(clean * shares[2]),
  ];
}

/** The former rules' time trials (legacy): their average speed (map px per s) */
const LEGACY_TRIAL_SPEED = 80;
/** The former rules (legacy): the place-to-place time trial's, drift's, jump's medals */
const LEGACY_TRIAL_MEDALS = [2.2, 1.75, 1.45] as const;
const LEGACY_DRIFT_MEDALS = [6, 12, 18] as const;
const LEGACY_JUMP_MEDALS = [6, 12, 20] as const;
/** A time trial's two places this far apart (map px), about */
const TRIAL_DISTANCE = 3000;
const TRIAL_MIN = 1400;
const TRIAL_MAX = 5200;
/**
 * A drift: its time (s, by its gates), its medals (points by gate: about half its
 * gates drifted for the bronze, all of them and some mini-turbos for the silver, red
 * ones chained for the gold ; 2026-12-25, 200cc: a gate every 2 s, fewer red ones)
 */
export const DRIFT_TIME = { base: 20, gate: 4 };
export const DRIFT_MEDALS = [60, 140, 220] as const;
/**
 * Un drift dessiné (une porte par longue courbe) : l'or, presque toutes ses courbes en
 * dérapage, chacune son mini-turbo, sans casser la chaîne
 */
export const DRAWN_DRIFT_MEDALS = [70, 150, 250] as const;
/** A jump: its tries, each one's time (s), its medals (points) */
export const JUMP_TRIES = 5;
export const JUMP_TRY_TIME = 12;
export const JUMP_MEDALS = [200, 500, 900] as const;

/** A medal's coins (all of them: bronze, then silver, then gold) */
export const MEDAL_COINS = [0, 20, 40, 80] as const;

const pointOf = (place: CarnetPlace): ChallengePoint => ({
  x: place.points[0].x,
  y: place.points[0].y,
  name: place.name,
});

const gap = (a: ChallengePoint, b: ChallengePoint) =>
  Math.hypot(a.x - b.x, a.y - b.y);

const round = (seconds: number) => Math.round(seconds * 2) / 2;

/**
 * Les noms communs qui commencent les noms des lieux, leur genre (« m », « f ») ou
 * leur pluriel (« p ») : « Fontaine des Moines » se dit « de la Fontaine des Moines »,
 * « Oratoire du Roi singe » « de l'Oratoire… », « Sources chaudes… » « des
 * Sources… ». Un nom qui n'y est pas est un nom propre (« de Retro City », « d'Atlas »)
 */
const PLACE_NOUNS: Readonly<Record<string, "m" | "f" | "p">> = {
  abri: "m",
  allée: "f",
  arche: "f",
  baie: "f",
  base: "f",
  belvédère: "m",
  bergerie: "f",
  cabane: "f",
  camp: "m",
  canyon: "m",
  cascade: "f",
  cercle: "m",
  château: "m",
  circuit: "m",
  clairière: "f",
  col: "m",
  colline: "f",
  collines: "p",
  combe: "f",
  corniche: "f",
  cratère: "m",
  crête: "f",
  désert: "m",
  dojo: "m",
  ermitage: "m",
  étang: "m",
  faille: "f",
  fonderie: "f",
  fontaine: "f",
  forêt: "f",
  gorge: "f",
  grotte: "f",
  guinguette: "f",
  hameaux: "p",
  île: "f",
  labo: "m",
  lac: "m",
  lande: "f",
  mine: "f",
  moulin: "m",
  moulins: "p",
  oasis: "f",
  observatoire: "m",
  oratoire: "m",
  marches: "p",
  palais: "m",
  patinoire: "f",
  phare: "m",
  place: "f",
  plage: "f",
  plaine: "f",
  pont: "m",
  port: "m",
  refuge: "m",
  relais: "m",
  repaire: "m",
  rocher: "m",
  rover: "m",
  rucher: "m",
  ruines: "p",
  sanctuaire: "m",
  scierie: "f",
  sémaphore: "m",
  source: "f",
  sources: "p",
  station: "f",
  téléphérique: "m",
  temple: "m",
  toit: "m",
  tour: "f",
  tours: "p",
  usine: "f",
  vaisseau: "m",
  vallée: "f",
  village: "m",
  villages: "p",
  visite: "f",
};

/** A word starting with a vowel or a silent h (« de l'Oratoire », « d'Ys ») */
const ELIDED = /^[aehiouyàâäæèéêëîïôöûüœ]/i;

/**
 * « de » et le nom d'un lieu, élidé et contracté comme on le dit : « du Temple
 * sakura », « de la Fontaine des Moines », « de l'Oratoire du Roi singe », « des
 * Sources chaudes », « du marais lumineux » (« Le marais lumineux »), « de Retro City »,
 * « d'Atlas »
 */
export function ofPlace(name: string): string {
  const article = /^(?:(les|le|la)\s+|(l)['’])(.+)$/i.exec(name);
  if (article) {
    const rest = article[3];
    switch ((article[1] ?? article[2]).toLowerCase()) {
      case "le": {
        return `du ${rest}`;
      }
      case "la": {
        return `de la ${rest}`;
      }
      case "les": {
        return `des ${rest}`;
      }
      default: {
        return `de l'${rest}`;
      }
    }
  }
  const noun = PLACE_NOUNS[name.split(/[\s'’-]/)[0].toLowerCase()];
  const vowel = ELIDED.test(name);
  if (noun === "p") {
    return `des ${name}`;
  }
  if (noun) {
    return vowel
      ? `de l'${name}`
      : noun === "m"
        ? `du ${name}`
        : `de la ${name}`;
  }
  return vowel ? `d'${name}` : `de ${name}`;
}

/**
 * Les lieux prêtés aux défis d'une autre région, ou retirés des siens : la clairière
 * de Wukong (« bambouseraie ») reste le départ du contre-la-montre des collines sakura
 * depuis qu'elle est passée à la bambouseraie (leurs défis inchangés : les records
 * gardés valent pour les mêmes parcours) ; la bambouseraie ne s'en sert pas (l'arène
 * de son boss) : ses défis partent de ses autres lieux
 */
const CHALLENGE_LENT: Partial<Record<CarnetRegionId, readonly string[]>> = {
  sakura: ["bambouseraie"],
};
const CHALLENGE_LEFT_OUT: Partial<Record<CarnetRegionId, readonly string[]>> = {
  bambou: ["bambouseraie"],
  // (les lieux à grimper, venus après : les défis des zones gardent leurs lieux)
  montagne: ["ermitage-cimes"],
  sakura: ["jardin-suspendu"],
  toundra: ["grotte-bleue"],
  desert: ["corniche-pilotes"],
};

/** A region's places its challenges may start from (by id) */
export function regionPlaceList(region: CarnetRegionId): CarnetPlace[] {
  const lent = CHALLENGE_LENT[region] ?? [];
  const leftOut = CHALLENGE_LEFT_OUT[region] ?? [];
  return CARNET_PLACES.filter(
    (place) =>
      ((place.region === region && !leftOut.includes(place.id)) ||
        lent.includes(place.id)) &&
      !place.stamps &&
      !place.apart
  ).sort((a, b) => a.id.localeCompare(b.id));
}

/** The places a region's challenges are named after (and laid near) */
export interface RegionPlaces {
  trial: { from: CarnetPlace; to: CarnetPlace } | null;
  drift: CarnetPlace | null;
  jump: CarnetPlace | null;
}

/**
 * A region's challenges' places: the time trial from its first place to the one
 * nearest the right distance, the drift at its second, the jump at its third (as up
 * to v0.1.61: their names kept), unless laid again near another (COURSE_PLACES)
 */
export function regionPlaces(region: CarnetRegionId): RegionPlaces {
  const places = regionPlaceList(region);
  const from = places[0];
  const to = from
    ? places
        .slice(1)
        .filter((place) => {
          const d = gap(pointOf(from), pointOf(place));
          return d >= TRIAL_MIN && d <= TRIAL_MAX;
        })
        .sort(
          (a, b) =>
            Math.abs(gap(pointOf(from), pointOf(a)) - TRIAL_DISTANCE) -
            Math.abs(gap(pointOf(from), pointOf(b)) - TRIAL_DISTANCE)
        )[0]
    : undefined;
  // (un drift ou un saut reposé près d'un autre lieu : son nom, challenge-overrides.ts)
  const moved = COURSE_PLACES[region] ?? {};
  const named = (id: string | undefined) =>
    id ? (places.find((place) => place.id === id) ?? null) : null;
  return {
    trial: from && to ? { from, to } : null,
    drift: named(moved.drift) ?? places[1] ?? places[0] ?? null,
    jump: named(moved.jump) ?? places[2] ?? places.at(-1) ?? null,
  };
}

/** The challenges of a region: a time trial, a drift, a jump, its notebook */
function regionChallenges(
  region: CarnetRegionId,
  short: string,
  name: string
): Challenge[] {
  const places = regionPlaces(region);
  const courses = COURSES[region] ?? {};
  const list: Challenge[] = [];
  const base = {
    region,
    finish: null,
    window: 0,
    tries: 0,
    rotation: 0,
    lower: false,
    legacy: null,
  };
  const trial = courses.trial;
  if (trial) {
    // (the former rules' time trial: from place to place, as the crow flies)
    const legacy = places.trial
      ? gap(pointOf(places.trial.from), pointOf(places.trial.to)) /
        LEGACY_TRIAL_SPEED
      : null;
    list.push({
      ...base,
      id: `trial-${region}`,
      kind: "trial",
      name: `${trial.from} → ${trial.to}`,
      nameEn: `${trial.from} → ${trial.to}`,
      start: { x: trial.start.x, y: trial.start.y, name: trial.from },
      rotation: trial.start.rotation,
      finish: { x: trial.finish.x, y: trial.finish.y, name: trial.to },
      medals: timedMedals(`trial-${region}`, trial.length, TRIAL_MEDALS),
      legacy:
        legacy === null
          ? null
          : [
              round(legacy * LEGACY_TRIAL_MEDALS[0]),
              round(legacy * LEGACY_TRIAL_MEDALS[1]),
              round(legacy * LEGACY_TRIAL_MEDALS[2]),
            ],
      lower: true,
      trial,
    });
  }
  const drift = courses.drift;
  if (places.drift && drift) {
    const gates = drift.gates.length;
    const shares = drift.path ? DRAWN_DRIFT_MEDALS : DRIFT_MEDALS;
    list.push({
      ...base,
      id: `drift-${region}`,
      kind: "drift",
      name: `Drift ${ofPlace(places.drift.name)}`,
      nameEn: `${places.drift.name} drift`,
      start: { x: drift.start.x, y: drift.start.y, name: places.drift.name },
      rotation: drift.start.rotation,
      window: DRIFT_TIME.base + DRIFT_TIME.gate * gates,
      medals: [shares[0] * gates, shares[1] * gates, shares[2] * gates],
      legacy: LEGACY_DRIFT_MEDALS,
      drift,
    });
  }
  const jump = courses.jump;
  if (places.jump && jump) {
    list.push({
      ...base,
      id: `jump-${region}`,
      kind: "jump",
      name: `Saut ${ofPlace(places.jump.name)}`,
      nameEn: `${places.jump.name} jump`,
      start: { x: jump.start.x, y: jump.start.y, name: places.jump.name },
      rotation: jump.start.rotation,
      window: JUMP_TRY_TIME,
      tries: JUMP_TRIES,
      medals: JUMP_MEDALS,
      legacy: LEGACY_JUMP_MEDALS,
      jump,
    });
  }
  const total = CARNET_PLACES.filter((place) => inRegion(place, region)).length;
  if (total > 0) {
    list.push({
      ...base,
      id: `carnet-${region}`,
      kind: "carnet",
      name: `Carnet : ${name}`,
      nameEn: `Notebook: ${short}`,
      start: null,
      medals: [
        Math.max(1, Math.round(total / 3)),
        Math.max(1, Math.round((2 * total) / 3)),
        total,
      ],
    });
  }
  return list;
}

/**
 * The themes' medals (étape 2; at 200cc since 2026-12-25), by family (« its reference »:
 * referenceOf):
 * - duel: your time less the champion's (s): +6 bronze (close), 0 silver (won), −4 gold;
 * - chase: the time to catch the runaway: before it gets away (bronze), in 75 % then
 *   57 % of its time;
 * - escape: the time to the shelter: before the front gets there (bronze), then 1.28
 *   and 1.1 times its reference;
 * - delivery: the time with 5 s a bump, 2, 1.6, 1.28 times its reference;
 * - night: a time trial's (the fog's a little more lenient);
 * - rings: points, 100 a ring: half of them, all, all with 45 % of the time left;
 * - precision: points, 100 a target's centre: 40, 65, 88 a target;
 * - collect: points, 100 an item: 60 %, all, all with 25 s left.
 */
export const THEME_MEDALS = {
  duel: [6, 0, -4] as const,
  chase: [1, 0.75, 0.57] as const,
  escape: [1.28, 1.1] as const,
  delivery: [2, 1.6, 1.28] as const,
  fog: [1.9, 1.5, 1.22] as const,
  ringsTime: { base: 10, ring: 6.5, gold: 0.45 },
  precision: { base: 8, pad: 9, medals: [40, 65, 88] as const },
  collect: { window: 80, bronze: 0.6, goldSeconds: 25 },
};

function themeChallenge(
  region: CarnetRegionId,
  course: ThemeCourse,
  entry: ThemeEntry
): Challenge {
  const route = course.route;
  const ideal = route ? referenceOf(course.id, route.length) : 0;
  const times = (k: readonly number[]) =>
    [round(ideal * k[0]), round(ideal * k[1]), round(ideal * k[2])] as const;
  let medals: readonly [number, number, number] = [0, 0, 0];
  let window = 0;
  let lower = true;
  switch (course.family) {
    case "duel": {
      const duel = new DuelRules(
        route!,
        entry.pace,
        course.grip,
        championReference(region, course.id, route!.length)
      );
      medals = THEME_MEDALS.duel;
      window = round(duel.rivalTime);
      break;
    }
    case "chase": {
      const chase = new ChaseRules(route!, entry.pace, course.grip, ideal);
      const t = chase.escapeTime;
      const k = THEME_MEDALS.chase;
      medals = [round(t * k[0]), round(t * k[1]), round(t * k[2])];
      window = round(t);
      break;
    }
    case "escape": {
      const escape = new EscapeRules(route!, course.grip, ideal);
      const bronze = round(escape.frontTime);
      const [silver, gold] = THEME_MEDALS.escape;
      medals = [bronze, round(ideal * silver), round(ideal * gold)];
      window = bronze;
      break;
    }
    case "delivery": {
      medals = times(THEME_MEDALS.delivery);
      window = round(medals[0] * TRIAL_LIMIT_THEME);
      break;
    }
    case "night": {
      medals = times(entry.mood === "fog" ? THEME_MEDALS.fog : TRIAL_MEDALS);
      window = round(medals[0] * TRIAL_LIMIT_THEME);
      break;
    }
    case "rings": {
      const n = course.rings?.length ?? 0;
      const t = THEME_MEDALS.ringsTime;
      window = Math.round(t.base + t.ring * n);
      medals = [
        100 * Math.ceil(n / 2),
        100 * n,
        100 * n + 10 * Math.round(window * t.gold),
      ];
      lower = false;
      break;
    }
    case "precision": {
      const n = course.pads?.length ?? 0;
      const p = THEME_MEDALS.precision;
      window = p.base + p.pad * n;
      medals = [p.medals[0] * n, p.medals[1] * n, p.medals[2] * n];
      lower = false;
      break;
    }
    case "collect": {
      const n = course.items?.length ?? 0;
      const c = THEME_MEDALS.collect;
      window = c.window;
      medals = [
        100 * Math.ceil(n * c.bronze),
        100 * n,
        100 * n + 10 * c.goldSeconds,
      ];
      lower = false;
      break;
    }
  }
  return {
    id: course.id,
    kind: course.family,
    region,
    name: entry.name,
    nameEn: entry.nameEn,
    start: { x: course.start.x, y: course.start.y, name: entry.giver.name },
    rotation: course.start.rotation,
    finish: route
      ? { x: route.finish.x, y: route.finish.y, name: route.to }
      : null,
    window,
    tries: 0,
    medals,
    lower,
    legacy: null,
    theme: { course, entry },
  };
}

/** A time-based theme given up past its bronze time this many times */
export const TRIAL_LIMIT_THEME = 1.6;

/** A zone's themes (étape 2), as laid on the island (theme-courses.ts) */
function themeChallenges(region: CarnetRegionId): Challenge[] {
  const entries = THEME_TABLE[region] ?? [];
  return (THEME_COURSES[region]?.themes ?? []).flatMap((course) => {
    const entry = entries.find((e) => e.family === course.family);
    return entry ? [themeChallenge(region, course, entry)] : [];
  });
}

/**
 * An itinerary's medals: its reference (referenceOf), this many times: the gold forgives
 * one small mistake, the bronze a fall or a wrong turn
 */
export const ROUTE_MEDALS = [1.7, 1.33, 1.08] as const;

/** The itineraries starting in a zone */
function routeChallenges(region: CarnetRegionId): Challenge[] {
  return ROUTE_COURSES.filter((route) => route.region === region).map(
    (route) => ({
      id: route.id,
      kind: "route",
      region,
      name: `${route.from} → ${route.to}`,
      nameEn: `${route.from} → ${route.to}`,
      start: { x: route.start.x, y: route.start.y, name: route.from },
      rotation: route.start.rotation,
      finish: { x: route.finish.x, y: route.finish.y, name: route.to },
      window: 0,
      tries: 0,
      medals: timedMedals(route.id, route.length, ROUTE_MEDALS),
      lower: true,
      legacy: null,
      trial: route,
      route,
    })
  );
}

/** The climbs starting in a zone (progression/climb-run.ts) */
function climbChallenges(region: CarnetRegionId): Challenge[] {
  return CLIMB_RUNS.filter((run) => run.region === region).map((run) => ({
    id: run.id,
    kind: "climb",
    region,
    name: run.name,
    nameEn: run.nameEn,
    start: { x: run.start.x, y: run.start.y, name: run.from },
    rotation: run.start.rotation,
    finish: { x: run.finish.x, y: run.finish.y, name: run.to },
    window: 0,
    tries: 0,
    medals: [
      round(run.time * CLIMB_MEDALS[0]),
      round(run.time * CLIMB_MEDALS[1]),
      round(run.time * CLIMB_MEDALS[2]),
    ],
    lower: true,
    legacy: null,
    trial: run,
  }));
}

export const CHALLENGES: readonly Challenge[] = CARNET_REGIONS.flatMap(
  (region) => [
    ...regionChallenges(region.id, region.short, region.name),
    ...themeChallenges(region.id),
    ...routeChallenges(region.id),
    ...climbChallenges(region.id),
    ...STAR_CHALLENGES.filter((one) => one.region === region.id),
    ...AIR_CHALLENGES.filter((one) => one.region === region.id),
    ...BALLOON_CHALLENGES.filter((one) => one.region === region.id),
    ...BAYOU_CHALLENGES.filter((one) => one.region === region.id),
  ]
);

/** The medal won with this value: 0 none, 1 bronze, 2 silver, 3 gold */
export function medalOf(challenge: Challenge, value: number | null): number {
  return medalFor(challenge.medals, challenge.lower, value);
}

/** The medal a record of the former rules gave (up to v0.1.61) */
export function legacyMedalOf(challenge: Challenge, value: number | null) {
  return challenge.legacy
    ? medalFor(challenge.legacy, challenge.lower, value)
    : 0;
}

/**
 * The medal a record of the rules 2 gave (v0.1.62 to v0.1.66, the times at 100cc); an
 * exam: its medals did not change (its records are kept)
 */
export function formerMedalOf(challenge: Challenge, value: number | null) {
  const medals = FORMER_MEDALS[challenge.id];
  return medals ? medalFor(medals, challenge.lower, value) : 0;
}

export function medalFor(
  medals: readonly number[],
  lower: boolean,
  value: number | null
): number {
  if (value === null || !Number.isFinite(value)) {
    return 0;
  }
  let medal = 0;
  medals.forEach((goal, i) => {
    if (lower ? value <= goal : value >= goal) {
      medal = i + 1;
    }
  });
  return medal;
}

/** The cosmetics bought with the coins: colours for the garage's effects */
export interface Cosmetic {
  id: string;
  name: string;
  nameEn: string;
  color: string;
  price: number;
}

export const COSMETICS: readonly Cosmetic[] = [
  {
    id: "cyan-neon",
    name: "Cyan néon",
    nameEn: "Neon cyan",
    color: "#35d6ff",
    price: 300,
  },
  {
    id: "fluo-pink",
    name: "Rose fluo",
    nameEn: "Fluo pink",
    color: "#ff2bd6",
    price: 500,
  },
  {
    id: "lime",
    name: "Citron vert",
    nameEn: "Lime",
    color: "#b6ff3b",
    price: 800,
  },
  {
    id: "pure-gold",
    name: "Or pur",
    nameEn: "Pure gold",
    color: "#ffe066",
    price: 1500,
  },
];

/** « 0:48.2 » */
export function formatTime(seconds: number): string {
  const tenths = Math.round(seconds * 10);
  const minutes = Math.floor(tenths / 600);
  const rest = (tenths % 600) / 10;
  return `${minutes}:${rest < 10 ? "0" : ""}${rest.toFixed(1)}`;
}

/** « 1 250 » : points, thousands apart (a narrow space in French) */
export function formatPoints(points: number, language: "fr" | "en" = "fr") {
  const whole = Math.round(points).toString();
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, language === "fr" ? " " : ",");
}

/** « +1,2 s », « −0,8 s » : a duel's gap with the champion */
export function formatGap(seconds: number, language: "fr" | "en" = "fr") {
  const text = Math.abs(seconds).toFixed(1);
  const sign = seconds > 0 ? "+" : seconds < 0 ? "−" : "±";
  return `${sign}${language === "fr" ? text.replace(".", ",") : text} s`;
}

/** A challenge's value as read: a time, points, places found, a duel's gap */
export function formatValue(
  challenge: Challenge,
  value: number,
  language: "fr" | "en" = "fr"
): string {
  switch (challenge.kind) {
    case "trial":
    case "route":
    case "climb":
    case "ascent":
    case "bags":
    case "hop":
    case "wicks":
    case "roots":
    case "chase":
    case "escape":
    case "delivery":
    case "night":
      return formatTime(value);
    case "duel":
    case "takeoff":
    case "airboat":
      return formatGap(value, language);
    case "drift":
    case "jump":
    case "rings":
    case "precision":
    case "collect":
    case "exam":
    case "shards":
    case "landing":
    case "lanterns":
      return `${formatPoints(value, language)} pts`;
    case "fair":
      return formatFair(challenge, value, language);
    default:
      return `${value}/${challenge.medals[2]}`;
  }
}

const RANKS = { fr: ["", "1er", "2e", "3e"], en: ["", "1st", "2nd", "3rd"] };

/** Une attraction de la kermesse : un temps, des points, une place, des cœurs, des objets */
function formatFair(
  { fair }: Challenge,
  value: number,
  language: "fr" | "en"
): string {
  const words = language === "fr" ? ["cœur", "objet"] : ["heart", "item"];
  const count = (word: string) => `${value} ${word}${value > 1 ? "s" : ""}`;
  switch (fair?.unit) {
    case "time":
      return formatTime(value);
    case "place":
      return (
        RANKS[language][value] ?? `${value}${language === "fr" ? "e" : "th"}`
      );
    case "hearts":
      return count(words[0]);
    case "items":
      return count(words[1]);
    default:
      return `${formatPoints(value, language)} pts`;
  }
}

/** The value is a time (lower is better, the clock shown during the run) */
export function timed(challenge: Challenge): boolean {
  if (challenge.fair) {
    return challenge.fair.unit === "time";
  }
  return [
    "trial",
    "route",
    "climb",
    "ascent",
    "bags",
    "hop",
    "wicks",
    "roots",
    "takeoff",
    "airboat",
    "chase",
    "escape",
    "delivery",
    "night",
    "duel",
  ].includes(challenge.kind);
}
