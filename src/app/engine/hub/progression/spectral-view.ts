import {
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  Scene,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GLOW, litByHub } from "../hub-light";
import { chestBox, chestLid } from "../islets/islet-models";
import { jitter, lowPoly } from "./climb-models";
import { shownAt, SpectralLantern } from "./spectral";
import {
  GHOST_CHESTS,
  GHOST_POSTS,
  GhostChest,
  WAY_HALF,
} from "./spectral-places";

const WOOD = ["#6d6a62", "#5d5a54", "#7b776c"];
const IRON = "#34383b";
const GLASS = ["#7fd9ac", "#a9f0c8"];
/** Une planche fantôme tous les tant de pas de la ligne */
const PLANK = 1;
const CHEST_SCALE = 0.62;
const ROOT = 12;
const UP = new Vector3(0, 0, 1);

/**
 * Une borne : un piquet de bois flotté, penché, et sa lampe de verre pendue à une crosse
 * (repère : son pied, le nord en y, z en haut). De petite taille : on la remarque, sans plus
 */
export function ghostPost(k: number): BufferGeometry {
  const lx = 3 + jitter(k, 1, 7) * 2;
  const ly = jitter(k, 2, 7) * 2.5;
  const side = k % 2 ? 1 : -1;
  const arm = [lx + side * 7, ly, 25] as const;
  const wood = lowPoly((b) => {
    b.prism([0, 0, -ROOT], [lx, ly, 25], 1.9, 1.3, 5, WOOD[k % 3]);
    b.prism([lx, ly, 23.4], [...arm], 0.9, 0.6, 4, WOOD[(k + 1) % 3]);
    b.prism([arm[0], ly, 25], [arm[0], ly, 22], 0.25, 0.25, 3, IRON);
    b.prism([arm[0], ly, 21], [arm[0], ly, 22.6], 2.2, 0.5, 5, IRON);
    b.prism([arm[0], ly, 15.4], [arm[0], ly, 16.4], 1.9, 1.9, 5, IRON);
  }, k + 3);
  // (son verre luit un peu, le jour aussi : hub-light.ts)
  const glass = lowPoly((b) => {
    b.prism([arm[0], ly, 16.4], [arm[0], ly, 21], 1.7, 1.7, 5, GLASS[k % 2]);
  }, k + 3);
  const colors = glass.getAttribute("color");
  for (let v = 0; v < colors.count; v++) {
    colors.setX(v, Math.min(1, colors.getX(v)) + GLOW);
  }
  const merged = mergeGeometries([wood, glass]);
  wood.dispose();
  glass.dispose();
  return merged;
}

/** Une planche (repère : x en travers), son dessus à 0 : le kart roule dessus */
function plank(): BufferGeometry {
  const board = lowPoly((b) => {
    b.prism(
      [-WAY_HALF, 0, 0],
      [WAY_HALF, 0, 0],
      7,
      6.2,
      4,
      "#7dffc4",
      "#eafff3"
    );
  }, 5);
  board.computeBoundingBox();
  const { min, max } = board.boundingBox!;
  const long = 9.6 / (max.y - min.y);
  const thick = 2.4 / (max.z - min.z);
  board.translate(0, -(min.y + max.y) / 2, -max.z);
  board.scale(1, long, thick);
  return board;
}

interface Way {
  mesh: InstancedMesh;
  /** Les planches : leur place, leur tour ; montrées à (0..1) */
  at: Vector3[];
  turn: Quaternion[];
  shown: Float32Array;
  middle: Vector3;
  reach: number;
}

interface Chest {
  one: GhostChest;
  group: Group;
  lid: Mesh;
  open: number;
}

/**
 * Les bornes (toujours là, de près et de loin), les planches et les coffres fantômes : ils
 * paraissent un à un dans la lumière de la lanterne. Tout est dans la scène dès le départ
 * (rien à préparer la première nuit), rien n'est créé par image.
 */
