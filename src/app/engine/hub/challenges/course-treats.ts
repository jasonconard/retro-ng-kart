import type { IslandStrip } from "../hub-platforms";
import { COURSE_TREATS_DATA } from "./course-treats.data";

/**
 * LES PLAISIRS DES DÉFIS À TRAJET (2026-12-29) : ce qu'on trouve le long d'un parcours.
 * Des mini-tremplins et des bosses de terre, à prendre ou à contourner ; un grand
 * tremplin quand un raccourci saute par-dessus un trou ; des pièces, sorties pendant le
 * défi seulement. Ceux des duels et des contre-la-montre (`duringRun`) ne sont là que
 * pendant leur défi, comme leurs portes ; ceux des itinéraires, toujours. Leurs places viennent des outils (tools/challenges/draw-trial.ts,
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

/** Ses tremplins ne se voient, et ne portent le kart, que pendant le défi */
export const duringRun = (id: string): boolean => /^(duel|trial)-/.test(id);

/** Tout ce sur quoi le kart roule (hub-platforms.ts ; `only` : pendant ce défi) */
export const courseTreatStrips = (
  wanted: (id: string) => boolean = () => true
): IslandStrip[] =>
  Object.entries(COURSE_TREATS)
    .filter(([id]) => wanted(id))
    .flatMap(([id, { hops, bumps, vaults }]) => {
      const strips = [...(hops ?? []), ...(bumps ?? []), ...(vaults ?? [])];
      return duringRun(id)
        ? strips.map((strip) => ({ ...strip, only: id }))
        : strips;
    });

/** Les mini-tremplins toujours là (les autres : avec les portes de leur défi) */
export const standingHops = (): IslandStrip[] =>
  Object.entries(COURSE_TREATS).flatMap(([id, { hops }]) =>
    duringRun(id) ? [] : (hops ?? [])
  );
