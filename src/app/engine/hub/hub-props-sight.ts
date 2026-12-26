import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import type { IslandProp } from "./island";

/*
 * Les bâtiments de la ville (SIGHTED), revus bien plus souvent que les autres décors :
 * ceux-ci ne sont replacés que tous les 300 px (REPLACE_DISTANCE, hub-props.ts), plus
 * que la distance où un commerce prend son modèle détaillé — une façade sur cinq le
 * prenait une fois dépassée. Au placement, HubProps en garde la liste (SightedList) ;
 * ensuite, tous les SIGHT_STEP px ou quand la caméra a tourné, leurs maillages sont
 * remplis de nouveau : le bon modèle selon la distance, les grands d'abord (vus
 * détaillés de plus loin, detailFrom), rien de ce qui est hors du champ de vision
 * (ViewWedge). Rien d'alloué en roulant.
 */

/** Les types revus ainsi : ceux qui font les rues de la ville, par centaines */
export const SIGHTED: ReadonlySet<string> = new Set([
  "homeprop",
  "shopprop",
  "cityprop",
  "parisprop",
  "villeprop",
  "streetprop",
  "portprop",
  "roofprop",
  "roofshell",
  "tourplace",
  "tourprop",
  "trafficlight",
]);

/** px : le kart ou la caméra ont avancé d'autant, les bâtiments sont revus */
export const SIGHT_STEP = 48;
/** rad : l'angle gardé de chaque côté du champ, et celui dont il tourne avant de revoir */
const SIGHT_MARGIN = MathUtils.degToRad(12);
const SIGHT_TURN = MathUtils.degToRad(8);
/** Au-delà de ce demi-angle (la caméra penchée, vue du ciel), tout est gardé */
const WHOLE_FROM = MathUtils.degToRad(84);
/** px : un bâtiment aussi haut double la distance de son modèle détaillé, au plus x2 */
const TALL = 120;

/**
 * La distance (px) où un bâtiment prend son modèle détaillé : celle de son type, à
 * l'échelle du profil, plus loin s'il est grand (`height`, px)
 */
export function detailFrom(from: number, scale: number, height: number) {
  return from * scale * (1 + MathUtils.clamp(height / TALL, 0, 1));
}

/** Le champ de vision vu de dessus (monde : y vers le nord), élargi de sa marge */
export class ViewWedge {
  /** Tout est vu : pas de caméra, ou elle regarde trop vers le bas */
  whole = true;
  private x = 0;
  private y = 0;
  private angle = 0;
  private half = Math.PI;
  /** Les normales de ses deux bords, vers l'intérieur */
  private ax = 0;
  private ay = 0;
  private bx = 0;
  private by = 0;
  private readonly ray = new Vector3();

  /** Suit la caméra ; true : assez changé pour revoir ce qu'on voit */
  follow(camera: PerspectiveCamera | null): boolean {
    if (!camera) {
      const changed = !this.whole;
      this.whole = true;
      return changed;
    }
    const { ray } = this;
    ray.set(0, 0, -1).applyQuaternion(camera.quaternion);
    const angle = Math.atan2(ray.y, ray.x);
    const up = Math.tan(MathUtils.degToRad(camera.fov / 2)) / camera.zoom;
    const side = up * camera.aspect;
    let half = 0;
    for (let k = 0; k < 4; k++) {
      ray
        .set(k & 1 ? side : -side, k & 2 ? up : -up, -1)
        .applyQuaternion(camera.quaternion);
      half = Math.max(half, Math.abs(turned(Math.atan2(ray.y, ray.x) - angle)));
    }
    const whole = half + SIGHT_MARGIN > WHOLE_FROM;
    if (whole && this.whole) {
      return false;
    }
    const { x, y } = camera.position;
    if (
      whole === this.whole &&
      Math.hypot(x - this.x, y - this.y) < SIGHT_STEP &&
      Math.abs(turned(angle - this.angle)) + Math.max(0, half - this.half) <
        SIGHT_TURN
    ) {
      return false;
    }
    this.whole = whole;
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.half = half;
    const lean = Math.PI / 2 - half - SIGHT_MARGIN;
    this.ax = Math.cos(angle + lean);
    this.ay = Math.sin(angle + lean);
    this.bx = Math.cos(angle - lean);
    this.by = Math.sin(angle - lean);
    return true;
  }

  /** Une chose de rayon `reach` (px) en (x, y) du monde est-elle dans le champ */
  sees(x: number, y: number, reach: number): boolean {
    if (this.whole) {
      return true;
    }
    const dx = x - this.x;
    const dy = y - this.y;
    // (la caméra avance encore d'un pas avant qu'on revoie)
    const margin = -reach - SIGHT_STEP;
    return (
      dx * this.ax + dy * this.ay >= margin &&
      dx * this.bx + dy * this.by >= margin
    );
  }
}

/** Un angle ramené entre -π et π */
function turned(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/** Un bâtiment à portée : ce qu'il faut pour le dessiner sans le chercher de nouveau */
export interface Sighted {
  prop: IslandProp;
  z: number;
  biome: number;
  /** Son maillage détaillé, son maillage simple (le même s'il n'en a pas) */
  near: number;
  far: number;
  /** Au carré : la distance où il devient simple (0 : jamais) */
  from2: number;
  /** px : son rayon vu de dessus */
  reach: number;
}

/** La liste des bâtiments à portée, ses cases réemployées d'un placement à l'autre */
export class SightedList {
  private readonly pool: Sighted[] = [];
  length = 0;

  clear() {
    this.length = 0;
  }

  /** La case suivante, à remplir */
  next(prop: IslandProp): Sighted {
    const slot = (this.pool[this.length] ??= {
      prop,
      z: 0,
      biome: 0,
      near: 0,
      far: 0,
      from2: 0,
      reach: 0,
    });
    slot.prop = prop;
    this.length++;
    return slot;
  }

  at(index: number): Sighted {
    return this.pool[index];
  }
}
