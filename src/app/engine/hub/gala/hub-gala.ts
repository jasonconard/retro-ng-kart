import type { Scene } from "three";
import type { Racer } from "../../models/racer";
import type { WildSpot } from "../oldtree/wild-places";
import { setLampRoom } from "../hub-kart3d";
import { DOMAIN, ballroomLight, galaBlocks, inBallroom } from "./gala-layout";
import { GalaView } from "./gala-view";

/** Le palais de la Soirée de Gala tenu pour HubService : pour l'instant sa salle de bal */
export class HubGala {
  private view: GalaView | null = null;

  show(scene: Scene, farScene: Scene, reach: number, here: boolean) {
    if (here) {
      this.view = new GalaView(scene, farScene, reach);
      setLampRoom(ballroomLight);
    }
  }

  hide() {
    this.view?.dispose();
    this.view = null;
    setLampRoom(null);
  }

  blocks(racer: Racer, x: number, y: number): boolean {
    return this.view !== null && galaBlocks(racer, x, y);
  }

  /** Dans la salle (le nom du lieu à l'écran) */
  inside(x: number, y: number, h: number): boolean {
    return this.view !== null && inBallroom(x, y, h);
  }

  render(
    dt: number,
    cameraX: number,
    cameraY: number,
    kart: Pick<Racer, "x" | "y"> | null
  ) {
    this.view?.render(dt, cameraX, cameraY, kart?.x ?? 1e6, kart?.y ?? 1e6);
  }

  /** Où poser le kart d'essai (hubDebug.lieu("gala", …)) ; `way` : degrés, 0 au sud */
  static spots(): Record<string, WildSpot> {
    const at = (u: number, v: number, way: number): WildSpot => ({
      x: DOMAIN.x + u,
      y: DOMAIN.y + v,
      h: DOMAIN.floor,
      way,
    });
    return {
      bal: at(240, 880, 0),
      escalier: at(110, 1090, 270),
      danse: at(170, 1090, 90),
      sortie: at(200, 1200, 90),
      cour: at(600, 1330, 0),
    };
  }
}
