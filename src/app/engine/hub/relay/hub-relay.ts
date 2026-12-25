import type { Quaternion, Scene } from "three";
import type { Racer } from "../../models/racer";
import type { WildSpot } from "../oldtree/wild-places";
import {
  GARAGE,
  LEVEL,
  inRelay,
  onMap,
  relayBlocks,
  wayOf,
} from "./relay-layout";
import { type Push, type WindEvent, Winds } from "./relay-winds";
import { RelayView } from "./relay-view";

/**
 * Le Relais des Quatre Vents tenu pour HubService : ses vents, ce qui y arrête le kart, sa vue.
 * Le service n'a que des appels courts ici.
 */

export interface RelayHost {
  /** Le vent emporte le kart ; il l'a posé dans un jardin ; les quatre (`all`) */
  blew(event: Exclude<WindEvent, null>, count: number): void;
}

export class HubRelay {
  readonly winds = new Winds();
  private view: RelayView | null = null;
  private x = 0;
  private y = 0;
  private h = 0;

  constructor(private readonly host: RelayHost) {}

  show(scene: Scene, farScene: Scene, reach: number) {
    this.view = new RelayView(scene, farScene, reach, this.winds);
  }

  hide() {
    this.view?.dispose();
    this.view = null;
    this.winds.reset();
  }

  blocks(racer: Racer, x: number, y: number): boolean {
    return this.view !== null && relayBlocks(racer, x, y);
  }

  /** Un pas de balade ; `free` : ni course ni défi. Rend la poussée du vent (null : rien) */
  tick(kart: Racer, free: boolean): Readonly<Push> | null {
    this.x = kart.x;
    this.y = kart.y;
    this.h = kart.h;
    if (!this.view || !free) {
      this.winds.riding = -1;
      return null;
    }
    const push = this.winds.tick(kart);
    if (this.winds.event === "all") {
      this.view.celebrate();
    }
    if (this.winds.event) {
      this.host.blew(this.winds.event, this.winds.count);
    }
    return push;
  }

  /** Le kart y est (le nom du lieu à l'écran) */
  get inside(): boolean {
    return this.view !== null && inRelay(this.x, this.y, this.h);
  }

  render(dt: number, cameraX: number, cameraY: number, facing: Quaternion) {
    this.view?.render(dt, cameraX, cameraY, facing);
  }

  /** Où poser le kart d'essai (hubDebug.lieu("relais", …)) */
  static spots(): Record<string, WildSpot> {
    const at = (u: number, v: number, du: number, dv: number): WildSpot => {
      const [x, y] = onMap(u, v);
      return { x, y, h: LEVEL, way: wayOf(du, dv) };
    };
    return {
      // (au bord de la route du village, le poteau devant)
      entree: at(-188, -146, 0.8, 0.6),
      station: at(-196, -178, 1, 0),
      auberge: at(110, -96, 0, -1),
      garage: at(GARAGE.u, GARAGE.v + 60, 0, -1),
      vents: at(-20, -36, 0.9, 0.7),
      eoliennes: at(-284, 60, 1, 0.6),
      courrier: at(120, 96, 0, 1),
      nord: at(76, 250, 0, -1),
    };
  }
}
