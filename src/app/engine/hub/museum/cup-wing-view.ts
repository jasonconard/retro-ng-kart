import type { Mesh, Scene } from "three";
import { type Glow, ShoreView } from "../eastcoast/shore-view";
import { CUP_PLINTH, CUP_PLINTHS, HONOUR, WING } from "./cup-wing";
import {
  MEDALS,
  TROPHIES,
  championModel,
  cupTrophyModel,
  honourLampModel,
  wingFarModel,
  wingHallModel,
  wingShellModel,
} from "./cup-wing-models";

/**
 * L'aile des coupes, dessinée : sa cour de près et de loin, ses socles de tout près. Le
 * trophée d'une coupe est dans le métal de sa meilleure place ; une lampe de la place
 * d'honneur s'allume par coupe gagnée ; toutes allumées, la fusée du champion s'y pose.
 */

/** Les socles se voient d'aussi près de la caméra (px) */
export const WING_SEEN = 340;

const glows = (): Glow[] =>
  [-1, 1].flatMap((s) =>
    [-1, 1].map((k): Glow => ({
      x: WING.x + s * Math.sqrt(68 ** 2 - 25.8 ** 2),
      y: WING.y + k * 25.8,
      z: WING.floor + WING.wall + 6.5,
      size: 16,
      color: "#ffc46a",
      beat: "feu",
    }))
  );

const lifted = <T extends ReturnType<typeof wingShellModel>>(model: T): T => {
  model.translate(0, 0, WING.floor);
  return model;
};

export class CupWingView extends ShoreView {
  private readonly trophies: { cup: string; medals: Mesh[] }[] = [];
  private readonly lamps: { off: Mesh; on: Mesh }[] = [];
  private readonly champion: Mesh;

  constructor(
    scene: Scene,
    farScene: Scene,
    reach: number,
    /** La meilleure place dans cette coupe, toutes cylindrées (0 : jamais finie) */
    private readonly best: (cup: string) => number
  ) {
    super(scene, farScene, reach, {
      name: "aile-coupes",
      x: WING.x,
      y: WING.y,
      span: WING.terrace + 20,
      detail: WING_SEEN,
      near: [lifted(wingShellModel())],
      small: [lifted(wingHallModel())],
      far: [lifted(wingFarModel())],
      glows: glows(),
      plumes: [],
    });
    const put = (mesh: Mesh, u: number, v: number, z: number, turn = 0) => {
      mesh.position.set(u, -v, WING.floor + z);
      mesh.rotation.z = turn;
      this.small.add(mesh);
      return mesh;
    };
    this.champion = put(this.mesh(championModel()), 0, 0, HONOUR.tall + 0.1);
    const [dull, bright] = [honourLampModel(false), honourLampModel(true)];
    for (const [k, { cup, a, u, v }] of CUP_PLINTHS.entries()) {
      if (TROPHIES.includes(cup)) {
        this.trophies.push({
          cup,
          medals: MEDALS.map((medal) =>
            put(
              this.mesh(cupTrophyModel(cup, medal)),
              u,
              v,
              CUP_PLINTH.tall,
              -a - Math.PI / 2
            )
          ),
        });
      }
      const at = ((k + 0.5) / CUP_PLINTHS.length) * Math.PI * 2;
      const [lu, lv] = [Math.cos(at) * 13.6, Math.sin(at) * 13.6];
      this.lamps.push({
        off: put(this.mesh(dull), lu, lv, HONOUR.tall - 2.4),
        on: put(this.mesh(bright), lu, lv, HONOUR.tall - 2.4),
      });
    }
  }

  protected override live(_dt: number, close: boolean) {
    if (!close || !this.small.visible) {
      return;
    }
    for (const { cup, medals } of this.trophies) {
      const place = this.best(cup);
      for (const [k, mesh] of medals.entries()) {
        mesh.visible = place === k + 1;
      }
    }
    let golds = 0;
    for (const [k, { cup }] of CUP_PLINTHS.entries()) {
      const won = this.best(cup) === 1;
      this.lamps[k].on.visible = won;
      this.lamps[k].off.visible = !won;
      golds += won ? 1 : 0;
    }
    this.champion.visible = golds === CUP_PLINTHS.length;
  }
}
