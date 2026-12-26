import { COURSES } from "../challenge-courses";
import { ROUTE_COURSES } from "../route-courses";
import { ThemeCourse, allThemes } from "../theme-courses";

type Point = [number, number];

/** Les points de chaque parcours de défi (là où l'on roule) : rien ne s'y pose */
export function drivenPoints(): Point[] {
  const at = ({ x, y }: { x: number; y: number }): Point => [x, y];
  const themes = (theme: ThemeCourse): Point[] => [
    ...((theme.route?.path ?? []) as readonly Point[]),
    ...(theme.route?.gates ?? []).map(at),
    ...(theme.pads ?? []).map(at),
    ...(theme.items ?? []).map(at),
    ...(theme.ramps ?? []).flatMap((r): Point[] => [
      [r.a[0], r.a[1]],
      [r.b[0], r.b[1]],
    ]),
  ];
  return [
    ...allThemes().flatMap(themes),
    ...ROUTE_COURSES.flatMap((route) => route.path as readonly Point[]),
    ...Object.values(COURSES).flatMap((zone): Point[] => [
      ...((zone?.trial?.path ?? []) as readonly Point[]),
      ...(zone?.drift?.gates ?? []).map(at),
      ...(zone?.jump?.targets ?? []).map(at),
    ]),
  ];
}
