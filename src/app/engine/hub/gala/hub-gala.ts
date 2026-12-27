import type { Scene } from "three";
import type { Racer } from "../../models/racer";
import { addLampRoom, removeLampRoom } from "../hub-kart3d";
import type { WildSpot } from "../oldtree/wild-places";
import { DOMAIN } from "./gala-layout";
import {
  galaBlocks,
  galaLight,
  galaPlace,
  type GalaPlace,
} from "./gala-solids";
import { GalaView } from "./gala-view";

/** La course du palais (races.json) : ses grilles se ferment pendant elle */
export const GALA_RACE = "gala";

/** Le palais de la Soirée de Gala tenu pour HubService : ses ailes, sa cour, son jardin */
export class HubGala {
  private view: GalaView | null = null;

  show(scene: Scene, farScene: Scene, reach: number, here: boolean) {
    if (here) {
      this.view = new GalaView(scene, farScene, reach);
      addLampRoom(galaLight);
    }
  }

  hide() {
    this.view?.dispose();
    this.view = null;
    removeLampRoom(galaLight);
  }

  blocks(racer: Racer, x: number, y: number, race?: string): boolean {
    return this.view !== null && galaBlocks(racer, x, y, race === GALA_RACE);
  }

  /** Où l'on est au palais (le nom du lieu à l'écran) */
  place(x: number, y: number, h: number): GalaPlace | null {
    return this.view ? galaPlace(x, y, h) : null;
  }

  render(
    dt: number,
    cameraX: number,
    cameraY: number,
    kart: Pick<Racer, "x" | "y"> | null,
    race?: string
  ) {
    this.view?.render(
      dt,
      cameraX,
      cameraY,
      kart?.x ?? 1e6,
      kart?.y ?? 1e6,
      race === GALA_RACE
    );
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
      cour: at(600, 1305, 180),
      statue: at(600, 1055, 180),
      banquet: at(745, 1200, 90),
      miroirs: at(1040, 1000, 270),
      jardin: at(540, 720, 180),
      fontaine: at(470, 280, 150),
      labyrinthe: at(1030, 408, 0),
      kiosques: at(1060, 330, 180),
      roseraie: at(156, 800, 180),
      grille: at(540, -40, 0),
    };
  }
}
