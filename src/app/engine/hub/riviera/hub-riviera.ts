import type { Quaternion, Scene } from "three";
import type { Racer } from "../../models/racer";
import type { IslandDeck } from "../hub-platforms";
import type { WildSpot } from "../oldtree/wild-places";
import { CLUB, DECK, PALACE, PAVE, quayTop } from "./riviera-layout";
import { RivieraPlan } from "./riviera-plan";
import { RivieraView } from "./riviera-view";

/**
 * Le Grand Prix Riviera tenu pour HubService : son quai, ses décors, ce qui arrête le
 * kart. La piste elle-même est un tablier de l'île (hub-decks.ts) ; sans elle, rien ici.
 */
export class HubRiviera {
  private plan: RivieraPlan | null = null;
  private view: RivieraView | null = null;

  get shown(): boolean {
    return this.view !== null;
  }

  show(
    scene: Scene,
    farScene: Scene,
    reach: number,
    decks: readonly Pick<IslandDeck, "id" | "line">[] | undefined
  ) {
    const deck = decks?.find(({ id }) => id === DECK);
    if (deck) {
      this.plan = new RivieraPlan(deck.line);
      this.view = new RivieraView(scene, farScene, reach, this.plan);
    }
  }

  hide() {
    this.view?.dispose();
    this.view = null;
    this.plan = null;
  }

  /** Le dessus du quai, au ras de l'eau (NaN : le relief suffit) */
  at(x: number, y: number, level: number): number {
    return this.shown ? quayTop(x, y, level) : Number.NaN;
  }

  blocks(racer: Racer, x: number, y: number): boolean {
    return this.plan?.stops(racer, x, y) ?? false;
  }

  /** Sur le circuit ou son quai (le nom du lieu à l'écran) */
  inside(x: number, y: number, h: number): boolean {
    return this.plan?.inside(x, y, h) ?? false;
  }

  render(dt: number, cameraX: number, cameraY: number, facing: Quaternion) {
    this.view?.render(dt, cameraX, cameraY, facing);
  }

  /** Où poser le kart d'essai (hubDebug.lieu("riviera", …)) ; `way` : degrés, 0 au sud */
  static spots(): Record<string, WildSpot> {
    return {
      paddock: { x: 3300, y: 10_930, h: PAVE, way: 270 },
      quai: { x: 3096, y: 11_460, h: PAVE, way: 200 },
      phare: { x: 2577, y: 11_130, h: PAVE, way: 180 },
      club: { x: CLUB.x - 90, y: CLUB.y + 6, h: PAVE, way: 90 },
      palace: { x: PALACE.x - 20, y: PALACE.y + 78, h: 13, way: 180 },
    };
  }
}
