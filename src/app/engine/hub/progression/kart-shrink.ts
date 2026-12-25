import type { Racer } from "../../models/racer";
import {
  SHRINK_SCALE,
  Shrink,
  ShrinkEvent,
  ShrinkInput,
  TINY_WORLD,
} from "./shrink";

/**
 * Rapetisser branché sur l'île (HubService n'a que des appels courts) : l'état
 * (shrink.ts) et ce que le dessin en tire. Un combat s'en sert par `shrink.lend`.
 */

/**
 * Ce que le kart a sous les roues, au-dessus du sol de l'île (px), sans rapetisser avec
 * lui : la route dessinée (chunks.ts ROAD_LIFT) ; l'herbe ; le sol des lieux du petit
 * kart, posés TINY_LIFT au-dessus de l'île
 */
export const ROAD_TOP = 1.35;
export const GRASS_TOP = 0.35;
export const TINY_LIFT = 0.35;
export const TINY_TOP = TINY_LIFT + 1.35 * TINY_WORLD;
/** La caméra voit d'aussi près (px), à sa taille ; minuscule, entre des murs à un px */
const SEES_FROM = 1;
const SEES_FROM_SMALL = 0.15;

/** D'où voit la caméra d'un kart de cette taille */
export const seesFrom = (scale: number): number =>
  scale < 0.5 ? SEES_FROM_SMALL : SEES_FROM;

/** Une hauteur au-dessus du sol (la caméra, les yeux), à la taille du kart */
export function shrunkHeight(
  height: number,
  scale: number,
  top = ROAD_TOP
): number {
  return scale === 1 ? height : top * (1 - scale) + height * scale;
}

/** Ce que le bouton montre */
export interface ShrinkHud {
  small: boolean;
  /** Le temps qui reste, ou l'attente faite (0..1, par vingtièmes) */
  gauge: number;
  /** Son temps fini, il attend d'avoir la place */
  waiting: boolean;
}

export class KartShrink {
  readonly shrink = new Shrink();

  /** Sa taille à cette image */
  scale = 1;

  /** Ce qu'il a sous les roues, rattrapé en douceur (ROAD_TOP, GRASS_TOP, TINY_TOP) */
  top = ROAD_TOP;

  /** Un pas ; sa taille écrite sur le kart (`racer.size`), que tout lit */
  tick(
    racer: Racer,
    input: Pick<ShrinkInput, "held" | "may"> & Partial<ShrinkInput>
  ): ShrinkEvent {
    const event = this.shrink.tick({ room: true, narrow: false, ...input });
    racer.size = this.shrink.scale;
    return event;
  }

  /** Une image entre deux pas */
  frame(alpha: number): number {
    this.scale = this.shrink.at(alpha);
    return this.scale;
  }

  /** Ses roues sur ce sol-là, `dt` s plus tard */
  stand(top: number, dt: number) {
    this.top += (top - this.top) * (1 - Math.exp(-dt * 14));
  }

  /** Emmené ailleurs : à sa taille d'un coup */
  reset(racer: Racer | null) {
    this.shrink.reset();
    this.scale = 1;
    if (racer) {
      racer.size = 1;
    }
  }

  hud(): ShrinkHud {
    const { shrink } = this;
    return {
      small: shrink.active,
      gauge: Math.ceil(shrink.gauge * 20) / 20,
      waiting: shrink.waiting,
    };
  }
}

/** Un kart d'un autre joueur, petit ou non : sa taille rattrapée en douceur */
export function easeSize(size: number, small: boolean, dt: number): number {
  const goal = small ? SHRINK_SCALE : 1;
  const next = size + (goal - size) * (1 - Math.exp(-dt * 12));
  return Math.abs(goal - next) < 0.005 ? goal : next;
}
