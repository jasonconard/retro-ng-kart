import type { Quaternion, Scene } from "three";
import { inStadium } from "./stadium-layout";
import { StadiumShow, type WreckWatch } from "./stadium-show";
import { StadiumView } from "./stadium-view";

/** Le Stade de la Casse, branché d'un bloc (HubService : des appels courts) */
export class Stadium {
  readonly show = new StadiumShow();
  private view: StadiumView | null = null;

  build(scene: Scene, farScene: Scene, reach: number) {
    this.view = new StadiumView(scene, farScene, reach, this.show);
  }

  dispose() {
    this.view?.dispose();
    this.view = null;
  }

  inside(x: number, y: number, h: number): boolean {
    return this.view !== null && inStadium(x, y, h);
  }

  /** Une image : la partie qui s'y joue (null : aucune), la caméra */
  render(
    dt: number,
    game: WreckWatch | null,
    x: number,
    y: number,
    facing: Quaternion
  ) {
    if (this.view) {
      this.show.tick(dt, game);
      this.view.render(dt, x, y, facing);
    }
  }
}
