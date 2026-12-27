import {
  type BufferGeometry,
  DynamicDrawUsage,
  InstancedMesh,
  type MeshBasicMaterial,
  Object3D,
} from "three";
import { type Frame, type Kit, model } from "../riviera/riviera-shapes";
import { type Job, type Spot, toHall, type Worker } from "./foundry-layout";
import { bakeFire } from "./foundry-light";
import { ORE } from "./foundry-shapes";

/**
 * Les taupes forgeronnes : trapues, lunettes de soudeur sur le nez, tablier de cuir, deux
 * grandes mains roses. Un corps pour toutes ; leurs bras, un modèle par outil, qui bougent.
 */

const FUR = "#5d4d5c";
const FUR_DARK = "#4b3d4b";
const BELLY = "#7d6a78";
const PINK = "#f0a093";
const LEATHER = "#a5673a";

/** La hauteur de ses épaules */
export const SHOULDER = 4.4;

export const moleModel = (lit: boolean): BufferGeometry => {
  const geometry = model([0, 0], false, (kit) => {
    const f = kit.frame(0, 0);
    const { b } = kit;
    for (const side of [-1, 1]) {
      b.blob(f(0.7, side * 1.2, 0.5), 1.1, 0.6, PINK, 0.03);
    }
    b.blob(f(0, 0, 3), 2.5, 2.7, FUR, 0.03);
    b.blob(f(0.2, 0, 6.2), 2, 1.9, FUR, 0.03);
    b.blob(f(0.9, 0, 5.6), 1.4, 1.2, BELLY, 0.03);
    // (son museau, son nez rose, ses moustaches)
    b.prism(f(1.5, 0, 5.8), f(3.5, 0, 5.5), 1.05, 0.5, 8, BELLY);
    b.blob(f(3.7, 0, 5.6), 0.72, 0.66, PINK, 0.02);
    for (const side of [-1, 1]) {
      for (const dz of [-0.5, 0.2]) {
        kit.bar(
          f(2.9, side * 0.5, 5.5),
          f(2.6, side * 2, 5.5 + dz),
          0.06,
          "#efe3c8",
          3
        );
      }
      // (deux dents)
      kit.slab(f, [2.3, 2.7], [side * 0.05, side * 0.45], [4.3, 5], "#fbf3df");
      // (ses lunettes de soudeur)
      b.prism(
        f(1.3, side * 0.85, 6.9),
        f(2.1, side * 0.9, 6.9),
        0.92,
        0.86,
        9,
        ORE.brass
      );
      b.prism(
        f(2.1, side * 0.9, 6.9),
        f(2.16, side * 0.9, 6.9),
        0.6,
        0.6,
        9,
        "#8fe0d8"
      );
    }
    b.prism(f(-0.1, 0, 6.6), f(-0.1, 0, 7.3), 2.02, 1.9, 10, ORE.woodDark);
    // (son tablier de cuir, sa bavette, sa ceinture)
    const apron = (a: number, z: number, r: number) =>
      f(Math.cos(a) * r, Math.sin(a) * r, z);
    for (let k = -3; k < 3; k++) {
      const [p, q] = [k * 0.32, (k + 1) * 0.32];
      kit.quad(
        apron(p, 1, 2.6),
        apron(q, 1, 2.6),
        apron(q, 3, 2.68),
        apron(p, 3, 2.68),
        LEATHER
      );
      kit.quad(
        apron(p, 3, 2.68),
        apron(q, 3, 2.68),
        apron(q, 4.6, 2.25),
        apron(p, 4.6, 2.25),
        "#b87544"
      );
    }
    b.prism(f(0, 0, 2.8), f(0, 0, 3.2), 2.62, 2.62, 12, ORE.woodDark);
    b.blob(f(-2.5, 0, 1.6), 0.5, 0.5, PINK, 0.03);
    b.blob(f(-0.6, 0, 7.6), 1.4, 0.7, FUR_DARK, 0.05);
  });
  return lit ? bakeFire(geometry, null) : geometry;
};

