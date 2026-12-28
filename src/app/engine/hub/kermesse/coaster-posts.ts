import { START_LANE } from "../prelude/fair-catalog";
import { STAND_ARENAS } from "../prelude/fair-stands";
import { PRELUDE_COURSES } from "../prelude/prelude-courses.data";
import { cragAt } from "../progression/climber";
import { STATION, RAIL, RAIL_STEP, besideRail } from "./coaster-track";
import {
  COLISEUM,
  FLOOR,
  LOTTERY,
  POND,
  POSTS,
  WHEEL,
  kermesseCrags,
  offWays,
} from "./kermesse-layout";

/**
 * Les poteaux du Grand Tour : deux jambes écartées sous la voie, là où elles ne gênent
 * ni une allée, ni une piste, ni un stand, ni une arène ; ailleurs la voie enjambe
 */
export interface Trestle {
  /** La voie, là-haut */
  x: number;
  y: number;
  h: number;
  way: number;
  bank: number;
  feet: readonly { x: number; y: number }[];
}
/** Entre deux poteaux (px) ; un kart passe dessous à partir de cette hauteur */
const EVERY = 56;
const LEG = 1.3;

const crags = kermesseCrags();
const jump = PRELUDE_COURSES.jump;

/** Un pied de poteau peut se planter là */
export function legFits(x: number, y: number): boolean {
  return (
    offWays(x, y) > 7 &&
    STAND_ARENAS.every(
      (one) => Math.hypot(x - one.x, y - one.y) > one.radius + 32
    ) &&
    Math.hypot(x - COLISEUM.x, y - COLISEUM.y) > COLISEUM.outer + 5 &&
    Math.hypot(x - POND.x, y - POND.y) > POND.r + 10 &&
    Math.hypot(x - LOTTERY.x, y - LOTTERY.y) > LOTTERY.r + 12 &&
    Math.hypot(x - WHEEL.x, y - WHEEL.y) > 40 &&
    (!jump || Math.hypot(x - jump.start.x, y - jump.start.y) > 60) &&
    (Math.abs(y - START_LANE.y) > 30 ||
      x < START_LANE.x - 40 ||
      x > START_LANE.x + START_LANE.length) &&
    crags.every((crag) => !(cragAt(crag, x, y) > FLOOR + 1)) &&
    POSTS.every((one) => Math.hypot(x - one.x, y - one.y) > one.r + 12)
  );
}

export const TRESTLES: readonly Trestle[] = (() => {
  const list: Trestle[] = [];
  const every = Math.round(EVERY / RAIL_STEP);
  for (let k = every; k < RAIL.length - every / 2; k += every) {
    // (un peu avant ou après, si la place est prise)
    for (const shift of [0, 3, -3, 5, -5]) {
      const pose = RAIL[k + shift];
      if (Math.hypot(pose.x - STATION.x, pose.y - STATION.y) < 50) {
        break;
      }
      const spread = 4 + (pose.h - FLOOR) * 0.09;
      const feet = [-1, 1].map((s) => {
        const { x, y } = besideRail({ ...pose, bank: 0 }, s * spread, 0);
        return { x, y };
      });
      if (feet.every(({ x, y }) => legFits(x, y))) {
        const { x, y, h, way, bank } = pose;
        list.push({ x, y, h, way, bank, feet });
        break;
      }
    }
  }
  return list;
})();

const legs = TRESTLES.flatMap((one) => one.feet);
const SKIN = 5;

/** Un kart contre une jambe ? (le quai, bas, se monte par sa rampe) */
export const coasterSolid = (x: number, y: number, h: number): boolean =>
  h < FLOOR + 30 &&
  legs.some(
    (leg) =>
      Math.abs(x - leg.x) < LEG + SKIN &&
      Math.abs(y - leg.y) < LEG + SKIN &&
      Math.hypot(x - leg.x, y - leg.y) < LEG + SKIN
  );
