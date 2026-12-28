import type { TextKey } from "../../../shared/i18n/fr";
import type { CarnetRegionId } from "../carnet/carnet-catalog";
import type { Challenge } from "../challenges/challenge-catalog";
import {
  DRIFT_TIME,
  JUMP_TRIES,
  JUMP_TRY_TIME,
} from "../challenges/challenge-catalog";
import { PRELUDE_COURSES, PRELUDE_PLACES } from "./prelude-courses.data";

/*
 * L'île du prélude (docs : JEU.md « Prélude ») : là où commence le jeu, la kermesse de
 * Tante Rustine. Une cuvette entourée de falaises au sud de la grande île
 * (tools/hub/prelude_island.py, kermesse.py), des leçons à prendre ou à laisser, dans
 * l'ordre qu'on veut : conduite et drift, saut et figures, objets au stand de tir, le
 * Gardien dans son arène. Le tunnel sous la mer est toujours ouvert, la carte aussi ; à
 * sa sortie, un court plan sur le panorama du belvédère, la première fois.
 *
 * Données et règles pures (prelude-catalog.spec.ts) ; le service : prelude.service.ts ;
 * le décor : ../kermesse/.
 */

/** Les places du prélude (px de la carte), écrites par prelude_island.py */
export interface PreludePlaces {
  /** L'île : x0, y0, x1, y1 */
  box: [number, number, number, number];
  spawn: { x: number; y: number; direction: number };
  mentor: { x: number; y: number };
  range: { x: number; y: number; radius: number };
  guardian: { x: number; y: number; radius: number };
  /** La porte du tunnel dans la cuvette (`tunnel` : sa galerie fermée, son index) */
  gate: { x: number; y: number; tunnel: number };
  /** La sortie sur la grande île, le cap du kart qui en sort */
  exit: { x: number; y: number; direction: number };
  /** La corniche devant la sortie, son sol (px) */
  belvedere: { x: number; y: number; z?: number };
  /** Le tunnel de bout en bout (px) */
  length: number;
}

export { PRELUDE_COURSES, PRELUDE_PLACES };

/** Les leçons, dans l'ordre */
export type PreludeLesson = "drive" | "jump" | "items";
export const PRELUDE_LESSONS: readonly PreludeLesson[] = [
  "drive",
  "jump",
  "items",
];

/** Les combats du prélude (hub-boss.ts) : le stand de tir, le Gardien */
export type PreludeFightId = "prelude-range" | "gardien";
export const PRELUDE_RANGE: PreludeFightId = "prelude-range";
export const PRELUDE_GUARDIAN: PreludeFightId = "gardien";

/** Le permis gagné au stand de tir (l'école d'armes viendra au premier village) */
export const MISSILE_PERMIT = "missile-debutant";

/** Ce que le mentor propose : la première leçon pas faite, le Gardien, plus rien */
export type PreludeStep = PreludeLesson | "guardian" | "done";

export interface PreludeSave {
  version: 1;
  /** La cuvette quittée une fois : les parties suivantes commencent au village */
  done: boolean;
  lessons: Record<PreludeLesson, boolean>;
  /** Le Gardien battu */
  guardian: boolean;
  /** Le plan du belvédère vu */
  panorama: boolean;
  /** Les permis gagnés (MISSILE_PERMIT) */
  permits: string[];
  /** Compté fini pour une partie d'avant le prélude (migration) */
  legacy?: boolean;
}

export const PRELUDE_STORAGE_KEY = "retro-ng-kart.prelude.v1";

/**
 * Les sauvegardes d'avant le prélude : un joueur qui a l'une d'elles a déjà joué
 * (le carnet, les défis, les boss, les coupes, la progression, les fantômes, le
 * joueur) ; les réglages et la difficulté non (un nouveau joueur les a dès l'écran
 * titre)
 */
