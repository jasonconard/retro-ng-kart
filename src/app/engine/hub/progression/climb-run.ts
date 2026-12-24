import type { CarnetRegionId } from "../carnet/carnet-catalog";
import type { CourseGate, TrialCourse } from "../challenges/challenge-courses";
import { ClimbSite, climbSite, onMap, TERRACES, wayOf } from "./climb-sites";

/**
 * Le DÉFI D'ASCENSION : monter à l'Ermitage des Cimes contre la montre, les griffes aux
 * roues. Un contre-la-montre pour le reste (portes, arrivée, fantôme : TrialProgress) ;
 * il ne s'ouvre qu'avec la capacité, et ne réveille aucun boss.
 */
export interface ClimbRun extends TrialCourse {
  id: string;
  region: CarnetRegionId;
  name: string;
  nameEn: string;
  /** Le temps (s) d'une montée propre en 100cc, sans turbo : jouée en jeu, 27,0 (climb-sites.spec.ts) */
  time: number;
}

/**
 * Ses médailles : ce temps, tant de fois (plusieurs décrochés, un décroché, quelques
 * hésitations). Un pilote distrait met de 40 à 74 s (climb-sites.spec.ts)
 */
export const CLIMB_MEDALS = [3.2, 2.1, 1.35] as const;

/** Une porte sur un replat (repère du lieu), passée dans le sens `turn` */
function gate(
  site: ClimbSite,
  x: number,
  y: number,
  z: number,
  turn: number,
  half: number
): CourseGate {
  return {
    ...onMap(site, x, y),
    z: site.base + z,
    rotation: wayOf(site, turn),
    half,
  };
}

function ermitageRun(): ClimbRun {
  const site = climbSite("ermitage");
  const [T1, T2, T3, T4] = TERRACES;
  const start = { x: 0, y: -88 };
  const gates = [
    gate(site, 0, 28, T1, 0, 34),
    gate(site, 138, 278, T2, 90, 34),
    gate(site, -155, 330, T3, 0, 32),
  ];
  const finish = gate(site, -48, 455, T4, -90, 32);
  const line: [number, number][] = [
    [start.x, start.y],
    [0, 28],
    [215, 160],
    [215, 278],
    [138, 278],
    [-155, 230],
    [-155, 330],
    [-140, 455],
    [-48, 455],
  ];
  const path = line.map(([x, y]): [number, number] => {
    const at = onMap(site, x, y);
    return [at.x, at.y];
  });
  let length = T4;
  for (let k = 1; k < path.length; k++) {
    length += Math.hypot(
      path[k][0] - path[k - 1][0],
      path[k][1] - path[k - 1][1]
    );
  }
  return {
    id: "ascension-ermitage",
    region: "montagne",
    name: "Ascension de l'Ermitage des Cimes",
    nameEn: "Climb to the Hermitage of the Peaks",
    from: "Pied de l'Ermitage",
    to: "Ermitage des Cimes",
    start: { ...onMap(site, start.x, start.y), rotation: site.way },
    gates,
    finish,
    path,
    length: Math.round(length),
    time: 27,
  };
}

export const CLIMB_RUNS: readonly ClimbRun[] = [ermitageRun()];
