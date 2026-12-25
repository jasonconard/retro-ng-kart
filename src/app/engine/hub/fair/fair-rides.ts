import { CAROUSEL, FLOOR, HUB_Z, RAMP, TARGET, WHEEL } from "./fair-layout";

/**
 * Les règles des manèges, pures : où sont les nacelles à cet angle, ce qui porte le kart,
 * ce qui l'arrête, de combien il est emporté. L'angle d'une nacelle : 0 en bas, un quart
 * de tour plus loin à l'est, un demi en haut.
 */

const TAU = Math.PI * 2;
/** Un kart un peu sous un plancher s'y pose encore (moins qu'une marche du sol) */
const CATCH = 5;
/**
 * Les barres s'ouvrent tant que le plancher est à moins de ça du plus bas, et du plus haut
 * (px) : en bas on monte et on descend, là-haut on s'élance dans le vide
 */
const OPEN = 4;
const LOWEST = FLOOR + WHEEL.low;
const HIGHEST = LOWEST + 2 * WHEEL.r;
/** Un kart plus haut que ça au-dessus du plancher passe les barres */
const RAIL = 5;

export interface Cabin {
  /** Dans le plan de la roue, depuis son milieu (px, > 0 : à l'est) */
  u: number;
  /** Son plancher (px au-dessus de la mer) */
  z: number;
}

export function cabinAt(angle: number, k: number, out: Cabin): Cabin {
  const a = angle + (k / WHEEL.cabins) * TAU;
  out.u = Math.sin(a) * WHEEL.r;
  out.z = HUB_Z - Math.cos(a) * WHEEL.r - WHEEL.hang;
  return out;
}

/** Un pas de la roue, du manège (radians), à 60 pas par seconde */
export const WHEEL_STEP = TAU / (WHEEL.lap * 60);
export const CAROUSEL_STEP = TAU / (CAROUSEL.lap * 60);

export class FairRides {
  /** Les angles d'à présent et d'un pas avant (le dessin va de l'un à l'autre) */
  wheel = 0;
  wheelBefore = 0;
  turn = 0;
  turnBefore = 0;
  private readonly cabin: Cabin = { u: 0, z: 0 };

  /** La nacelle qui a ce point sur son plancher, à cette hauteur (-1 : aucune) */
  aboard(x: number, y: number, h: number, reach = CATCH): number {
    if (Math.abs(y - WHEEL.y) > WHEEL.deep) {
      return -1;
    }
    const u = x - WHEEL.x;
    let best = -1;
    let top = -Infinity;
    for (let k = 0; k < WHEEL.cabins; k++) {
      const cabin = cabinAt(this.wheel, k, this.cabin);
      if (
        Math.abs(u - cabin.u) <= WHEEL.half &&
        h >= cabin.z - reach &&
        cabin.z > top
      ) {
        best = k;
        top = cabin.z;
      }
    }
    return best;
  }

  /** Le plancher sous un kart à cette hauteur (nacelle, manège), NaN : le sol de l'île */
  at(x: number, y: number, h: number): number {
    if (Math.abs(x - WHEEL.x) < WHEEL.r + WHEEL.half) {
      const k = this.aboard(x, y, h);
      if (k >= 0) {
        return cabinAt(this.wheel, k, this.cabin).z;
      }
    }
    return onCarousel(x, y) ? CAROUSEL.top : Number.NaN;
  }