/** Les bras et l'outil : l'origine aux épaules, tendus vers l'avant */
const ARMS: Record<Job, (kit: Kit, f: Frame) => void> = {
  lever: (kit, f) => {
    kit.bar(f(2, 0, 0.4), f(6.4, 0, 1), 0.3, ORE.iron);
    kit.b.blob(f(6.4, 0, 1), 0.7, 0.7, ORE.brass, 0.02);
  },
  bellows: (kit, f) => kit.bar(f(2.6, -2, 0), f(2.6, 2, 0), 0.4, ORE.woodDark),
  shovel: (kit, f) => {
    kit.bar(f(0.8, 0, 0.8), f(6, 0, -2.4), 0.28, ORE.wood);
    kit.slab(f, [5.6, 8], [-1.2, 1.2], [-3.1, -2.6], ORE.ironLight);
    kit.b.blob(f(6.9, 0, -2.2), 0.9, 0.6, ORE.coal, 0.2);
  },
  anvil: (kit, f) => {
    kit.bar(f(2.4, 1, -0.4), f(6, 1, 1), 0.3, ORE.wood);
    kit.slab(
      f,
      [5.2, 6.9],
      [-0.2, 2.2],
      [0.2, 2],
      ORE.iron,
      ORE.ironLight,
      true
    );
  },
  wave: (kit, f) => {
    kit.bar(f(2.6, 1, -0.2), f(2.9, 1, 2.6), 0.2, ORE.wood);
    kit.quad(
      f(2.9, 1, 2.6),
      f(2.8, 1, 1.1),
      f(2.6, 3.2, 1.2),
      f(2.7, 3.2, 2.7),
      ORE.copper
    );
  },
  pour: (kit, f) => {
    kit.bar(f(1.6, 0, 0), f(7, 0, -0.6), 0.26, ORE.iron);
    kit.drum(f, [7.6, 0], [-1.8, 0], 0.9, 1.2, 8, ORE.iron, ORE.hotter);
  },
  carry: (kit, f) => {
    for (const s of [-1.1, 1.1]) {
      kit.slab(
        f,
        [1.8, 4],
        [s - 0.9, s + 0.9],
        [0.1, 1.2],
        ORE.copper,
        ORE.copperLight,
        true
      );
    }
  },
};
export const armsModel = (job: Job, lit: boolean): BufferGeometry => {
  const geometry = model([0, 0], false, (kit) => {
    const f = kit.frame(0, 0);
    for (const side of [-1, 1]) {
      kit.bar(f(0, side * 2, 0), f(2.4, side * 1.2, -0.2), 0.62, FUR, 6);
      kit.b.blob(f(2.6, side * 1.1, -0.2), 0.95, 0.7, PINK, 0.03);
    }
    ARMS[job](kit, f);
  });
  return lit ? bakeFire(geometry, null) : geometry;
};

/** Le geste d'un métier à l'instant `t` : l'angle des bras (positif : vers le haut) */
export function gesture(job: Job, t: number): number {
  switch (job) {
    case "anvil": {
      // (lever lentement, frapper d'un coup)
      const beat = (t * 1.1) % 1;
      return beat < 0.75 ? beat * 1.5 : (1 - beat) * 4.5;
    }
    case "wave":
      return 0.7 + Math.sin(t * 5) * 0.35;
    case "shovel":
      return Math.sin(t * 2.4) * 0.4;
    case "bellows":
      return Math.sin(t * 2) * 0.35;
    case "lever":
      return Math.sin(t * 1.3) * 0.3;
    case "pour":
      return Math.sin(t * 0.8) * 0.12;
    default:
      return Math.sin(t * 1.6) * 0.06;
  }
}

/** Elles se retournent vers un kart à moins de ça (px) */
const NOTICE = 34;
/** Un kart lancé (px/s) les fait sursauter d'aussi loin : bras en l'air, ce temps (s) */
const FAST = 100;
/** (au-delà, il ne roule pas : il a été posé ailleurs) */
const PLACED = 600;
const SCARE = 52;
const JUMP = 0.9;
const LEAP = 5;