export const LEGACY_KEYS: readonly string[] = [
  "retro-ng-kart.carnet.v1",
  "retro-ng-kart.challenges.v1",
  "retro-ng-kart.bosses.v1",
  "retro-ng-kart.cups.v1",
  "retro-ng-kart.progress.v1",
  "retro-ng-kart.ghosts.v1",
  "retro-ng-kart.player.v1",
];

/** Un prélude neuf : tout à faire */
export function freshPrelude(): PreludeSave {
  return {
    version: 1,
    done: false,
    lessons: { drive: false, jump: false, items: false },
    guardian: false,
    panorama: false,
    permits: [],
  };
}

/** Le prélude fini d'un coup (une partie d'avant lui : `legacy`) */
export function finishedPrelude(legacy = false): PreludeSave {
  return {
    version: 1,
    done: true,
    lessons: { drive: true, jump: true, items: true },
    guardian: true,
    panorama: true,
    permits: [MISSILE_PERMIT],
    ...(legacy ? { legacy: true } : {}),
  };
}

/** Une sauvegarde lue (abîmée, d'une autre forme : null) */
export function decodePrelude(raw: unknown): PreludeSave | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const save = raw as Partial<PreludeSave>;
  if (save.version !== 1 || typeof save.done !== "boolean") {
    return null;
  }
  const lessons = (save.lessons ?? {}) as Partial<
    Record<PreludeLesson, unknown>
  >;
  return {
    version: 1,
    done: save.done,
    lessons: {
      drive: lessons.drive === true,
      jump: lessons.jump === true,
      items: lessons.items === true,
    },
    guardian: save.guardian === true,
    panorama: save.panorama === true,
    permits: Array.isArray(save.permits)
      ? save.permits.filter((p): p is string => typeof p === "string")
      : [],
    ...(save.legacy === true ? { legacy: true } : {}),
  };
}

/**
 * La sauvegarde du prélude au démarrage (`read` : une clé du navigateur, null si
 * absente) : la sienne si elle est là ; sinon, une partie d'avant le prélude (l'une
 * des LEGACY_KEYS) : fini, rejouable ; sinon un nouveau joueur : tout à faire. Le
 * second élément : la sauvegarde vient d'être faite (à écrire)
 */
export function migratePrelude(
  read: (key: string) => string | null
): [PreludeSave, boolean] {
  const own = read(PRELUDE_STORAGE_KEY);
  if (own !== null) {
    try {
      const save = decodePrelude(JSON.parse(own));
      if (save) {
        return [save, false];
      }
    } catch {
      // (abîmée : refaite comme si elle n'était pas là)
    }
  }
  const played = LEGACY_KEYS.some((key) => {
    const value = read(key);
    return value !== null && value !== "" && value !== "null";
  });
  return [played ? finishedPrelude(true) : freshPrelude(), true];
}

/** Ce qu'il reste à essayer avec cette sauvegarde (rien n'est obligatoire) */
export function preludeStep(save: PreludeSave): PreludeStep {
  return (
    PRELUDE_LESSONS.find((lesson) => !save.lessons[lesson]) ??
    (save.guardian ? "done" : "guardian")
  );
}

/** Les combats du prélude, toujours ouverts (leur arène marquée, son entrée) */
export const PRELUDE_OPEN_FIGHTS: readonly PreludeFightId[] = [
  PRELUDE_RANGE,
  PRELUDE_GUARDIAN,
];

/** Marge autour de l'île (px) : au-delà, le kart l'a quittée */
export const PRELUDE_BOX_MARGIN = 120;

/** (x, y) sur l'île du prélude (sa boîte, avec sa marge) */
export function insidePrelude(
  x: number,
  y: number,
  places: PreludePlaces = PRELUDE_PLACES
): boolean {
  const [x0, y0, x1, y1] = places.box;
  const m = PRELUDE_BOX_MARGIN;
  return x >= x0 - m && x <= x1 + m && y >= y0 - m && y <= y1 + m;
}

/**
 * La corniche atteinte (px de son milieu : le kart sorti du portail, sur elle) : le
 * plan du belvédère
 */
export const EXIT_REACH = 34;

