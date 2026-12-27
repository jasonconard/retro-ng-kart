import type { Scene } from "three";
import type { Racer } from "../../models/racer";
import { addLampRoom, removeLampRoom } from "../hub-kart3d";
import type { WildSpot } from "../oldtree/wild-places";
import {
  foundryBlocks,
  foundryLight,
  inFoundry,
  SITE,
  toMap,
} from "./foundry-layout";
import { FoundryView } from "./foundry-view";

/** La Vallée des forges tenue pour HubService : sa grande fonderie, son pont de lave */
export class HubForges {
  private view: FoundryView | null = null;

  show(scene: Scene, farScene: Scene, reach: number, here: boolean) {
    if (here) {
      this.view = new FoundryView(scene, farScene, reach);
      addLampRoom(foundryLight);
    }
  }

  hide() {
    this.view?.dispose();
    this.view = null;
    removeLampRoom(foundryLight);
  }

  blocks(racer: Racer, x: number, y: number): boolean {
    return this.view !== null && foundryBlocks(racer, x, y);
  }

  /** Où l'on est dans la vallée (le nom du lieu à l'écran) */
  place(x: number, y: number, h: number): "foundry" | null {
    return this.view && inFoundry(x, y, h) ? "foundry" : null;
  }

  render(
    dt: number,
    cameraX: number,
    cameraY: number,
    kart: Pick<Racer, "x" | "y"> | null
  ) {
    this.view?.render(dt, cameraX, cameraY, kart?.x ?? 1e6, kart?.y ?? 1e6);
  }

  /** Où poser le kart d'essai (hubDebug.lieu("forges", …)) ; `way` : degrés, 0 au sud */
  static spots(): Record<string, WildSpot> {
    const at = (u: number, v: number, turn = 0): WildSpot => {
      const [x, y] = toMap(u, v);
      const way = 90 - (SITE.way * 180) / Math.PI - turn;
      return { x, y, h: SITE.floor, way };
    };
    return {
      fonderie: at(-100, 0),
      nef: at(20, 0),
      passerelle: at(16, -86),
      fourneau: at(206, -36),
      sortie: at(262, 60),
      derriere: at(320, 60, 180),
      pont: { x: 25_455, y: 7370, h: 70, way: 158 },
    };
  }
}
