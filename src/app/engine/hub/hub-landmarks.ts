import {
  Camera,
  Frustum,
  InstancedMesh,
  Matrix4,
  Object3D,
  Sphere,
} from "three";
import { HUB_PROP_SCALE, Island, IslandProp } from "./island";
import {
  PropMaterials,
  PropPlacer,
  PropTints,
  hasFarModel,
  landmarkGround,
  landmarkLoaded,
  propTints,
} from "./hub-props";

/**
 * The landmarks seen from afar: the props standing out on the horizon (the desert's
 * giants, the lighthouses, the alien ship, the cable car, the windmills, the towers,
 * the bridges...), all of the island's read once (landmarks.json, written by
 * tools/hub/island1_map.py --export) and drawn beyond the props' range, up to the
 * profile's distance. The props' layer draws them up to the near camera's reach (its
 * near pass: hidden behind the near ground as they should), this one in the far pass
 * (the coarse island's) from the props' range on: in between both, at the same place,
 * the near one drawn over the far one where it is not cut by the near camera. Their
 * own materials (their lights glow at night as near), in their poorer models seen
 * afar for the heaviest (hub-props.ts FAR_MODELS: beyond the props' range, they are
 * farther than LANDMARK_FAR_FROM), their own models for the others. Placed again
 * with the props (when the kart has moved far enough): one draw per type. Culled one
 * by one (`cull`, each frame): only those in the camera's view drawn, their instances
 * written again only when that changes (a type with none in view not drawn at all).
 */

/** A landmark placed (within the layer's distances): its ground, its sphere */
interface Placed {
  landmark: Landmark;
  z: number;
  sphere: Sphere;
}

/** A landmark: a prop, its ground's height (map px), its biome (as the points') */
export interface Landmark extends IslandProp {
  z: number;
  biome: number;
}

/** The island's landmarks (none when not exported: the layer draws nothing) */
export async function loadLandmarks(base: string): Promise<Landmark[]> {
  try {
    const response = await fetch(`${base}landmarks.json`);
    if (!response.ok) {
      return [];
    }
    const rows = (await response.json()) as number[][];
    return rows.map(([type, x, y, scale, rot, hue, z, biome]) => ({
      type,
      x,
      y,
      scale: (scale / 100) * HUB_PROP_SCALE,
      rotation: (rot * Math.PI) / 180,
      hue,
      z,
      biome,
    }));
  } catch {
    return [];
  }
}

/**
 * A landmark's sphere in the world (x, -y, z: as its instance), `radius` its model's
 * round its foot (model units): all of it inside whatever its turn
 */
export function landmarkSphere(
  landmark: Landmark,
  z: number,
  radius: number
): Sphere {
  const sphere = new Sphere();
  sphere.center.set(landmark.x, -landmark.y, z);
  sphere.radius = radius * landmark.scale;
  return sphere;
}

export class HubLandmarks {
  /** Per prop type: its mesh (null: none of its landmarks, or no model) */
  private readonly meshes: (InstancedMesh | null)[];
  private readonly tints: (PropTints | undefined)[];
  private readonly materials = new PropMaterials();
  private readonly placer = new PropPlacer();
  private readonly from2: number;
  private readonly to2: number;
  /** Per type: its model's radius round its foot (model units, widened as the props') */
  private readonly radii: number[];
  /** The landmarks placed, and which of them are in view (drawn) */
  private placed: Placed[] = [];
  private inView: boolean[] = [];
  private readonly frustum = new Frustum();
  private readonly view = new Matrix4();

  constructor(
    private readonly island: Island,
    private readonly landmarks: readonly Landmark[],
    parent: Object3D,
    /** Drawn beyond this distance of the kart (px: the props' range)... */
    from: number,
    /** ...and within this one (px: the profile's) */
    to: number
  ) {
    this.from2 = from * from;
    this.to2 = to * to;
    const counts = island.info.propTypes.map(() => 0);
    for (const landmark of landmarks) {
      counts[landmark.type]++;
    }
    this.meshes = island.info.propTypes.map((type, k) => {
      const mesh = counts[k]
        ? this.materials.mesh(type, counts[k], hasFarModel(type))
        : null;
      if (mesh) {
        parent.add(mesh);
      }
      return mesh;
    });
    this.tints = island.info.propTypes.map((type) => propTints(type));
    this.radii = this.meshes.map((mesh) => {
      const sphere = mesh?.geometry.boundingSphere;
      return sphere ? sphere.center.length() + sphere.radius : 0;
    });
  }

  /**
   * Places the landmarks far from the kart (x, y): all of them within the layer's
   * distances drawn until the next `cull`
   */
  place(x: number, y: number) {
    const island = this.island;
    this.placed = [];
    for (const landmark of this.landmarks) {
      const dx = landmark.x - x;
      const dy = landmark.y - y;
      const d2 = dx * dx + dy * dy;
      if (!this.meshes[landmark.type] || d2 <= this.from2 || d2 > this.to2) {
        continue;
      }
      const z = landmarkGround(
        island,
        landmark,
        landmarkLoaded(island, landmark)
      );
      this.placed.push({
        landmark,
        z,
        sphere: landmarkSphere(landmark, z, this.radii[landmark.type]),
      });
    }
    this.inView = this.placed.map(() => true);
    this.write();
  }

  /**
   * Only the landmarks in `camera`'s view drawn (its world matrix up to date): their
   * instances written again only when one comes into view or leaves it
   */
  cull(camera: Camera) {
    this.view.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse
    );
    this.frustum.setFromProjectionMatrix(this.view);
    let changed = false;
    this.placed.forEach((placed, k) => {
      const seen = this.frustum.intersectsSphere(placed.sphere);
      if (seen !== this.inView[k]) {
        this.inView[k] = seen;
        changed = true;
      }
    });
    if (changed) {
      this.write();
    }
  }

  /** The landmarks placed and in view written into their meshes */
  private write() {
    const counts = this.meshes.map(() => 0);
    this.placed.forEach(({ landmark, z }, k) => {
      const mesh = this.meshes[landmark.type];
      if (!mesh || !this.inView[k]) {
        return;
      }
      this.placer.set(
        mesh,
        counts[landmark.type]++,
        landmark,
        z,
        landmark.biome,
        this.tints[landmark.type]
      );
    });
    this.meshes.forEach((mesh, type) => {
      if (mesh) {
        PropPlacer.commit(mesh, counts[type]);
      }
    });
  }

  /** Landmarks drawn now (tests, HUD) */
  get drawn(): number {
    return this.meshes.reduce((sum, mesh) => sum + (mesh?.count ?? 0), 0);
  }

  dispose() {
    for (const mesh of this.meshes) {
      mesh?.geometry.dispose();
      mesh?.removeFromParent();
      mesh?.dispose();
    }
    this.materials.dispose();
  }
}