/** Tante Rustine : son accueil tant que rien n'est fait, puis ce qu'elle propose */
export function mentorLines(step: PreludeStep): TextKey[] {
  switch (step) {
    case "drive":
      return ["prelude.drive.1", "prelude.drive.2"];
    case "jump":
      return ["prelude.jump.1", "prelude.jump.2"];
    case "items":
      return ["prelude.items.1", "prelude.items.2"];
    case "guardian":
      return ["prelude.guardian.1", "prelude.guardian.2"];
    case "done":
      return ["prelude.done.1"];
  }
}

// ---- Les leçons 1 et 2 : des défis faciles (challenge.service.ts les lance) ----

/** La région des défis des leçons (le carnet n'en a pas : rien n'y est compté) */
const PRELUDE_REGION = "prelude" as unknown as CarnetRegionId;

/** Les médailles de la leçon de drift, par porte (les défis : 60, 150, 260) */
export const LESSON_DRIFT_MEDALS = [25, 90, 160] as const;
/** Celles de la leçon de saut (les défis : 200, 500, 900) */
export const LESSON_JUMP_MEDALS = [100, 350, 700] as const;
/** Le temps de la leçon de drift : plus large que celui des défis (s) */
export const LESSON_DRIFT_TIME = { base: DRIFT_TIME.base + 10, gate: 8 };

function lessonChallenges(): Challenge[] {
  const base = {
    region: PRELUDE_REGION,
    finish: null,
    finishRadius: 0,
    lower: false,
    legacy: null,
  };
  const list: Challenge[] = [];
  const drift = PRELUDE_COURSES.drift;
  if (drift) {
    const gates = drift.gates.length;
    list.push({
      ...base,
      id: "drift-prelude",
      kind: "drift",
      name: "Le Manège des Drifts",
      nameEn: "The Drift Carousel",
      start: { x: drift.start.x, y: drift.start.y, name: "Kermesse" },
      rotation: drift.start.rotation,
      window: LESSON_DRIFT_TIME.base + LESSON_DRIFT_TIME.gate * gates,
      tries: 0,
      medals: [
        LESSON_DRIFT_MEDALS[0] * gates,
        LESSON_DRIFT_MEDALS[1] * gates,
        LESSON_DRIFT_MEDALS[2] * gates,
      ],
      drift: { ...drift, lesson: true },
    });
  }
  const jump = PRELUDE_COURSES.jump;
  if (jump) {
    list.push({
      ...base,
      id: "jump-prelude",
      kind: "jump",
      name: "Le Saut de l'étang",
      nameEn: "The Pond Jump",
      start: { x: jump.start.x, y: jump.start.y, name: "Kermesse" },
      rotation: jump.start.rotation,
      window: JUMP_TRY_TIME,
      tries: JUMP_TRIES,
      medals: LESSON_JUMP_MEDALS,
      jump,
    });
  }
  return list;
}

export const LESSON_CHALLENGES: readonly Challenge[] = lessonChallenges();

/** La leçon qu'un défi du prélude fait passer (une médaille, bronze au moins) */
export function lessonOf(challengeId: string): PreludeLesson | null {
  switch (challengeId) {
    case "drift-prelude":
      return "drive";
    case "jump-prelude":
      return "jump";
    default:
      return null;
  }
}

/**
 * La sauvegarde du prélude faite au démarrage de l'application, avant que les autres
 * services n'écrivent les leurs (un nouveau joueur reconnu à leur absence) : la
 * sienne lue, ou faite (migratePrelude) et écrite. Sans stockage : rien
 */
export function initPrelude(storage: Storage | null = globalStorage()): void {
  if (!storage) {
    return;
  }
  try {
    const [save, fresh] = migratePrelude((key) => storage.getItem(key));
    if (fresh) {
      storage.setItem(PRELUDE_STORAGE_KEY, JSON.stringify(save));
    }
  } catch {
    // (pas de stockage : le service fera de même, le temps de la page)
  }
}

function globalStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}
