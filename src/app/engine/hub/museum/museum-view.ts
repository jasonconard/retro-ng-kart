import type { Mesh, Scene } from "three";
import { type Glow, ShoreView } from "../eastcoast/shore-view";
import { treasureModel } from "../treasures/treasure-models";
import { TREASURES } from "../treasures/treasures";
import { MUSEUM, PLINTH, PLINTHS, PORCH, TROPHY } from "./museum-layout";
import {
  farModel,
  gemModel,
  hallModel,
  shellModel,
  trophyModel,
} from "./museum-models";

/**
 * Le Musée des Trésors dessiné : la rotonde de près et de loin, la salle de tout près
 * seulement. Un objet n'est sur son socle qu'une fois trouvé ; le trophée, quand tout l'est.
 */

/** La salle se voit d'aussi près de la caméra (px) */
export const HALL_SEEN = 420;

const glows = (): Glow[] => [
  {
    x: MUSEUM.x,
    y: MUSEUM.y,
    z: MUSEUM.floor + MUSEUM.dome + 4,
    size: 34,
    color: "#ffd98a",
    beat: "feu",
    beacon: 0.012,
  },
  ...PORCH.map(([u, v]): Glow => ({
    x: MUSEUM.x + u + Math.sign(u) * 4,
    y: MUSEUM.y + v,
    z: MUSEUM.floor + 23,
    size: 13,
    color: "#ffc46a",
    beat: "feu",
  })),
];

const lifted = <T extends ReturnType<typeof shellModel>>(model: T): T => {
  model.translate(0, 0, MUSEUM.floor);
  return model;
};

export class MuseumView extends ShoreView {
  private readonly shows: Mesh[] = [];
  private readonly gems: { off: Mesh; on: Mesh }[] = [];
  private readonly trophy: Mesh;

  constructor(
    scene: Scene,
    farScene: Scene,
    reach: number,
    private readonly has: (id: string) => boolean,
    private readonly all: () => boolean
  ) {
    super(scene, farScene, reach, {
      name: "musee",
      x: MUSEUM.x,
      y: MUSEUM.y,
      span: MUSEUM.terrace + 20,
      detail: HALL_SEEN,
      near: [lifted(shellModel())],
      small: [lifted(hallModel())],
      far: [lifted(farModel())],
      glows: glows(),
      plumes: [],
    });
    const put = (mesh: Mesh, u: number, v: number, z: number, turn = 0) => {
      mesh.position.set(u, -v, MUSEUM.floor + z);
      mesh.rotation.z = turn;
      this.small.add(mesh);
      return mesh;
    };
    const [dull, bright] = [gemModel(false), gemModel(true)];
    for (const [k, { id }] of TREASURES.entries()) {
      const { a, u, v } = PLINTHS[k];
      // (sa face vers le milieu de la salle)
      this.shows.push(
        put(this.mesh(treasureModel(id)), u, v, PLINTH.tall, -a - Math.PI / 2)
      );
      const at = (k / TREASURES.length) * Math.PI * 2;
      const [gu, gv] = [Math.cos(at) * 9.4, Math.sin(at) * 9.4];
      this.gems.push({
        off: put(this.mesh(dull), gu, gv, TROPHY.tall + 1),
        on: put(this.mesh(bright), gu, gv, TROPHY.tall + 1),
      });
    }
    this.trophy = put(this.mesh(trophyModel()), 0, 0, TROPHY.tall + 1);
  }

  protected override live(_dt: number, close: boolean) {
    if (!close || !this.small.visible) {
      return;
    }
    const all = this.all();
    this.trophy.visible = all;
    this.trophy.rotation.z = this.time * 0.6;
    for (const [k, TREASURE] of TREASURES.entries()) {
      const found = this.has(TREASURE.id);
      this.shows[k].visible = found;
      this.gems[k].on.visible = found;
      this.gems[k].off.visible = !found;
    }
  }
}
