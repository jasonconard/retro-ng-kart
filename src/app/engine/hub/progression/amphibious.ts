import type { Racer } from "../../models/racer";

/**
 * LE KART AMPHIBIE (la première capacité, abilities.ts) : sur l'eau liquide (lacs,
 * rivières, mer), un kart qui l'a (Racer.floats) ne coule plus : deux bouées se
 * gonflent (kart3d.ts), la surface est son sol, un peu plus lente que la terre
 * (FLOAT_GROUND) et glissante (FLOAT_GRIP) ; sauts, dérapages et turbos gardés.
 * Au bord de la carte, un courant le ramène vers l'île (seaCurrent). Pur.
 */

/**
 * Le « sol » de l'eau (TerrainProvider.ground) : la prairie a le même, soit environ
 * 85 % de la vitesse sur route (0,85 n'en donnerait que 72 %)
 */
export const FLOAT_GROUND = 0.92;
/** L'adhérence sur l'eau (1 : sol sec ; la glace 0,28) : il part un peu en glisse */
export const FLOAT_GRIP = 0.2;
/** L'eau plus profonde que ça porte le kart (part de profondeur, waterDepth) */
export const FLOAT_DEPTH = 0.15;
/** Il ne s'enfonce que de ça (parts de profondeur) : ses bouées à moitié dans l'eau */
export const FLOAT_SUNK = 0.3;
/** Le courant commence à cette distance du bord de la carte (px) */
export const CURRENT_REACH = 900;
/** Le courant tout au bord (part de la vitesse de pointe du kart : il gagne) */
export const CURRENT_TOP = 1.3;
/** Les bouées se gonflent (se dégonflent) en ce temps (ms) */
export const FLOAT_INFLATE = 260;

/** Un kart porté par l'eau de cette profondeur (0 : à terre) */
export function floatsOn(
  racer: Pick<Racer, "floats" | "airborne">,
  depth: number
): boolean {
  return racer.floats && !racer.airborne && depth >= FLOAT_DEPTH;
}

/** Le courant d'un axe : vers l'intérieur, de plus en plus fort près du bord */
function axisCurrent(at: number, size: number): number {
  const edge = Math.min(at, size - at);
  if (edge >= CURRENT_REACH) {
    return 0;
  }
  const t = 1 - Math.max(0, edge) / CURRENT_REACH;
  return (at < size / 2 ? 1 : -1) * CURRENT_TOP * t * t;
}

/**
 * Le courant du large en (x, y) d'une carte de `width` × `height` px, en parts de la
 * vitesse de pointe du kart : nul près de l'île, plus fort que le moteur au bord
 */
export function seaCurrent(
  x: number,
  y: number,
  width: number,
  height: number
): { x: number; y: number } {
  return { x: axisCurrent(x, width), y: axisCurrent(y, height) };
}

// ---- Les vagues sous le kart (la mer, HubWater.rideHeight) ----

/**
 * À flot, il quitte la vague quand sa montée faiblit d'au moins autant en un tick (px
 * par tick, chaque tick) : juste avant la crête, encore lancé (à terre : TAKE_OFF_GAP)
 */
export const CREST_BREAK = 0.008;
/** Il ne décolle que s'il montait au moins si vite (px par tick) : pas au calme */
export const CREST_RISE = 0.2;
/** La crête le lance : sa vitesse de montée multipliée d'autant (MAX_RISE au plus) */
export const CREST_LAUNCH = 1.3;
/** L'inclinaison montrée : la pente de l'eau un peu forcée, et sa limite (rad) */
const TILT_GAIN = 1.4;
const TILT_MAX = 0.5;

/** L'inclinaison d'un kart sur une pente d'eau (hauteur / distance), en radians */
export function waveTilt(slope: number): number {
  const tilt = Math.atan(slope) * TILT_GAIN;
  return Math.max(-TILT_MAX, Math.min(TILT_MAX, tilt));
}
