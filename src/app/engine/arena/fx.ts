import {
  AdditiveBlending,
  BufferGeometry,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  Object3D,
} from "three";
import { LowPolyBuilder } from "../world/lowpoly";

interface Puff {
  mesh: Mesh;
  material: MeshBasicMaterial;
  born: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  grow: number;
}

const MAX_PUFFS = 220;
/** (la neige : aussi la fumée blanche ; la suie : la noire) */
export type PuffKind = "smoke" | "fire" | "slime" | "snow" | "soot";

/**
 * Puffs of smoke, fire or slime (flat-shaded balls, world coordinates): moving
 * (units per ms), growing (or falling: a negative growth, debris), fading. Blasts.
 */
export class Puffs {
  private readonly smoke: BufferGeometry;
  private readonly fire: BufferGeometry;
  private readonly slime: BufferGeometry;
  private readonly snow: BufferGeometry;
  private readonly soot: BufferGeometry;
  private readonly puffs: Puff[] = [];

  constructor(private readonly scene: Object3D) {
    const ball = (color: string, bright: boolean, seed: number) => {
      const b = new LowPolyBuilder(() => 0, seed);
      b.blob([0, 0, 0], 1, 1, color, 0.25, bright);
      return b.mesh()?.geometry ?? new BufferGeometry();
    };
    this.smoke = ball("#8a8590", false, 5);
    this.fire = ball("#ffb040", true, 9);
    this.slime = ball("#4ac83a", false, 13);
    this.snow = ball("#f2f7fc", false, 17);
    this.soot = ball("#242028", false, 21);
  }

  puff(
    now: number,
    kind: PuffKind,
    position: [number, number, number],
    velocity: [number, number, number],
    size: number,
    grow: number,
    life: number
  ) {
    if (this.puffs.length > MAX_PUFFS) {
      return;
    }
    const material = Puffs.material(kind);
    const mesh = new Mesh(this[kind], material);
    const [x, y, z] = position;
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(size);
    // (its group's layer: one still waiting for its shaders (the island's warm-up,
    // a circuit's traps just built) hides its puffs too, not drawn uncompiled)
    mesh.layers.mask = this.scene.layers.mask;
    this.scene.add(mesh);
    const [vx, vy, vz] = velocity;
    this.puffs.push({
      mesh,
      material,
      born: now,
      life,
      x,
      y,
      z,
      vx,
      vy,
      vz,
      size,
      grow,
    });
  }

  /** A puff's own material (fire: added light) */
  private static material(kind: PuffKind): MeshBasicMaterial {
    return new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: kind === "fire" ? AdditiveBlending : NormalBlending,
    });
  }

  /**
   * One puff of each kind (their own materials, the geometries shared), to compile
   * before the game (nothing compiled while it is played); not added to the scene
   */
  samples(): Mesh[] {
    return (["smoke", "fire", "slime", "snow", "soot"] as const).map(
      (kind) => new Mesh(this[kind], Puffs.material(kind))
    );
  }

  /** A pause over (`waited` ms): the puffs as old as before it */
  shift(waited: number) {
    for (const puff of this.puffs) {
      puff.born += waited;
    }
  }

  /** An explosion at a map position (fire, debris, smoke) */
  blast(
    now: number,
    x: number,
    y: number,
    z: number,
    kind: "fire" | "slime" = "fire",
    scale = 1
  ) {
    const w: [number, number, number] = [x, -y, z + 2];
    this.puff(now, kind, w, [0, 0, 0.004], 3 * scale, 0.04 * scale, 450);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + Math.random();
      const v = (0.02 + Math.random() * 0.03) * scale;
      this.puff(
        now,
        kind,
        w,
        [Math.cos(a) * v, Math.sin(a) * v, 0.03 + Math.random() * 0.03],
        1 + Math.random(),
        -0.0002,
        900
      );
    }
    this.puff(
      now,
      "smoke",
      [x, -y, z + 3],
      [0, 0, 0.006],
      5 * scale,
      0.006,
      1600
    );
  }

  render(now: number) {
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const puff = this.puffs[i];
      const age = now - puff.born;
      if (age > puff.life) {
        this.scene.remove(puff.mesh);
        puff.material.dispose();
        this.puffs.splice(i, 1);
        continue;
      }
      const t = age / puff.life;
      puff.mesh.position.set(
        puff.x + puff.vx * age,
        puff.y + puff.vy * age,
        puff.z + puff.vz * age - (puff.grow < 0 ? 0.000_04 * age * age : 0)
      );
      puff.mesh.scale.setScalar(
        Math.max(0.1, puff.size + Math.abs(puff.grow) * age)
      );
      puff.mesh.rotation.z = age / 900;
      const fadeIn = t < 0.1 ? t * 10 : 1;
      puff.material.opacity = Math.min(0.85, (1 - t) * 1.2) * fadeIn;
    }
  }

  dispose() {
    for (const puff of this.puffs) {
      this.scene.remove(puff.mesh);
      puff.material.dispose();
    }
    this.puffs.length = 0;
    this.smoke.dispose();
    this.fire.dispose();
    this.slime.dispose();
    this.snow.dispose();
    this.soot.dispose();
  }
}
