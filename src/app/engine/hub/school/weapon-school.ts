import type { PowerId } from "../../models/power";

/**
 * L'ÉCOLE DES ARMES (étape 3 des défis, 2026-12-22) : une filière par arme, trois
 * permis chacune — DÉBUTANT, MAJEUR, MAÎTRE —, chacun obtenu au BRONZE de son examen
 * (exam-specs.ts) et qui AMÉLIORE l'arme (WEAPON_UPGRADES). Des données et des
 * fonctions pures ; weapon-school.service.ts tient la sauvegarde, le moteur des objets
 * (world/powers.ts, `PowersOptions.upgrades`) applique les améliorations.
 *
 * OÙ LES AMÉLIORATIONS S'APPLIQUENT (`boostFor`) :
 * - sur l'ÎLE, en solo : courses de l'île, arènes, combats de boss, examens ;
 * - PAS en ligne (une partie à plusieurs : l'équité entre joueurs) ;
 * - PAS dans les courses à part (les circuits hors de l'île : coupes, records,
 *   la course « classée ») : tous à armes égales.
 * Elles ne valent que pour le kart du joueur (jamais pour les IA).
 */

/** Les armes de l'école : les objets les plus offensifs ou défensifs */
export type WeaponId = "missile" | "rock" | "shuriken" | "oil" | "shield";

/** L'objet du jeu (models/power.ts) de chaque arme */
export const WEAPON_POWER: Readonly<Record<WeaponId, PowerId>> = {
  missile: "missile",
  rock: "rock",
  shuriken: "shuriken",
  oil: "oil",
  shield: "shield",
};

/** L'ordre des filières (le menu Progression, les plots de départ du stand) */
export const WEAPONS: readonly WeaponId[] = [
  "missile",
  "rock",
  "shuriken",
  "oil",
  "shield",
];

/** Un permis : 1 débutant, 2 majeur, 3 maître (0 : aucun) */
export type PermitLevel = 0 | 1 | 2 | 3;
export type ExamLevel = 1 | 2 | 3;
export const EXAM_LEVELS: readonly ExamLevel[] = [1, 2, 3];

/** Ce que les permis changent aux armes : des facteurs (1 : l'arme de base) */
export interface WeaponBoost {
  /** La vitesse du missile (et son surplus sur sa cible) */
  missileSpeed: number;
  /** Le rayon de l'explosion du rocher */
  rockBlast: number;
  /** La vitesse du shuriken (sa portée grandit d'autant) */
  shurikenSpeed: number;
  /** La durée du bouclier électrique */
  shieldTime: number;
  /** La taille de la flaque d'huile (où elle fait glisser, son dessin) */
  oilSize: number;
}

export const NO_BOOST: Readonly<WeaponBoost> = {
  missileSpeed: 1,
  rockBlast: 1,
  shurikenSpeed: 1,
  shieldTime: 1,
  oilSize: 1,
};

/**
 * Le barème (sobre : jamais plus du double) : le facteur de chaque arme selon son
 * permis [aucun, débutant, majeur, maître], et ce qu'il touche
 */
export const WEAPON_UPGRADES: Readonly<
  Record<WeaponId, { stat: keyof WeaponBoost; factors: readonly number[] }>
> = {
  // (missile : 5 px/pas → 6,25 / 7,5 / 8,75)
  missile: { stat: "missileSpeed", factors: [1, 1.25, 1.5, 1.75] },
  // (rocher : souffle de 34 px → 39 / 44 / 51)
  rock: { stat: "rockBlast", factors: [1, 1.15, 1.3, 1.5] },
  // (shuriken : 4,5 px/pas → 5,2 / 5,9 / 6,75)
  shuriken: { stat: "shurikenSpeed", factors: [1, 1.15, 1.3, 1.5] },
  // (huile : flaque de 8 px de rayon → 10 / 12 / 14)
  oil: { stat: "oilSize", factors: [1, 1.25, 1.5, 1.75] },
  // (bouclier : 10 s → 12,5 / 15 / 20)
  shield: { stat: "shieldTime", factors: [1, 1.25, 1.5, 2] },
};

/** Les permis de chaque arme (0 à 3) */
export type PermitLevels = Readonly<Record<WeaponId, PermitLevel>>;

export const NO_PERMITS: PermitLevels = {
  missile: 0,
  rock: 0,
  shuriken: 0,
  oil: 0,
  shield: 0,
};

/** Les armes améliorées par ces permis */
export function weaponBoost(levels: PermitLevels): WeaponBoost {
  const boost: WeaponBoost = { ...NO_BOOST };
  for (const weapon of WEAPONS) {
    const { stat, factors } = WEAPON_UPGRADES[weapon];
    boost[stat] = factors[levels[weapon]] ?? 1;
  }
  return boost;
}

