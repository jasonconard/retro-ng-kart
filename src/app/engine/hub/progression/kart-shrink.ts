import type { Racer } from "../../models/racer";
import { SHRINK_SCALE, Shrink, ShrinkEvent, ShrinkInput } from "./shrink";

/**
 * Rapetisser branché sur l'île (HubService n'a que des appels courts) : l'état
 * (shrink.ts) et ce que le dessin en tire. Un combat s'en sert par `shrink.lend`.
 */

/** La route dessinée au-dessus du sol (px : chunks.ts ROAD_LIFT) : elle ne rapetisse pas */
const ROAD_TOP = 1.35;

/** Une hauteur au-dessus du sol (la caméra, les yeux), à la taille du kart */
export function shrunkHeight(height: number, scale: number): number {
  return scale === 1 ? height : ROAD_TOP + (height - ROAD_TOP) * scale;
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
