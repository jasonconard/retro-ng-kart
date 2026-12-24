/**
 * Le kart penché avec le sol : le nez levé en montée, baissé en descente, couché dans
 * un dévers. Ce qu'on voit seulement : la conduite n'en dépend pas.
 */

/** px : le sol est lu à cette distance devant et derrière le kart, et de côté */
const PROBE_AHEAD = 8;
const PROBE_SIDE = 6;
/** Plus raide que ça (hauteur / distance), ce n'est pas une pente : un mur, un bord */
const STEEPEST = 1.3;
/** px : une chute plus haute est un bord, le sol s'y arrête */
const EDGE_DROP = 12;
/** L'inclinaison la plus forte (rad) */
export const TILT_MAX = 0.6;
/** En l'air : le nez suit le vol, en plus doux */
const FLIGHT_SHARE = 0.6;
const FLIGHT_MAX = 0.35;
/** ms : le temps qu'il met à suivre la pente */
const SMOOTHING = 100;

export interface Tilt {
  /** Le nez levé (rad) */
  pitch: number;
  /** Son côté gauche levé (rad) */
  roll: number;
}

/** Le sol tel qu'un kart y va, de proche en proche (hub-tunnels.ts) */
export interface TiltGround {
  heightToward(
    x: number,
    y: number,
    h: number,
    tx: number,
    ty: number,
    drop?: number
  ): number;
}

const clamp = (value: number, most: number) =>
  Math.max(-most, Math.min(most, value));

/** La pente entre deux points de part et d'autre du kart ; un mur d'un côté : l'autre */
function slope(rise: number, fall: number, reach: number): number {
  const sides = [rise / reach, fall / reach].filter(
    (s) => Math.abs(s) <= STEEPEST
  );
  return sides.length > 0 ? sides.reduce((a, b) => a + b) / sides.length : 0;
}

/** L'inclinaison du sol sous un kart en (x, y), haut de `h`, tourné de `rotation` (°) */
export function groundTilt(
  ground: TiltGround,
  x: number,
  y: number,
  h: number,
  rotation: number
): Tilt {
  const angle = (rotation * Math.PI) / 180;
  // (sur la carte : devant (sin, cos), sa gauche (cos, -sin))
  const ax = Math.sin(angle);
  const ay = Math.cos(angle);
  const rise = (along: number, left: number) =>
    ground.heightToward(
      x,
      y,
      h,
      x + ax * along + ay * left,
      y + ay * along - ax * left,
      EDGE_DROP
    ) - h;
  const pitch = slope(
    rise(PROBE_AHEAD, 0),
    -rise(-PROBE_AHEAD, 0),
    PROBE_AHEAD
  );
  const roll = slope(rise(0, PROBE_SIDE), -rise(0, -PROBE_SIDE), PROBE_SIDE);
  return {
    pitch: clamp(Math.atan(pitch), TILT_MAX),
    roll: clamp(Math.atan(roll), TILT_MAX),
  };
}

/** Le nez d'un kart en l'air : le long de son vol (px par tick) */
export function flightPitch(vz: number, speed: number): number {
  return clamp(
    Math.atan(vz / Math.max(0.5, Math.abs(speed))) * FLIGHT_SHARE,
    FLIGHT_MAX
  );
}

/** Rapproche l'inclinaison montrée de celle voulue (null : à plat) */
export function easeTilt(shown: Tilt, target: Tilt | null, delta: number) {
  const k = 1 - Math.exp(-delta / SMOOTHING);
  shown.pitch += ((target?.pitch ?? 0) - shown.pitch) * k;
  shown.roll += ((target?.roll ?? 0) - shown.roll) * k;
}