/** Le facteur d'une arme à un permis (« ×1,25 ») */
export function upgradeFactor(weapon: WeaponId, level: PermitLevel): number {
  return WEAPON_UPGRADES[weapon].factors[level] ?? 1;
}

/** Où l'on joue : l'île en solo, une partie en ligne, une course à part (classée) */
export type PlayContext = "island" | "online" | "classic";

/**
 * Les armes du joueur là où il joue : améliorées sur l'île en solo, de base en ligne
 * et dans les courses à part (l'équité)
 */
export function boostFor(
  context: PlayContext,
  levels: PermitLevels
): WeaponBoost {
  return context === "island" ? weaponBoost(levels) : { ...NO_BOOST };
}

/** L'id de l'examen d'une arme à un niveau */
export function examId(weapon: WeaponId, level: ExamLevel): string {
  return `exam-${weapon}-${level}`;
}

/**
 * Les permis gagnés : pour chaque arme, ceux donnés d'ailleurs (le prélude : `grants`)
 * puis chaque examen suivant réussi au bronze (dans l'ordre : le majeur après le
 * débutant)
 */
export function permitLevels(
  medals: Readonly<Record<string, number>>,
  grants: Readonly<Partial<Record<WeaponId, PermitLevel>>> = {}
): PermitLevels {
  const levels = { ...NO_PERMITS } as Record<WeaponId, PermitLevel>;
  for (const weapon of WEAPONS) {
    let level = grants[weapon] ?? 0;
    while (
      level < 3 &&
      (medals[examId(weapon, (level + 1) as ExamLevel)] ?? 0) >= 1
    ) {
      level = (level + 1) as PermitLevel;
    }
    levels[weapon] = level;
  }
  return levels;
}

/**
 * L'examen proposé au plot d'une arme : le prochain permis, ou le maître (pour l'or)
 * une fois tous obtenus
 */
export function nextExam(weapon: WeaponId, levels: PermitLevels): ExamLevel {
  return Math.min(3, levels[weapon] + 1) as ExamLevel;
}

/** Un examen fermé : le permis d'avant manque (sa clé i18n), null : ouvert */
export function examLocked(
  weapon: WeaponId,
  level: ExamLevel,
  levels: PermitLevels
): "ex.locked" | null {
  return levels[weapon] >= level - 1 ? null : "ex.locked";
}

// ---- La sauvegarde ----

/**
 * La clé de la sauvegarde de l'école (localStorage). Les MÉDAILLES des examens sont
 * celles des défis (retro-ng-kart.challenges.v1, comme les autres défis) ; ici, les
 * permis DONNÉS d'ailleurs : le prélude donne le missile débutant.
 *
 * Pour la fusion avec la branche du prélude : appeler
 * `WeaponSchoolService.grant("missile", 1)`, ou écrire dans cette clé
 * `{"version":1,"grants":{"missile":1}}` ; un drapeau booléen
 * `"missileBeginner": true` (ou `"prelude": {"missile": true}`) est aussi accepté.
 */
export const SCHOOL_STORAGE_KEY = "retro-ng-kart.weapon-school.v1";
export const SCHOOL_SAVE_VERSION = 1;

export interface SchoolSave {
  version: number;
  /** Les permis donnés d'ailleurs (le prélude), par arme */
  grants: Partial<Record<WeaponId, PermitLevel>>;
}

export function emptySchoolSave(): SchoolSave {
  return { version: SCHOOL_SAVE_VERSION, grants: {} };
}

/** Une sauvegarde lue (ou importée) remise au propre ; les drapeaux du prélude compris */
export function cleanSchoolSave(saved: unknown): SchoolSave {
  const save = emptySchoolSave();
  if (!saved || typeof saved !== "object") {
    return save;
  }
  const data = saved as {
    grants?: Record<string, unknown>;
    missileBeginner?: unknown;
    prelude?: { missile?: unknown };
  };
  for (const weapon of WEAPONS) {
    const value = data.grants?.[weapon];
    if (
      Number.isInteger(value) &&
      (value as number) >= 1 &&
      (value as number) <= 3
    ) {
      save.grants[weapon] = value as PermitLevel;
    }
  }
  // (le prélude : « permis missile débutant obtenu », sous l'une ou l'autre forme)
  if (data.missileBeginner === true || data.prelude?.missile === true) {
    save.grants.missile = Math.max(1, save.grants.missile ?? 0) as PermitLevel;
  }
  return save;
}
