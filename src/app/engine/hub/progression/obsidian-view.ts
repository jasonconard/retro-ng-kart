import {
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  Scene,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GLOW, litByHub } from "../hub-light";
import { chestBox, chestLid } from "../islets/islet-models";
import { jitter, lowPoly } from "./climb-models";
import { LAVA_PASSAGES, LAVA_TREASURE, LavaPassage } from "./obsidian-places";

const STONE = ["#3a353d", "#2f2b33", "#443e47", "#29262d"];
const VEINS = ["#ff8a1f", "#ffb03a"];
const CHEST_SCALE = 0.62;
/** Les bornes s'enfoncent d'autant : la berge n'est pas plate */
const ROOT = 14;

/** Des couleurs qui luisent d'elles-mêmes, le jour comme la nuit (hub-light.ts) */
function glowing(geometry: BufferGeometry): BufferGeometry {
  const colors = geometry.getAttribute("color");
  for (let v = 0; v < colors.count; v++) {
    colors.setX(v, Math.min(1, colors.getX(v)) + GLOW);
  }
  return geometry;
}

/**
 * Les bornes d'un passage, en une géométrie (repère : son départ, le nord en y, z au
 * niveau de la mer) : des orgues de basalte, une grande et deux petites, une flamme de
 * verre au sommet ; le long du chemin, des piquets couchés par la chaleur
 */
export function lavaMarks(passage: LavaPassage): BufferGeometry {
  const [ox, oy] = passage.path[0];
  const posts = [...passage.gates, ...passage.stakes].map(([x, y, z], k) => ({
    dx: x - ox,
    dy: -(y - oy),
    z,
    tall: k < passage.gates.length,
    k,
  }));
  const seed = passage.id.length;
  const stone = lowPoly((b) => {
    for (const { dx, dy, z, tall, k } of posts) {
      const tint = (n: number) => STONE[(k + n) % STONE.length];
      if (!tall) {
        const [lx, ly] = [jitter(k, 1, seed) * 2.4, jitter(k, 2, seed) * 2.4];
        b.prism(
          [dx, dy, z - ROOT],
          [dx + lx, dy + ly, z + 9 + jitter(k, 3, seed) * 2],
          2.4,
          1.7,
          5,
          tint(0),
          tint(2)
        );
        continue;
      }
      b.prism([dx, dy, z - ROOT], [dx, dy, z + 24], 5, 4.2, 6, tint(0));
      for (const n of [0, 1]) {
        const a = k * 1.9 + n * 2.3;
        const [px, py] = [dx + Math.cos(a) * 6, dy + Math.sin(a) * 6];
        b.prism(
          [px, py, z - ROOT],
          [px, py, z + 9 + n * 5 + jitter(k, n, seed) * 2],
          3.6,
          3.1,
          6,
          tint(n + 1),
          tint(n + 2)
        );
      }
    }
  }, seed);
  const hot = glowing(
    lowPoly((b) => {
      for (const { dx, dy, z, tall, k } of posts) {
        if (!tall) {
          const [lx, ly] = [jitter(k, 1, seed) * 2.4, jitter(k, 2, seed) * 2.4];
          const top = z + 9 + jitter(k, 3, seed) * 2;
          b.prism(
            [dx + lx, dy + ly, top],
            [dx + lx * 1.2, dy + ly * 1.2, top + 3.4],
            1.6,
            0.15,
            5,
            VEINS[k % 2]
          );
          continue;
        }
        // (la flamme de verre, puis deux anneaux de veines)
        b.prism([dx, dy, z + 24], [dx, dy, z + 28], 1.6, 3.6, 6, VEINS[0]);
        b.prism([dx, dy, z + 28], [dx, dy, z + 38], 3.6, 0.2, 6, VEINS[1]);
        b.prism([dx, dy, z + 8], [dx, dy, z + 9.2], 5.1, 5.1, 6, VEINS[0]);
        b.prism([dx, dy, z + 16], [dx, dy, z + 17], 4.8, 4.8, 6, VEINS[0]);
      }
    }, seed)
  );
  const merged = mergeGeometries([stone, hot]);
  stone.dispose();
  hot.dispose();
  return merged;
}

/**
 * Les passages de lave et le coffre de l'îlot, présents dès le chargement (la matière des
 * îlots : rien de plus à préparer) ; au loin, les mêmes bornes : elles se voient de loin
 */
export class ObsidianView {
  private readonly material: MeshBasicMaterial;
  private readonly geometries: BufferGeometry[] = [];
  private readonly shown: { near: Group; far: Mesh; x: number; y: number }[] =
    [];
  private readonly lid: Mesh;
  private open = 0;

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number,
    private readonly found: () => boolean
  ) {
    this.material = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    );
    this.material.name = "islets";
    this.lid = new Mesh(this.keep(chestLid()), this.material);
    for (const passage of LAVA_PASSAGES) {
      const geometry = this.keep(lavaMarks(passage));
      const [x, y] = passage.path[0];
      const near = new Group();
      near.add(new Mesh(geometry, this.material));
      const far = new Mesh(geometry, this.material);
      for (const one of [near, far]) {
        one.name = "lave-" + passage.id;
        one.position.set(x, -y, 0);
      }
      if (passage.id === "lac") {
        const chest = new Group();
        chest.position.set(
          LAVA_TREASURE.x - x,
          y - LAVA_TREASURE.y,
          LAVA_TREASURE.z
        );
        // (sa serrure vers le sud-ouest, d'où l'on arrive)
        chest.rotation.z = Math.PI / 3;
        chest.scale.setScalar(CHEST_SCALE);
        this.lid.position.set(6.5, 0, 8);
        chest.add(new Mesh(this.keep(chestBox()), this.material), this.lid);
        near.add(chest);
      }
      scene.add(near);
      farScene.add(far);
      this.shown.push({ near, far, x, y });
    }
  }

  render(dt: number, cameraX: number, cameraY: number) {
    for (const { near, far, x, y } of this.shown) {
      near.visible = Math.hypot(cameraX - x, cameraY - y) < this.reach;
      far.visible = !near.visible;
    }
    this.open +=
      ((this.found() ? 1.9 : 0) - this.open) * (1 - Math.exp(-dt * 5));
    this.lid.rotation.y = this.open;
  }

  private keep(geometry: BufferGeometry): BufferGeometry {
    this.geometries.push(geometry);
    return geometry;
  }

  dispose() {
    for (const { near, far } of this.shown) {
      near.removeFromParent();
      far.removeFromParent();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.material.dispose();
  }
}
