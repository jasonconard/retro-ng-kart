import type { Racer } from "../../models/racer";
import { Obsidian, ObsidianEvent, ObsidianHud, obsidianOff } from "./obsidian";

/**
 * Les roues d'obsidienne branchées sur l'île (HubService n'a que des appels courts) :
 * la lave cherchée sous le kart et autour, l'état (obsidian.ts), les roues montrées.
 */

/** Ce que le terrain en sait (hub-tunnels.ts) */
export interface LavaTerrain {
  onLava(x: number, y: number): boolean;
  /** La lave porte le kart */
  crust: boolean;
}

/** La lave si près (px) : les roues noircissent d'avance */
const NEAR = 70;
/** Cherchée autour tous les tant de pas */
const LOOK = 8;
/** Les roues noircies, puis refroidies, en ce temps (ms) */
const HEAT = 260;
const COOL = 1400;

export class KartObsidian {
  readonly wheels = new Obsidian();
  private near = false;
  private ticks = 0;
  private shown = 0;

  /** Un pas ; `terrain.crust` écrit pour la conduite de ce pas */
  tick(
    player: Pick<Racer, "x" | "y" | "airborne">,
    terrain: LavaTerrain,
    may: boolean
  ): ObsidianEvent {
    const { x, y } = player;
    const lava = terrain.onLava(x, y);
    const here = may && !obsidianOff(x, y);
    const event = this.wheels.tick({
      may: here,
      lava,
      airborne: player.airborne,
    });
    // (près du bord aussi : la berge n'est pas un mur, la lave le porte dès qu'il y est)
    terrain.crust = here && this.wheels.ready;
    if (this.ticks++ % LOOK === 0) {
      this.near = lava || (here && KartObsidian.around(x, y, terrain));
    }
    return event;
  }

  private static around(x: number, y: number, terrain: LavaTerrain): boolean {
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      if (terrain.onLava(x + Math.cos(a) * NEAR, y + Math.sin(a) * NEAR)) {
        return true;
      }
    }
    return false;
  }

  /** Une image : ses roues noires (0..1) */
  animate(may: boolean, delta: number): number {
    const hot = may && this.near;
    this.shown = Math.min(
      1,
      Math.max(0, this.shown + (hot ? delta / HEAT : -delta / COOL))
    );
    return this.shown;
  }

  /** La jauge : sur la lave, puis tant qu'elle se refait (null : pleine, au sol) */
  hud(may: boolean): ObsidianHud | null {
    return may && (this.wheels.on || !this.wheels.full)
      ? this.wheels.hud()
      : null;
  }

  /** Emmené ailleurs, repêché : rien ne le porte plus */
  leave(terrain: LavaTerrain | null) {
    this.near = false;
    if (terrain) {
      terrain.crust = false;
    }
  }
}
