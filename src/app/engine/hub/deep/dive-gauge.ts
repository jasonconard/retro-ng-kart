import type { DiveBody, DiveWater } from "../progression/dive";

/** La profondeur montrée sous l'eau (pages/hub/deep/dive-hud.component.ts). Pur */
export interface DiveHud {
  /** Où est le kart, du fond (0) à la surface (1) */
  at: number;
  /** En course : où passe la route devant lui, sur la même échelle (null : balade) */
  aim: number | null;
  /** Il faut monter (1), descendre (-1), ou il est à la bonne hauteur (0) */
  way: -1 | 0 | 1;
}

/** Plus loin que ça de la hauteur visée (px) : la flèche s'allume */
export const AIM_ROOM = 13;
/** L'échelle va au moins jusque-là (px) : un haut-fond ne la fait pas trembler */
const LEAST = 60;
const round = (x: number) => Math.round(Math.max(0, Math.min(1, x)) * 50) / 50;

/**
 * La jauge d'un kart sous l'eau ; `aim` : la hauteur de la route devant lui (px), avec le
 * fond de son échelle. `last` : la dernière, rendue telle quelle si rien n'a changé
 */
export function diveGauge(
  body: Pick<DiveBody, "x" | "y" | "h">,
  water: DiveWater | null,
  aim: { h: number; low: number } | null,
  last: DiveHud | null
): DiveHud | null {
  if (!water) {
    return null;
  }
  const top = water.surface;
  const low = Math.min(aim?.low ?? water.floorAt(body.x, body.y), top - LEAST);
  const share = (h: number) => round((h - low) / (top - low));
  const at = share(body.h);
  const to = aim ? share(aim.h) : null;
  const gap = aim ? aim.h - body.h : 0;
  const way = Math.abs(gap) < AIM_ROOM ? 0 : gap > 0 ? 1 : -1;
  return last?.at === at && last.aim === to && last.way === way
    ? last
    : { at, aim: to, way };
}
