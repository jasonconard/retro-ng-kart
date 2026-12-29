import { DRAWN_DUELS } from "./duel-courses.data";
import type { CarnetRegionId } from "../carnet/carnet-catalog";
import type { CourseStart, JumpCourse, TrialCourse } from "./challenge-courses";
import { THEME_COURSES_DATA } from "./theme-courses.data";
import { THEME_OVERRIDES } from "./theme-overrides";

/**
 * Les parcours des défis THÉMATIQUES (étape 2 des défis, 2026-12-22), en plus du
 * socle de chaque zone (challenge-courses.ts), posés sur l'île :
 *
 * - `route` : un tracé d'un lieu à un autre (portes et arrivée comme un
 *   contre-la-montre) : le duel contre le champion, la poursuite d'un fuyard, la fuite
 *   devant un danger qui avance, la livraison d'un colis fragile, le parcours de nuit
 *   ou de brouillard ;
 * - `rings` : des tremplins à la suite, un anneau en l'air au-dessus de chacun ;
 * - `pads` : des cibles où s'arrêter pile (précision) ;
 * - `items` : des objets éparpillés à ramasser (collecte).
 *
 * Chacun a son donneur (un PNJ debout à côté du départ, `npc`). Générés depuis la
 * carte par `tools/challenges/plan-themes.ts` (theme-planner.ts) dans
 * theme-courses.data.ts ; repris à la main dans theme-overrides.ts. Le contrôle de
 * chaque zone : theme-planner.spec.ts (sur les données de l'île).
 *
 * Avec eux, le RELAIS de chaque zone (le téléporteur ouvert quand ses trois défis du
 * socle ont le bronze : progression.ts).
 */

/** Les familles de défis thématiques (le joueur, 2026-12-21) */
export type ThemeFamily =
  | "duel"
  | "chase"
  | "escape"
  | "delivery"
  | "rings"
  | "precision"
  | "collect"
  | "night";

/** Un anneau en l'air : son milieu (x, y, hauteur), son rayon, son cap (degrés, kart) */
export interface ThemeRing {
  x: number;
  y: number;
  z: number;
  r: number;
  rotation: number;
}

/** Une cible où s'arrêter : son milieu, sa hauteur, son rayon */
export interface ThemePad {
  x: number;
  y: number;
  z: number;
  r: number;
}

/** Un objet à ramasser : où, sa hauteur au sol */
export interface ThemeItem {
  x: number;
  y: number;
  z: number;
}

/** Un PNJ posé : son pied, son cap (degrés du kart : il regarde par là) */
export interface ThemeSpot {
  x: number;
  y: number;
  rotation: number;
}

export interface ThemeCourse {
  /** Son id (unique : `${famille}-${zone}`) */
  id: string;
  family: ThemeFamily;
  start: CourseStart;
  /** Le donneur du défi (ou le champion garé) */
  npc: ThemeSpot;
  route?: TrialCourse;
  /**
   * Le sol à chaque point du tracé (island.ground, 2 décimales : 1 la route, 0,84 le
   * sable) : le rival, le fuyard et le front y ralentissent comme le kart
   */
  grip?: number[];
  /** Les tremplins (chacun : élan, tremplin, atterrissage) et leurs anneaux */
  ramps?: JumpCourse["ramp"][];
  rings?: ThemeRing[];
  pads?: ThemePad[];
  items?: ThemeItem[];
}

export interface ZoneThemes {
  themes: ThemeCourse[];
  /** Le relais de la zone (son pied) */
  relay?: { x: number; y: number };
}

/** Les parcours thématiques de toutes les zones : générés, repris à la main par-dessus */
export const THEME_COURSES: Readonly<
  Partial<Record<CarnetRegionId, ZoneThemes>>
> = withDrawnDuels(applyThemeOverrides(THEME_COURSES_DATA, THEME_OVERRIDES));

/** Les duels redessinés en longues courbes (2026-12-29) à la place des générés */
function withDrawnDuels(
  zones: Partial<Record<CarnetRegionId, ZoneThemes>>
): Partial<Record<CarnetRegionId, ZoneThemes>> {
  return Object.fromEntries(
    Object.entries(zones).map(([region, zone]) => [
      region,
      {
        ...zone,
        themes: zone.themes.map((theme) => {
          const drawn = DRAWN_DUELS[theme.id];
          return drawn
            ? { ...theme, ...drawn, start: drawn.route.start }
            : theme;
        }),
      },
    ])
  );
}

export function applyThemeOverrides(
  generated: Partial<Record<CarnetRegionId, ZoneThemes>>,
  overrides: Partial<
    Record<
      CarnetRegionId,
      { themes?: ThemeCourse[]; relay?: ZoneThemes["relay"] }
    >
  >
): Partial<Record<CarnetRegionId, ZoneThemes>> {
  const out: Partial<Record<CarnetRegionId, ZoneThemes>> = {};
  const regions = new Set([
    ...Object.keys(generated),
    ...Object.keys(overrides),
  ] as CarnetRegionId[]);
  for (const region of regions) {
    const base = generated[region] ?? { themes: [] };
    const over = overrides[region];
    const themes = base.themes.map(
      (theme) => over?.themes?.find((t) => t.id === theme.id) ?? theme
    );
    for (const theme of over?.themes ?? []) {
      if (!themes.some((t) => t.id === theme.id)) {
        themes.push(theme);
      }
    }
    out[region] = { themes, relay: over?.relay ?? base.relay };
  }
  return out;
}

/** Tous les parcours thématiques, à plat */
export function allThemes(): ThemeCourse[] {
  return Object.values(THEME_COURSES).flatMap((zone) => zone?.themes ?? []);
}

/**
 * Le tremplin d'un défi d'anneaux : plus haut et plus lancé que celui du saut (le
 * vol passe dans l'anneau au-dessus de lui), son élan, l'atterrissage après lui
 */
export const RING_RAMP = { length: 64, height: 20, half: 26, launch: 1 };
/** L'anneau : à cette distance du bord (px), à cette hauteur au-dessus du bord, rayon */
export const RING_PLACE = { ahead: 96, lift: 21, r: 18 };
/** Une cible de précision : son rayon (px), ses anneaux (centre, milieu : part du rayon) */
export const PAD_RADIUS = 24;
