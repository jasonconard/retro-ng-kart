/** Un drift tiré de ses coins : une porte par longue courbe (draw-trial, plan-drifts) */
import type {
  CourseGate,
  DriftCourse,
} from "../../src/app/engine/hub/challenges/challenge-courses";
import type { HeightAt, Way } from "./way";

const round = (n: number) => Math.round(n * 10) / 10;

export function driftOf(
  way: Way,
  corners: readonly (readonly [number, number, number?])[],
  half: number,
  h: HeightAt
): DriftCourse {
  // (la porte d'un coin : au plus près de lui, puis un peu plus loin dans la courbe)
  const gates = corners.slice(1, -1).map(([x, y]): CourseGate => {
    const p = way.at(way.near(x, y) + 40);
    return {
      x: round(p.x),
      y: round(p.y),
      z: round(h(p.x, p.y)),
      rotation: round(p.rotation),
      half,
    };
  });
  return {
    start: {
      x: round(corners[0][0]),
      y: round(corners[0][1]),
      rotation: round(way.at(0).rotation),
    },
    gates,
    path: way.points(40).map(([x, y]) => [round(x), round(y)]),
  };
}