export class MoleCrew {
  readonly meshes: readonly InstancedMesh[];
  private readonly body: InstancedMesh;
  private readonly arms: readonly { mesh: InstancedMesh; job: Job }[];
  private readonly slots: readonly (readonly [number, number])[];
  private readonly turned: Float32Array;
  /** Ce qu'il reste de leur sursaut (s) */
  private readonly scared: Float32Array;
  private lastX = 1e6;
  private lastY = 1e6;
  private readonly spot = new Object3D();

  constructor(
    private readonly people: readonly Worker[],
    material: MeshBasicMaterial,
    lit: boolean,
    /** Leur repère : celui de la fonderie, ou la carte */
    private readonly local: (x: number, y: number) => Spot = toHall
  ) {
    const jobs = [...new Set(people.map(({ job }) => job))];
    const make = (geometry: BufferGeometry, count: number) => {
      const mesh = new InstancedMesh(geometry, material, count);
      mesh.name = "forges-taupes";
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      return mesh;
    };
    this.body = make(moleModel(lit), people.length);
    const counts = jobs.map(() => 0);
    this.slots = people.map(({ job }) => {
      const kind = jobs.indexOf(job);
      return [kind, counts[kind]++];
    });
    this.arms = jobs.map((job, k) => ({
      job,
      mesh: make(armsModel(job, lit), counts[k]),
    }));
    this.meshes = [this.body, ...this.arms.map(({ mesh }) => mesh)];
    this.turned = new Float32Array(people.map(({ way }) => way));
    this.scared = new Float32Array(people.length);
    this.spot.rotation.order = "ZYX";
    this.render(0, 0, 1e6, 1e6);
  }

  /** `kx`, `ky` : le kart (carte) */
  render(dt: number, time: number, kx: number, ky: number) {
    const { spot, turned } = this;
    const [ku, kv] = this.local(kx, ky);
    const pace = dt > 0 ? Math.hypot(kx - this.lastX, ky - this.lastY) / dt : 0;
    this.lastX = kx;
    this.lastY = ky;
    const rush = pace > FAST && pace < PLACED;
    for (let k = 0; k < this.people.length; k++) {
      const { u, v, way, job, z = 0 } = this.people[k];
      const off = Math.hypot(ku - u, kv - v);
      const near = off < NOTICE;
      const { scared } = this;
      if (scared[k] > 0) {
        scared[k] = Math.max(0, scared[k] - dt);
      } else if (rush && off < SCARE) {
        scared[k] = JUMP;
      }
      const goal = near ? Math.atan2(kv - v, ku - u) : way;
      const gap = Math.atan2(
        Math.sin(goal - turned[k]),
        Math.cos(goal - turned[k])
      );
      turned[k] += gap * Math.min(1, dt * 6);
      const t = time + k * 0.7;
      const fright = scared[k] / JUMP;
      const hop =
        fright > 0
          ? Math.sin(fright * Math.PI) * LEAP
          : near
            ? Math.abs(Math.sin(t * 7)) * 0.7
            : 0;
      spot.position.set(u, -v, z + 0.3 + hop);
      spot.rotation.set(0, 0, -turned[k]);
      spot.updateMatrix();
      this.body.setMatrixAt(k, spot.matrix);
      spot.position.z += SHOULDER;
      spot.rotation.set(
        0,
        fright > 0
          ? -1.5 - Math.sin(t * 40) * 0.2
          : -gesture(near ? "wave" : job, t),
        -turned[k]
      );
      spot.updateMatrix();
      const [kind, slot] = this.slots[k];
      this.arms[kind].mesh.setMatrixAt(slot, spot.matrix);
    }
    for (const mesh of this.meshes) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** La terre tremble : elles décollent toutes ensemble */
  jolt() {
    this.scared.fill(JUMP * 0.75);
  }

  dispose() {
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
  }
}
