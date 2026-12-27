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
import { SHOPS } from "./city.data";
import {
  cityBlocks,
  cityPlace,
  SHOP_IDS,
  type ShopId,
  shopLight,
  shopToMap,
} from "./city-layout";
import { CityView } from "./city-view";
import { forgeWarmth } from "./forge-sky";
import { LavaView } from "./lava-view";

/** La Vallée des forges tenue pour HubService : sa fonderie, sa cité, ses ponts */
export class HubForges {
  private view: FoundryView | null = null;
  private city: CityView | null = null;
  private lava: LavaView | null = null;

  show(scene: Scene, farScene: Scene, reach: number, here: boolean) {
    if (here) {
      this.view = new FoundryView(scene, farScene, reach);
      this.city = new CityView(scene, farScene, reach);
      this.lava = new LavaView(scene, reach);
      addLampRoom(foundryLight);
      addLampRoom(shopLight);
    }
  }

  hide() {
    this.view?.dispose();
    this.view = null;
    this.city?.dispose();
    this.city = null;
    this.lava?.dispose();
    this.lava = null;
    removeLampRoom(foundryLight);
    removeLampRoom(shopLight);
  }

  blocks(racer: Racer, x: number, y: number): boolean {
    return (
      this.view !== null &&
      (foundryBlocks(racer, x, y) || cityBlocks(racer, x, y))
    );
  }

  /** Où l'on est dans la vallée (le nom du lieu à l'écran) */
  place(x: number, y: number, h: number): "foundry" | ShopId | "square" | null {
    if (!this.view) {
      return null;
    }
    return inFoundry(x, y, h) ? "foundry" : cityPlace(x, y, h);
  }

  render(
    dt: number,
    cameraX: number,
    cameraY: number,
    kart: Pick<Racer, "x" | "y"> | null
  ) {
    const [x, y] = [kart?.x ?? 1e6, kart?.y ?? 1e6];
    this.view?.render(dt, cameraX, cameraY, x, y);
    this.city?.render(dt, cameraX, cameraY, x, y);
    this.lava?.render(dt, cameraX, cameraY);
  }

  /** 0 … 1 : la chaleur de la vallée où est la caméra (forge-sky.ts) */
  warmth(cameraX: number, cameraY: number): number {
    return this.view ? forgeWarmth(cameraX, cameraY) : 0;
  }

  /** Où poser le kart d'essai (hubDebug.lieu("forges", …)) ; `way` : degrés, 0 au sud */
  static spots(): Record<string, WildSpot> {
    const at = (u: number, v: number, turn = 0): WildSpot => {
      const [x, y] = toMap(u, v);
      const way = 90 - (SITE.way * 180) / Math.PI - turn;
      return { x, y, h: SITE.floor, way };
    };
    const shops = SHOP_IDS.map((id): [string, WildSpot] => {
      const { z, way } = SHOPS[id];
      const [x, y] = shopToMap(id, -44, 0);
      return [id, { x, y, h: z, way: 90 - (way * 180) / Math.PI }];
    });
    return {
      ...Object.fromEntries(shops),
      place: { x: 25_190, y: 7336, h: 70, way: 90 },
      quai: { x: 25_640, y: 6668, h: 54, way: 270 },
      pont2: { x: 25_440, y: 6950, h: 59, way: 215 },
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