  /** Une barre, un flanc de nacelle, le milieu du manège : le kart n'y passe pas */
  blocks(
    from: { x: number; y: number; h: number },
    x: number,
    y: number
  ): boolean {
    if (Math.abs(from.y - WHEEL.y) < 60 && Math.abs(from.x - WHEEL.x) < 180) {
      for (let k = 0; k < WHEEL.cabins; k++) {
        const { u, z } = cabinAt(this.wheel, k, this.cabin);
        if (from.h < z - CATCH || from.h > z + RAIL) {
          continue;
        }
        const inside = within(from.x, from.y, u);
        if (inside === within(x, y, u)) {
          continue;
        }
        // (par le nord et le sud ; jamais par les flancs)
        const open =
          barsOpen(z) &&
          Math.abs((inside ? x : from.x) - WHEEL.x - u) <= WHEEL.half;
        if (!open) {
          return true;
        }
      }
    }
    const away = Math.hypot(x - CAROUSEL.x, y - CAROUSEL.y);
    return (
      away < CAROUSEL.ring &&
      away < Math.hypot(from.x - CAROUSEL.x, from.y - CAROUSEL.y) &&
      from.h < CAROUSEL.top + 14
    );
  }

  /**
   * Un pas : la roue et le manège tournent, le kart posé dessus va avec eux (px, et
   * degrés de son cap) ; `cabin` : la nacelle qui le porte
   */
  tick(
    kart: { x: number; y: number; h: number; airborne: boolean },
    out: Carried
  ): Carried {
    this.wheelBefore = this.wheel;
    this.turnBefore = this.turn;
    out.dx = out.dy = out.turn = 0;
    out.cabin = kart.airborne ? -1 : this.aboard(kart.x, kart.y, kart.h);
    // (le kart pris un peu trop haut : il est au-dessus, pas dessus)
    if (out.cabin >= 0) {
      const before = cabinAt(this.wheel, out.cabin, this.cabin);
      const { u } = before;
      if (kart.h > before.z + 2) {
        out.cabin = -1;
      } else {
        out.dx = cabinAt(this.wheel + WHEEL_STEP, out.cabin, this.cabin).u - u;
      }
    }
    this.wheel += WHEEL_STEP;
    this.turn += CAROUSEL_STEP;
    if (this.wheel > TAU) {
      this.wheel -= TAU;
      this.wheelBefore -= TAU;
    }
    if (this.turn > TAU) {
      this.turn -= TAU;
      this.turnBefore -= TAU;
    }
    if (
      !kart.airborne &&
      onCarousel(kart.x, kart.y) &&
      Math.abs(kart.h - CAROUSEL.top) < 1
    ) {
      // (la carte a son y vers le sud : le plateau tourne avec le cap du kart)
      const [dx, dy] = [kart.x - CAROUSEL.x, kart.y - CAROUSEL.y];
      const [c, s] = [Math.cos(CAROUSEL_STEP), Math.sin(CAROUSEL_STEP)];
      out.dx = dx * c + dy * s - dx;
      out.dy = dy * c - dx * s - dy;
      out.turn = (CAROUSEL_STEP * 180) / Math.PI;
    }
    return out;
  }
}

export interface Carried {
  dx: number;
  dy: number;
  /** Degrés de cap (comme `racer.rotation`) */
  turn: number;
  cabin: number;
}

/** Les barres d'une nacelle dont le plancher est à cette hauteur sont baissées */
export const barsOpen = (z: number) => z < LOWEST + OPEN || z > HIGHEST - OPEN;

const within = (x: number, y: number, u: number) =>
  Math.abs(x - WHEEL.x - u) <= WHEEL.half &&
  Math.abs(y - WHEEL.y) <= WHEEL.deep;

const onCarousel = (x: number, y: number) =>
  Math.hypot(x - CAROUSEL.x, y - CAROUSEL.y) <= CAROUSEL.r;

/** Le cercle de la cible où le kart s'est posé (0 : le mille), -1 : à côté */
export const ringAt = (x: number, y: number) => {
  const away = Math.hypot(x - TARGET.x, y - TARGET.y);
  return TARGET.rings.findIndex((r) => away <= r);
};

/** Il vient de quitter le tremplin : près de son bord, en l'air */
export const offRamp = (x: number, y: number) =>
  Math.hypot(x - RAMP.b[0], y - RAMP.b[1]) < 24;
