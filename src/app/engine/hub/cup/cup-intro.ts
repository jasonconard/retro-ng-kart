import type { Vector3 } from "three";

/**
 * Le court plan de caméra avant une course de coupe : elle arrive par la piste, en
 * hauteur, tournée vers la grille, puis passe à côté du kart. Une coupe franche rend la
 * vue du joueur, et le décompte part.
 */
export const INTRO_TIME = 3600;
/** La fin du premier plan (ms) */
export const INTRO_CUT = 2300;
/** Le premier plan : de si loin à si près de la grille, le long de la ligne (px) */
const FAR = 230;
const NEAR = 70;
const HIGH = 46;
const LOW = 16;
/** Au-dessus du sol et des décors, au moins (px) */
const CLEAR = 5;

type At = { x: number; y: number };

/** Le point de la ligne à `distance` px de son début (une boucle) */
export function alongLine(points: readonly At[], distance: number, out: At) {
  let left = distance;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const step = Math.hypot(b.x - a.x, b.y - a.y);
    if (step >= left && step > 0) {
      out.x = a.x + ((b.x - a.x) * left) / step;
      out.y = a.y + ((b.y - a.y) * left) / step;
      return out;
    }
    left -= step;
  }
  out.x = points[0].x;
  out.y = points[0].y;
  return out;
}

const spot: At = { x: 0, y: 0 };

/**
 * La caméra et ce qu'elle regarde (repère de la scène : -y de la carte), `ms` après le
 * début. `kart` : dans la scène, son cap en radians ; `ground` : le haut du sol
 */
export function introShot(
  ms: number,
  kart: { x: number; y: number; z: number; heading: number },
  line: readonly At[],
  ground: (x: number, y: number) => number,
  position: Vector3,
  target: Vector3
) {
  if (ms < INTRO_CUT && line.length > 1) {
    const t = Math.min(1, Math.max(0, ms / INTRO_CUT));
    const ease = t * t * (3 - 2 * t);
    alongLine(line, FAR + (NEAR - FAR) * ease, spot);
    position.set(spot.x, -spot.y, kart.z + HIGH + (LOW - HIGH) * ease);
    target.set(kart.x, kart.y, kart.z + 3);
  } else {
    const t = (ms - INTRO_CUT) / (INTRO_TIME - INTRO_CUT);
    const c = Math.cos(kart.heading);
    const s = Math.sin(kart.heading);
    const ahead = 13 - 6 * t;
    position.set(
      kart.x + c * ahead - s * 7,
      kart.y + s * ahead + c * 7,
      kart.z + 3.2
    );
    target.set(kart.x, kart.y, kart.z + 2.2);
  }
  const floor = ground(position.x, position.y);
  if (Number.isFinite(floor)) {
    // (un tablier loin au-dessus du kart ne la soulève pas au-delà du plan)
    position.z = Math.max(position.z, Math.min(floor, kart.z + 90) + CLEAR);
  }
}