export class SpectralView {
  private readonly geometries: BufferGeometry[] = [];
  private readonly wood: MeshBasicMaterial;
  private readonly mist: MeshBasicMaterial;
  private readonly posts: { near: Mesh; far: Mesh; x: number; y: number }[] =
    [];
  private readonly ways: Way[] = [];
  private readonly chests: Chest[] = [];
  private readonly matrix = new Matrix4();
  private readonly scale = new Vector3();
  private readonly spot = new Vector3();

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number,
    private readonly lantern: SpectralLantern,
    private readonly found: (id: string) => boolean
  ) {
    this.wood = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    );
    this.wood.name = "islets";
    this.mist = new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.66,
      depthWrite: false,
    });
    for (const [k, post] of GHOST_POSTS.entries()) {
      const geometry = this.keep(ghostPost(k));
      const near = new Mesh(geometry, this.wood);
      const far = new Mesh(geometry, this.wood);
      for (const one of [near, far]) {
        one.name = "borne-fantome";
        one.position.set(post.x, -post.y, post.z);
        one.updateMatrix();
        one.matrixAutoUpdate = false;
      }
      scene.add(near);
      farScene.add(far);
      this.posts.push({ near, far, x: post.x, y: post.y });
    }
    const board = this.keep(plank());
    for (const [w, deck] of lantern.decks.entries()) {
      const at: Vector3[] = [];
      const turn: Quaternion[] = [];
      for (let k = 0; k < deck.line.length; k += PLANK) {
        const [x, y, z] = deck.line[k];
        const [ax, ay] = deck.line[Math.max(0, k - 1)];
        const [bx, by] = deck.line[Math.min(deck.line.length - 1, k + 1)];
        // (jamais bien d'équerre)
        const way = Math.atan2(-(by - ay), bx - ax) + jitter(k, w, 3) * 0.07;
        at.push(new Vector3(x, -y, z));
        turn.push(new Quaternion().setFromAxisAngle(UP, way - Math.PI / 2));
      }
      const mesh = new InstancedMesh(board, this.mist, at.length);
      mesh.name = deck.id;
      mesh.frustumCulled = false;
      mesh.renderOrder = 3;
      const middle = at[Math.floor(at.length / 2)];
      const way: Way = {
        mesh,
        at,
        turn,
        shown: new Float32Array(at.length).fill(-1),
        middle,
        reach: Math.max(...at.map((one) => one.distanceTo(middle))),
      };
      for (let k = 0; k < at.length; k++) {
        this.lay(way, k, 0);
        mesh.setColorAt(k, new Color(k % 3 ? "#ffffff" : "#c8ffe6"));
      }
      scene.add(mesh);
      this.ways.push(way);
    }
    const [box, cover] = [this.keep(chestBox()), this.keep(chestLid())];
    for (const one of GHOST_CHESTS) {
      const group = new Group();
      const lid = new Mesh(cover, this.mist);
      lid.position.set(6.5, 0, 8);
      group.add(new Mesh(box, this.mist), lid);
      group.position.set(one.x, -one.y, one.z);
      group.rotation.z = one.way;
      group.scale.setScalar(0.001);
      scene.add(group);
      this.chests.push({ one, group, lid, open: found(one.id) ? 1.9 : 0 });
    }
  }

  /** Une planche montrée à `k` (0..1) : elle monte de la brume, à sa taille */
  private lay(way: Way, n: number, k: number) {
    if (Math.abs(way.shown[n] - k) < 0.004) {
      return false;
    }
    way.shown[n] = k;
    this.spot.copy(way.at[n]);
    this.spot.z -= (1 - k) * 9;
    this.scale.set(0.2 + 0.8 * k, k, k);
    if (k <= 0) {
      this.scale.setScalar(0);
    }
    way.mesh.setMatrixAt(
      n,
      this.matrix.compose(this.spot, way.turn[n], this.scale)
    );
    return true;
  }

  /** Une image : la caméra, le kart, la lumière de la lanterne (0..1) */
  render(
    dt: number,
    cameraX: number,
    cameraY: number,
    kart: { x: number; y: number },
    share: number
  ) {
    for (const { near, far, x, y } of this.posts) {
      near.visible = Math.hypot(cameraX - x, cameraY - y) < this.reach;
      far.visible = !near.visible;
    }
    for (const way of this.ways) {
      const off = Math.hypot(way.middle.x - kart.x, -way.middle.y - kart.y);
      const seen = share > 0 && off < way.reach + this.lantern.reach + 50;
      if (!seen) {
        way.mesh.visible = false;
        continue;
      }
      way.mesh.visible = true;
      let moved = false;
      for (let k = 0; k < way.at.length; k++) {
        const { x, y } = way.at[k];
        const d = Math.hypot(x - kart.x, -y - kart.y);
        moved =
          this.lay(way, k, shownAt(d, share, this.lantern.reach)) || moved;
      }
      if (moved) {
        way.mesh.instanceMatrix.needsUpdate = true;
      }
    }
    for (const chest of this.chests) {
      const { one, group, lid } = chest;
      const k = shownAt(
        Math.hypot(one.x - kart.x, one.y - kart.y),
        share,
        this.lantern.reach
      );
      group.visible = k > 0;
      if (k > 0) {
        group.scale.setScalar(CHEST_SCALE * k);
        chest.open +=
          ((this.found(one.id) ? 1.9 : 0) - chest.open) *
          (1 - Math.exp(-dt * 5));
        lid.rotation.y = chest.open;
      }
    }
  }

  private keep(geometry: BufferGeometry): BufferGeometry {
    this.geometries.push(geometry);
    return geometry;
  }

  dispose() {
    for (const { near, far } of this.posts) {
      near.removeFromParent();
      far.removeFromParent();
    }
    for (const { mesh } of this.ways) {
      mesh.removeFromParent();
      mesh.dispose();
    }
    for (const { group } of this.chests) {
      group.removeFromParent();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.wood.dispose();
    this.mist.dispose();
  }
}
