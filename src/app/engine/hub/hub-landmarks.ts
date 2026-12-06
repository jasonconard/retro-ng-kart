import { InstancedMesh, Object3D } from "three";
import { HUB_PROP_SCALE, Island, IslandProp } from "./island";
import {
  PropMaterials,
  PropPlacer,
  PropTints,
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
 * own models, their own materials: their lights glow at night as near. Placed again
 * with the props (when the kart has moved far enough): one draw per type.
 */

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

export class HubLandmarks {
  /** Per prop type: its mesh (null: none of its landmarks, or no model) */
  private readonly meshes: (InstancedMesh | null)[];
  private readonly tints: (PropTints | undefined)[];
  private readonly materials = new PropMaterials();
  private readonly placer = new PropPlacer();
  private readonly from2: number;
  private readonly to2: number;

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
      const mesh = counts[k] ? this.materials.mesh(type, counts[k]) : null;
      if (mesh) {
        parent.add(mesh);
      }
      return mesh;
    });
    this.tints = island.info.propTypes.map((type) => propTints(type));
  }

  /** Places the landmarks far from the kart (x, y) */
  place(x: number, y: number) {
    const island = this.island;
    const counts = this.meshes.map(() => 0);
    for (const landmark of this.landmarks) {
      const mesh = this.meshes[landmark.type];
      const dx = landmark.x - x;
      const dy = landmark.y - y;
      const d2 = dx * dx + dy * dy;
      if (!mesh || d2 <= this.from2 || d2 > this.to2) {
        continue;
      }
      this.placer.set(
        mesh,
        counts[landmark.type]++,
        landmark,
        landmarkGround(island, landmark, landmarkLoaded(island, landmark)),
        landmark.biome,
        this.tints[landmark.type]
      );
    }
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
