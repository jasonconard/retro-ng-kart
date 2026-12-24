import { type Challenge, CHALLENGES } from "../challenge-catalog";
import { gatePosts } from "../challenge-courses";
import { CHALLENGE_SIGNS } from "../challenge-signs.data";
import {
  courseFaults,
  freeAt,
  pathFreeAt,
  TRIAL_GRADE,
} from "../course-planner";
import type { PlanGround } from "../course-planner";
import { amidRoad, laneTrouble } from "../roadside";
import { themeFaults } from "../theme-planner";
import type { TakenSpot } from "./challenge-spots";

/**
 * La relecture d'un défi (2026-12-25) : ce qui ne va pas dans la place de son départ, de
 * son panneau, de son donneur, de ses portes et de ses objets. Vide : rien. `ground`
 * connaît les données de l'île (domaines fermés, sites, boss, solides, eau), `spots` ce
 * que le jeu y pose (challenge-spots.ts).
 */
export function auditChallenge(
  ground: PlanGround,
  spots: readonly TakenSpot[],
  challenge: Challenge
): string[] {
  const faults: string[] = [];
  const { start, theme } = challenge;
  if (!start || challenge.kind === "climb") {
    return faults;
  }
  const at = (x: number, y: number) => `(${Math.round(x)}, ${Math.round(y)})`;
  const isRoute = challenge.kind === "route";
  // Le départ : au sec, dégagé, hors des domaines ; à côté de la route, pas au milieu
  const standing = isRoute ? pathFreeAt : freeAt;
  if (!standing(ground, start.x, start.y, TRIAL_GRADE)) {
    faults.push(`départ gêné ${at(start.x, start.y)}`);
  }
  // (rien devant le nez du kart : il s'élance tout droit)
  const barred = laneTrouble(
    ground,
    { x: start.x, y: start.y, rotation: challenge.rotation },
    challenge.kind === "jump" || !!theme?.course.ramps
  );
  if (barred > 0) {
    faults.push(`un solide à ${barred} px devant le départ`);
  }
  if (!isRoute && amidRoad(ground, start.x, start.y)) {
    faults.push(`départ au milieu de la route ${at(start.x, start.y)}`);
  }
  for (const other of CHALLENGES) {
    if (other.id > challenge.id && other.start) {
      const d = Math.hypot(other.start.x - start.x, other.start.y - start.y);
      if (d < 160) {
        faults.push(
          `départ collé à celui de ${other.id} (${Math.round(d)} px)`
        );
      }
    }
  }
  // Le panneau : au sec, hors des murs et de la route, pas sur le donneur
  const sign = CHALLENGE_SIGNS[challenge.id];
  if (sign) {
    const [x, y] = sign;
    if (!pathFreeAt(ground, x, y, TRIAL_GRADE + 0.1) || ground.road(x, y)) {
      faults.push(`panneau gêné ${at(x, y)}`);
    }
    if (Math.hypot(x - start.x, y - start.y) > 110) {
      faults.push(`panneau loin du départ ${at(x, y)}`);
    }
  } else {
    faults.push("pas de panneau");
  }
  // Le parcours et ce qu'il croise
  const { trial, drift, jump } = challenge;
  if (drift) {
    faults.push(...courseFaults(ground, "drift", drift));
  }
  if (jump) {
    faults.push(...courseFaults(ground, "jump", jump));
  }
  if (trial && !isRoute) {
    faults.push(...courseFaults(ground, "trial", trial));
  }
  if (theme) {
    faults.push(...themeFaults(ground, theme.course));
  }
  // (rien sur toute la largeur d'une route : un tremplin, une cible, un objet)
  const ramps = [...(jump ? [jump.ramp] : []), ...(theme?.course.ramps ?? [])];
  for (const ramp of ramps) {
    if (
      ground.road(ramp.a[0], ramp.a[1]) ||
      ground.road(ramp.b[0], ramp.b[1])
    ) {
      faults.push(`tremplin sur la route ${at(ramp.a[0], ramp.a[1])}`);
    }
  }
  const route = trial ?? theme?.course.route;
  for (const gate of route ? [...route.gates, route.finish] : []) {
    for (const [x, y] of gatePosts(gate)) {
      if (amidRoad(ground, x, y)) {
        faults.push(`poteau au milieu de la route ${at(x, y)}`);
      }
    }
  }
  const points: [string, number, number][] = [
    ["départ", start.x, start.y],
    ...(drift?.gates ?? []).map((g): [string, number, number] => [
      "porte",
      g.x,
      g.y,
    ]),
    ...(jump?.targets ?? []).map((t): [string, number, number] => [
      "cible",
      t.x,
      t.y,
    ]),
    ...ramps.map((r): [string, number, number] => ["tremplin", r.a[0], r.a[1]]),
    ...(route ? [...route.gates, route.finish] : []).map(
      (g): [string, number, number] => ["porte", g.x, g.y]
    ),
    ...(theme?.course.items ?? []).map((i): [string, number, number] => [
      "objet",
      i.x,
      i.y,
    ]),
    ...(theme?.course.pads ?? []).map((p): [string, number, number] => [
      "cible",
      p.x,
      p.y,
    ]),
    ...(theme
      ? [
          ["donneur", theme.course.npc.x, theme.course.npc.y] as [
            string,
            number,
            number,
          ],
        ]
      : []),
  ];
  for (const [what, x, y] of points) {
    for (const spot of spots) {
      if (Math.hypot(spot.x - x, spot.y - y) < spot.r) {
        faults.push(`${what} ${at(x, y)} dans : ${spot.what}`);
      }
    }
  }
  return faults;
}
