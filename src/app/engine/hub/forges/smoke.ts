import {
  DynamicDrawUsage,
  InstancedMesh,
  type MeshBasicMaterial,
  Object3D,
} from "three";
import { model } from "../riviera/riviera-shapes";

/** Les fumées des cheminées : des bouffées rondes qui gonflent, penchent et s'effilochent */

/** Une bouche : (x, y vers le sud, hauteur, taille), dans le repère du groupe */
export type Stack = readonly [x: number, y: number, z: number, size: number];

/** Les bouffées d'une cheminée, leur vie (s), leur montée (px) */
const PUFFS = 6;
const LIFE = 7;
const RISE = 74;

export class Smoke {
  readonly mesh: InstancedMesh;
  private readonly spot = new Object3D();

  constructor(
    private readonly stacks: readonly Stack[],
    material: MeshBasicMaterial
  ) {
    const puff = model([0, 0], false, (kit) => {
      kit.b.blob([0, 0, 0], 1, 0.92, "#cfc8d2", 0.04);
      kit.b.blob([0.6, 0.3, 0.3], 0.75, 0.7, "#e2dce4", 0.04);
    });
    this.mesh = new InstancedMesh(puff, material, stacks.length * PUFFS);
    this.mesh.name = "forges-fumee";
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.render(0);
  }

  render(time: number) {
    const { mesh, spot, stacks } = this;
    for (let k = 0; k < stacks.length * PUFFS; k++) {
      const [x, y, z, size] = stacks[Math.floor(k / PUFFS)];
      const t = (time / LIFE + k / PUFFS + k * 0.013) % 1;
      const drift = 30 * t * t;
      spot.position.set(
        x + drift + Math.sin(k * 5 + t * 4) * 3,
        drift * 0.6 - y,
        z + RISE * t
      );
      spot.rotation.z = k * 2 + t;
      spot.scale.setScalar(
        Math.max(0.001, size * (0.55 + 0.9 * t) * Math.min(1, (1 - t) * 3))
      );
      spot.updateMatrix();
      mesh.setMatrixAt(k, spot.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}
