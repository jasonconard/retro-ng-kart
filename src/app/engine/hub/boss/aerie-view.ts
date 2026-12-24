import {
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  Scene,
} from "three";
import { litByHub } from "../hub-light";
import {
  jitter,
  lowPoly,
  roundRock,
  wallRock,
} from "../progression/climb-models";
import { Aerie, NEST_AT, PERCH_RADIUS, ROCK_RADIUS } from "./aerie";

/**
 * L'aire de l'Aigle des cimes dessinée (aerie.ts) : ses rochers, ses perchoirs marqués de
 * ses serres, l'aiguille et le nid de branches. Elle est sur l'île tout le temps, combat
 * ou pas ; plus loin que la caméra de près, l'aiguille seule dans la scène lointaine.
 */

const STICKS = ["#6b4a30", "#7d5a3a", "#5a3d28", "#8c6a45"];
const DOWN = "#efe7d2";

/** Le nid : un anneau de branches ouvert vers la paroi, un lit de duvet */
function nestRing(): BufferGeometry {
  return lowPoly((b) => {
    const count = 34;
    for (let k = 0; k < count; k++) {
      // (l'ouverture : vers -y, la paroi)
      const a = -Math.PI / 2 + 0.75 + (k / (count - 1)) * (Math.PI * 2 - 1.5);
      const r = 27 + jitter(k, 1, 3) * 2.4;
      const turn = a + Math.PI / 2 + jitter(k, 2, 3) * 0.5;
      const long = 9 + jitter(k, 3, 3) * 3;
      const z = 1.2 + (k % 3) * 1.7;
      const at = [Math.cos(a) * r, Math.sin(a) * r * 0.86] as const;
      const dx = Math.cos(turn) * long;
      const dy = Math.sin(turn) * long;
      b.prism(
        [at[0] - dx, at[1] - dy, z],
        [at[0] + dx, at[1] + dy, z + jitter(k, 4, 3) * 1.6],
        1.15,
        0.6,
        4,
        STICKS[k % STICKS.length]
      );
    }
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      const c = ((k + 1) / 9) * Math.PI * 2;
      b.tri(
        [0, 0, 0.5],
        [Math.cos(a) * 21, Math.sin(a) * 18, 0.4],
        [Math.cos(c) * 21, Math.sin(c) * 18, 0.4],
        k % 2 ? DOWN : "#ddd0b0"
      );
    }
  }, 9);
}

/** Ses serres ont rayé le perchoir : on sait qu'il s'y pose */
function perchMarks(tall: number): BufferGeometry {
  return lowPoly((b) => {
    for (let side = 0; side < 4; side++) {
      const a = (side / 4) * Math.PI * 2 + 0.4;
      for (const k of [-1, 0, 1]) {
        const t = a + k * 0.16;
        const r = PERCH_RADIUS * 1.08;
        const up = tall - 6;
        b.tri(
          [Math.cos(t) * r, Math.sin(t) * r, up],
          [Math.cos(t + 0.07) * r, Math.sin(t + 0.07) * r, up],
          [Math.cos(t) * r * 1.03, Math.sin(t) * r * 1.03, up - 13],
          "#f0e6d0",
          true
        );
      }
    }
  }, 4);
}

export class AerieView {
  readonly root = new Group();
  private readonly far: Mesh;
  private readonly rock: MeshBasicMaterial;
  private readonly geometries: BufferGeometry[] = [];

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number,
    private readonly aerie: Aerie
  ) {
    // (la matière des îlots : son programme est déjà prêt)
    this.rock = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    );
    this.rock.name = "islets";
    this.root.name = "aire-aigle";
    const add = (
      geometry: BufferGeometry,
      x: number,
      y: number,
      z: number,
      turn = 0
    ) => {
      const mesh = new Mesh(this.keep(geometry), this.rock);
      mesh.position.set(x, -y, z);
      mesh.rotation.z = turn;
      this.root.add(mesh);
      return mesh;
    };
    for (const [k, post] of aerie.rocks.entries()) {
      add(
        roundRock(ROCK_RADIUS, post.top - post.floor, k + 20, "roche"),
        post.x,
        post.y,
        post.floor
      );
    }
    for (const [k, post] of aerie.perches.entries()) {
      const tall = post.top - post.floor;
      add(
        roundRock(PERCH_RADIUS, tall, k + 40, "roche"),
        post.x,
        post.y,
        post.floor
      );
      add(perchMarks(tall), post.x, post.y, post.floor);
    }
    const { wall } = aerie;
    const turn = ((wall.way + 180) * Math.PI) / 180;
    const spire = add(wallRock(wall, 7), wall.x, wall.y, wall.base, turn);
    const nest = new Mesh(this.keep(nestRing()), this.rock);
    nest.position.set(0, NEST_AT, wall.height);
    spire.add(nest);
    this.far = new Mesh(spire.geometry, this.rock);
    this.far.position.copy(spire.position);
    this.far.rotation.z = turn;
    scene.add(this.root);
    farScene.add(this.far);
  }

  render(cameraX: number, cameraY: number) {
    const { x, y } = this.aerie.wall;
    const near = Math.hypot(cameraX - x, cameraY - y) < this.reach - 320;
    this.root.visible = near;
    this.far.visible = !near;
  }

  private keep(geometry: BufferGeometry): BufferGeometry {
    this.geometries.push(geometry);
    return geometry;
  }

  dispose() {
    this.root.removeFromParent();
    this.far.removeFromParent();
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.rock.dispose();
  }
}
