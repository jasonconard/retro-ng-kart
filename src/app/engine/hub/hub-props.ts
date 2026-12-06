import {
  BufferGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Object3D,
  Quaternion,
  Vector3,
} from "three";
import { LowPolyBuilder, Vec } from "../world/lowpoly";
import { Island } from "./island";
import { litByHub } from "./hub-light";

/**
 * The island's props (trees, rocks, lampposts...) near the kart: one low-poly model per
 * type, drawn as instances (one draw per type), placed again when the kart has moved
 * far enough.
 */

/** Props drawn within this distance of the kart (map px) */
const DEFAULT_RANGE = 2600;
/** The instances are placed again when the kart has moved this far (map px) */
const REPLACE_DISTANCE = 300;
/** At most this many props of one type drawn */
const MAX_PER_TYPE = 12_000;

const BARK = "#6b4a2b";
const BARK_DARK = "#4e3520";
const PINE = "#2f6b45";
const PINE_DARK = "#24553a";
const SNOW = "#eef3f7";

/** The models: built at the origin, ground at z 0, scale 1 */
const MODELS: Record<string, (b: LowPolyBuilder, o: Vec) => void> = {
  pine: (b, o) => pine(b, o, false),
  snowpine: (b, o) => pine(b, o, true),
  oak: (b) => b.add({ type: "tree", x: 0, y: 0 }),
  birch: (b, o) => {
    b.prism(o, [0, 0, 20], 1.4, 1, 5, "#e8e4da");
    b.blob([0, 0, 22], 7, 9, "#7fbf4d");
    b.blob([3, 2, 17], 5, 5, "#6aaa3f");
  },
  palm: (b) => b.add({ type: "palm", x: 0, y: 0 }),
  jungletree: (b, o) => {
    b.prism(o, [0, 0, 26], 3, 2, 6, BARK_DARK);
    b.blob([0, 0, 30], 15, 7, "#1f7a3e");
    b.blob([7, 3, 25], 9, 5, "#2a8f48");
    b.blob([-6, -4, 27], 9, 5, "#1b6b37");
  },
  sakura: (b, o) => {
    b.prism(o, [0, 0, 12], 2.2, 1.6, 5, "#5a3a33");
    b.prism([0, 0, 10], [5, 2, 17], 1.2, 0.9, 5, "#5a3a33");
    b.blob([0, 0, 19], 11, 7, "#f2a7c3");
    b.blob([6, 3, 18], 7, 5, "#f7c1d5");
    b.blob([-5, -3, 16], 7, 5, "#e88fb2");
  },
  cactus: (b) => b.add({ type: "cactus", x: 0, y: 0 }),
  deadtree: (b, o) => {
    b.prism(o, [0, 0, 16], 1.8, 1, 5, "#5b5048");
    b.prism([0, 0, 9], [5, 1, 15], 0.9, 0.5, 4, "#5b5048");
    b.prism([0, 0, 12], [-4, -2, 18], 0.8, 0.4, 4, "#4c433c");
  },
  bush: (b) => b.add({ type: "bush", x: 0, y: 0 }),
  rock: (b) => b.add({ type: "rock", x: 0, y: 0, color: "#7d776f" }),
  boulder: (b) => b.add({ type: "boulder", x: 0, y: 0, color: "#6c665f" }),
  reed: (b) => {
    for (const [x, y, h] of [
      [0, 0, 9],
      [1.5, 1, 7],
      [-1.2, 1.4, 8],
      [0.8, -1.5, 6],
    ]) {
      b.prism([x, y, 0], [x * 1.2, y * 1.2, h], 0.35, 0.2, 3, "#6f8a3a");
      b.prism(
        [x * 1.2, y * 1.2, h - 2],
        [x * 1.2, y * 1.2, h],
        0.6,
        0.6,
        4,
        "#5b3d22"
      );
    }
  },
  mushroom: (b, o) => {
    b.prism(o, [0, 0, 14], 3.5, 3, 7, "#efe6d2");
    b.blob([0, 0, 16], 14, 6, "#d8342f");
    b.blob([5, 3, 20], 2, 1.2, "#ffffff", 0.1, true);
    b.blob([-4, 4, 19], 1.8, 1.1, "#ffffff", 0.1, true);
    b.blob([-2, -5, 20], 2, 1.2, "#ffffff", 0.1, true);
  },
  lamppost: (b, o) => {
    b.prism(o, [0, 0, 26], 0.9, 0.7, 6, "#3a3d4a");
    b.prism([0, 0, 25], [4, 0, 26], 0.6, 0.6, 4, "#3a3d4a");
    b.blob([4, 0, 25], 1.8, 1.4, "#ffe9a6", 0.1, true);
  },
};

