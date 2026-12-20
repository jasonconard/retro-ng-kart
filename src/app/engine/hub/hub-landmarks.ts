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
  farSplits,
  hasFarModel,
  landmarkGround,
  landmarkLoaded,
  propTints,
  variantSlot,
  variantSlots,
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

/**
 * The props out of the camera's sight (Lava Works' bowl seen from outside:
 * hub-crater-cull.ts CraterCull): `within` a cheap first test (map px, the prop's
 * reach), `holds` the whole one (its top and its bottom too, px)
 */
export interface PropHider {
  within(x: number, y: number, reach: number): boolean;
  holds(
    x: number,
    y: number,
    reach: number,
    top: number,
    bottom?: number
  ): boolean;
}

export class HubLandmarks {
  /**
   * Per prop type: its mesh (null: none of its landmarks, or no model), then the
   * variants' own of the types drawn in one mesh per variant (SPLIT_VARIANTS)
   */
  private readonly meshes: (InstancedMesh | null)[];
  /** Per type: its variants' own meshes' slots (null: drawn in one mesh) */
  private readonly variants: (Map<number, number> | null)[];
  private readonly tints: (PropTints | undefined)[];
  private readonly materials: PropMaterials;
  private readonly placer = new PropPlacer();
  private readonly from2: number;
  private readonly to2: number;
  /**
   * Per slot (as `meshes`): its model's radius round its foot (model units, widened
   * as the props')
   */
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
    to: number,
    /** The heavy props' poorer models made from their own too (`lighterFar`) */
    lighter = false
  ) {
    this.materials = new PropMaterials(lighter);
    this.from2 = from * from;
    this.to2 = to * to;
    const types = island.info.propTypes;
    // (in their poorer model afar: one mesh for all their variants, but the heavy
    // ones of the types drawn in one mesh per variant: one per variant, farSplits)
    this.variants = variantSlots(
      types.map((type) =>
        hasFarModel(type, lighter) && !farSplits(type, lighter) ? "" : type
      ),
      types.length
    );
    const variantOf: [number, number][] = [];
    this.variants.forEach((slots, k) => {
      for (const [variant, slot] of slots ?? []) {
        variantOf[slot] = [k, variant];
      }
    });
    const counts = Array.from(
      { length: Math.max(types.length, variantOf.length) },
      () => 0
    );
    for (const landmark of landmarks) {
      counts[this.slot(landmark)]++;
    }
    this.meshes = counts.map((count, slot) => {
      const [k, variant] = variantOf[slot] ?? [slot, undefined];
      const type = types[k];
      const mesh = count
        ? this.materials.mesh(type, count, hasFarModel(type, lighter), variant)
        : null;
      if (mesh) {
        parent.add(mesh);
      }
      return mesh;
    });
    this.tints = types.map((type) => propTints(type));
    this.radii = this.meshes.map((mesh) => {
      const sphere = mesh?.geometry.boundingSphere;
      return sphere ? sphere.center.length() + sphere.radius : 0;
    });
  }

  /**
   * Places the landmarks far from the kart (x, y): all of them within the layer's
   * distances drawn until the next `cull`
   */
  place(x: number, y: number, hider: PropHider | null = null) {
    const island = this.island;
    this.placed = [];
    for (const landmark of this.landmarks) {
      const dx = landmark.x - x;
      const dy = landmark.y - y;
      const d2 = dx * dx + dy * dy;
      const slot = this.slot(landmark);
      if (!this.meshes[slot] || d2 <= this.from2 || d2 > this.to2) {
        continue;
      }
      const z = landmarkGround(
        island,
        landmark,
        landmarkLoaded(island, landmark)
      );
      // (out of sight: its sphere's top under the hider's)
      const reach = this.radii[slot] * landmark.scale;
      if (
        hider?.within(landmark.x, landmark.y, reach) &&
        hider.holds(landmark.x, landmark.y, reach, z + reach, z)
      ) {
        continue;
      }
      this.placed.push({
        landmark,
        z,
        sphere: landmarkSphere(landmark, z, this.radii[slot]),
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

  /** A landmark's mesh's slot: its variant's own, or its type's */
  private slot(landmark: Landmark): number {
    return variantSlot(
      this.variants,
      landmark,
      this.island.info.propTypes[landmark.type],
      landmark.type
    );
  }

  /** The landmarks placed and in view written into their meshes */
  private write() {
    const counts = this.meshes.map(() => 0);
    this.placed.forEach(({ landmark, z }, k) => {
      const slot = this.slot(landmark);
      const mesh = this.meshes[slot];
      if (!mesh || !this.inView[k]) {
        return;
      }
      this.placer.set(
        mesh,
        counts[slot]++,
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

  /** Its meshes (the debug's measures: hubDebug.perfSweep) */
  allMeshes(): InstancedMesh[] {
    return this.meshes.filter((mesh) => mesh !== null);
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
