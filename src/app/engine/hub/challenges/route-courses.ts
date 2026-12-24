import type { CarnetRegionId } from "../carnet/carnet-catalog";
import type { TrialCourse } from "./challenge-courses";
import { ROUTE_COURSES_DATA } from "./route-courses.data";

/**
 * Les ITINÉRAIRES (le joueur, 2026-12-24) : aller d'un lieu à un autre par les vraies
 * routes et sentiers de l'île, contre la montre, des flèches peintes au sol le long du
 * plus court chemin (hub-route-arrows.ts). Un contre-la-montre pour le reste (portes à
 * passer, arrivée, fantôme : TrialProgress), en plus du socle des zones : ils ne
 * réveillent aucun boss.
 *
 * Générés depuis les routes de l'île par tools/challenges/plan-routes.ts
 * (route-planner.ts) dans route-courses.data.ts ; contrôlés sur les données de l'île
 * par route-planner.spec.ts.
 */

/** Un point d'un tracé : x, y, la hauteur de la chaussée, la demi-largeur de la route */
export type RoutePoint = [number, number, number, number];

/** Un itinéraire tel que généré */
export interface RouteData extends Omit<TrialCourse, "path"> {
  id: string;
  /** La zone de son départ */
  region: CarnetRegionId;
  points: RoutePoint[];
  /** Le temps (s) d'une conduite propre en 100cc (route-planner.ts routeTime) */
  time: number;
}

export interface RouteCourse extends RouteData, TrialCourse {}

/** Tous les itinéraires de l'île */
export const ROUTE_COURSES: readonly RouteCourse[] = ROUTE_COURSES_DATA.map(
  (route) => ({
    ...route,
    path: route.points.map(([x, y]): [number, number] => [x, y]),
  })
);
