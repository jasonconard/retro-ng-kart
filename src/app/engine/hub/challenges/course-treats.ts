import type { IslandStrip } from "../hub-platforms";
import { COURSE_TREATS_DATA } from "./course-treats.data";

/**
 * LES PLAISIRS DES DÉFIS À TRAJET (2026-12-29) : ce qu'on trouve le long d'un parcours.
 * Des mini-tremplins et des bosses de terre, toujours là, à prendre ou à contourner ; un
 * grand tremplin quand un raccourci saute par-dessus un trou ; des pièces, sorties pendant
 * le défi seulement. Leurs places viennent des outils (tools/challenges/draw-trial.ts,
 * plan-treats.ts) : rien n'est calculé ici.
 */
export interface CourseTreats {
  /** Les mini-tremplins, dessinés comme ceux des courses (race-treats-view.ts) */
  hops?: readonly IslandStrip[];
  /** Les bosses de terre : une montée puis une descente chacune, dans l'ordre */
  bumps?: readonly IslandStrip[];
  /** Le grand tremplin d'un raccourci (celui des sauts : challenge-courses.ts RAMP) */
  vaults?: readonly IslandStrip[];
  /** x, y, la hauteur où elle flotte */
  coins: readonly (readonly [number, number, number])[];
}

/** Par défi (challenge-catalog.ts : son identifiant) */
export const COURSE_TREATS: Readonly<Record<string, CourseTreats>> =
  COURSE_TREATS_DATA;

/** Tout ce sur quoi le kart roule (hub-platforms.ts) */
export const courseTreatStrips = (): IslandStrip[] =>
  Object.values(COURSE_TREATS).flatMap(({ hops, bumps, vaults }) => [
    ...(hops ?? []),
    ...(bumps ?? []),
    ...(vaults ?? []),
  ]);
