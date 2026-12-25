import type { Quaternion, Scene } from "three";
import type { Racer } from "../../models/racer";
import type { WildSpot } from "../oldtree/wild-places";
import { Bells, type Rung } from "./bells";
import {
  BELLS,
  SACRED_ROCK,
  along,
  inToriis,
  toriiBlocks,
} from "./torii-layout";
import { ToriiView } from "./torii-view";

/**
 * L'Allée des Mille Toriis tenue pour HubService : ses cloches, ses piliers, sa vue. Le
 * service n'a que des appels courts ici.
 */

/** Un pas de la balade (s) */
const TICK = 1 / 60;

export interface ToriiHost {
  /** Une cloche a sonné ; les sept (`all`) : le carillon */
  rung(news: Readonly<Rung>): void;
}

export class HubToriis {
  readonly bells = new Bells(BELLS);
  private view: ToriiView | null = null;
  private x = 0;
  private y = 0;
  private h = 0;

  constructor(private readonly host: ToriiHost) {}

  show(scene: Scene, farScene: Scene, reach: number) {
    this.view = new ToriiView(scene, farScene, reach, this.bells);
  }

  hide() {
    this.view?.dispose();
    this.view = null;
    this.bells.reset();
  }

  blocks(racer: Racer, x: number, y: number): boolean {
    return this.view !== null && toriiBlocks(racer, x, y);
  }

  /** Un pas de balade */
  tick(kart: Racer) {
    if (!this.view) {
      return;
    }
    this.x = kart.x;
    this.y = kart.y;
    this.h = kart.h;
    const news = this.bells.tick(TICK, kart);
    if (news) {
      this.host.rung(news);
    }
  }

  /** Le kart y est (le nom du lieu à l'écran) */
  get inside(): boolean {
    return this.view !== null && inToriis(this.x, this.y, this.h);
  }

  render(dt: number, cameraX: number, cameraY: number, facing: Quaternion) {
    this.view?.render(dt, cameraX, cameraY, facing);
  }

  /** Où poser le kart d'essai (hubDebug.lieu("toriis", …)) */
  static spots(): Record<string, WildSpot> {
    const on = (s: number): WildSpot => {
      const { x, y, z, way } = along(s);
      // (le cap d'un kart : 0 vers le sud, + vers l'est)
      return { x, y, h: z, way: (((way * 180) / Math.PI + 180) % 360) + 0 };
    };
    return {
      entree: on(40),
      pagode: { x: 6930, y: 1917, h: 53, way: 245 },
      sauts: { x: 7108, y: 1894, h: 56, way: 97 },
      baie: on(775),
      pont: { x: 8468, y: 1470, h: 17, way: 210 },
      gue: { x: 8640, y: 1436, h: 14, way: 110 },
      rocher: { x: SACRED_ROCK.x, y: SACRED_ROCK.y - 60, h: 6, way: 0 },
      est: on(4141),
    };
  }
}