function pine(b: LowPolyBuilder, o: Vec, snowy: boolean) {
  b.prism(o, [0, 0, 8], 1.6, 1.2, 5, BARK);
  const tiers: [number, number, number][] = [
    [6, 11, 12],
    [13, 8.5, 10],
    [19, 6, 9],
  ];
  for (const [z, radius, height] of tiers) {
    b.pyramid([0, 0, z], radius * 2, height, z * 0.3, snowy ? "#3d6e57" : PINE);
    b.pyramid(
      [0, 0, z + height * 0.45],
      radius * 1.2,
      height * 0.6,
      z,
      snowy ? SNOW : PINE_DARK
    );
  }
}

export class HubProps {
  private readonly meshes: (InstancedMesh | null)[];
  private readonly material = litByHub(
    new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
  );
  private placedAt: [number, number] | null = null;
  private readonly matrix = new Matrix4();
  private readonly position = new Vector3();
  private readonly quaternion = new Quaternion();
  private readonly scale = new Vector3();
  private readonly up = new Vector3(0, 0, 1);

  constructor(
    private readonly island: Island,
    parent: Object3D,
    /** Drawn within this distance (px): the profile */
    private readonly range = DEFAULT_RANGE
  ) {
    this.meshes = island.info.propTypes.map((type) => {
      const geometry = HubProps.model(type);
      if (!geometry) {
        return null;
      }
      // (each instance's biome: the weather's ground, snow on the trees)
      geometry.setAttribute(
        "hubBiome",
        new InstancedBufferAttribute(new Float32Array(MAX_PER_TYPE), 1)
      );
      const mesh = new InstancedMesh(geometry, this.material, MAX_PER_TYPE);
      mesh.count = 0;
      mesh.frustumCulled = false;
      parent.add(mesh);
      return mesh;
    });
  }

  private static model(type: string): BufferGeometry | null {
    const build = MODELS[type];
    if (!build) {
      return null;
    }
    const builder = new LowPolyBuilder(() => 0, type.length * 31);
    // (lit by the hour in the hub's shader)
    builder.albedo = true;
    build(builder, [0, 0, 0]);
    const mesh = builder.mesh();
    if (!mesh) {
      return null;
    }
    (mesh.material as MeshBasicMaterial).dispose();
    return mesh.geometry;
  }

  /** Places the props around the kart again when it has moved far enough */
  update(x: number, y: number, force = false) {
    if (
      !force &&
      this.placedAt &&
      Math.hypot(x - this.placedAt[0], y - this.placedAt[1]) < REPLACE_DISTANCE
    ) {
      return;
    }
    this.placedAt = [x, y];
    const island = this.island;
    const size = island.info.region * island.info.cell;
    const counts = this.meshes.map(() => 0);
    const range = this.range;
    const range2 = range * range;
    for (
      let ry = Math.floor((y - range) / size);
      ry <= Math.floor((y + range) / size);
      ry++
    ) {
      for (
        let rx = Math.floor((x - range) / size);
        rx <= Math.floor((x + range) / size);
        rx++
      ) {
        const region = island.region(rx, ry);
        if (!region) {
          island.ensureRegion(rx, ry);
          continue;
        }
        for (const prop of region.props) {
          const mesh = this.meshes[prop.type];
          const dx = prop.x - x;
          const dy = prop.y - y;
          if (!mesh || dx * dx + dy * dy > range2) {
            continue;
          }
          const index = counts[prop.type];
          if (index >= MAX_PER_TYPE) {
            continue;
          }
          counts[prop.type]++;
          this.position.set(
            prop.x,
            -prop.y,
            island.heightAt(prop.x, prop.y) - 0.5
          );
          this.quaternion.setFromAxisAngle(this.up, prop.rotation);
          this.scale.setScalar(prop.scale);
          this.matrix.compose(this.position, this.quaternion, this.scale);
          mesh.setMatrixAt(index, this.matrix);
          (mesh.geometry.getAttribute("hubBiome").array as Float32Array)[
            index
          ] = island.biomeIndexAt(prop.x, prop.y);
        }
      }
    }
    this.meshes.forEach((mesh, type) => {
      if (mesh) {
        mesh.count = counts[type];
        mesh.instanceMatrix.needsUpdate = true;
        mesh.geometry.getAttribute("hubBiome").needsUpdate = true;
      }
    });
  }

  /** Placed again at the next update (new regions loaded) */
  invalidate() {
    this.placedAt = null;
  }

  dispose() {
    for (const mesh of this.meshes) {
      mesh?.geometry.dispose();
      mesh?.removeFromParent();
      mesh?.dispose();
    }
    this.material.dispose();
  }
}
