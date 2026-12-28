/**
 * Le boss ciblé (la touche « Regarder derrière », pendant un combat) : la caméra tourne
 * autour du kart pour garder le boss en face, un peu plus haute et plus reculée, le kart
 * en bas de l'image. Un appui cible, un autre rend la vue normale. La conduite ne change
 * pas : la gauche reste celle du kart. Pur : hub.service.ts place la caméra.
 */

/** L'arrivée sur le boss et le retour (ms) */
const LOCK_EASE = 380;
/** La caméra suit le boss en douceur (ms) */
const LOCK_FOLLOW = 150;
/** Plus près que ça du boss (px), elle tourne de moins en moins vite : on le frôle */
const LOCK_NEAR = 60;
const LOCK_SLOWEST = 0.06;
/** Ciblé : la caméra reculée de tant de fois sa distance, montée d'autant de px */
export const LOCK_BACK = 1.9;
export const LOCK_UP = 9;

/** Ramenée vers le kart par un mur (px), la caméra ciblée monte d'autant (px) */
export const lockRise = (pulled: number) => Math.min(1, pulled / 12) * 14;

/** Le kart au plus à cet angle sous le milieu de l'image ; jamais plus penchée que ça */
const LOCK_KART_LOW = 0.5;
const LOCK_TILT = 0.64;

/**
 * Dos à un mur, la caméra monte ou s'approche : penchée (rad, vers le bas) juste assez
 * pour garder le kart dans l'image, le boss encore en haut. `ahead`, `below` : le kart
 * devant et sous la caméra (px) ; `tilt` : sa pente sans ça
 */
export function lockTilt(ahead: number, below: number, tilt: number): number {
  const kart = Math.atan2(below, ahead);
  return Math.max(tilt, Math.min(LOCK_TILT, kart - LOCK_KART_LOW));
}

/** Un angle ramené entre -π et π */
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class BossLock {
  /** Demandé par le joueur */
  wanted = false;
  /** L'angle de la caméra (rad, le repère du cap donné) */
  yaw = 0;
  private level = 0;
  private pressed = false;

  /** De 0 (la vue normale) à 1 (le boss ciblé), adouci */
  get share(): number {
    return this.level * this.level * (3 - 2 * this.level);
  }

  /** La touche à cette image : un appui (pas un maintien) change la demande */
  key(down: boolean) {
    if (down && !this.pressed) {
      this.wanted = !this.wanted;
    }
    this.pressed = down;
  }

  reset() {
    this.wanted = false;
    this.level = 0;
  }

  /**
   * Une image de `delta` ms : le cap du kart, la direction du boss et sa distance ;
   * null : rien à cibler pour l'instant (la vue normale revient, la demande reste)
   */
  step(
    heading: number,
    boss: { bearing: number; distance: number } | null,
    delta: number
  ) {
    const on = this.wanted && boss !== null;
    if (!on && this.level <= 0) {
      this.yaw = heading;
      return;
    }
    const move = delta / LOCK_EASE;
    this.level = Math.min(1, Math.max(0, this.level + (on ? move : -move)));
    if (on) {
      const near = Math.max(
        LOCK_SLOWEST,
        Math.min(1, boss.distance / LOCK_NEAR)
      );
      const follow = 1 - Math.exp((-delta * near * near) / LOCK_FOLLOW);
      this.yaw += wrap(boss.bearing - this.yaw) * follow;
    } else {
      this.yaw = heading + wrap(this.yaw - heading) * Math.min(1, this.share);
    }
  }
}
