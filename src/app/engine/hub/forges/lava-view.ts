import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Mesh,
  type MeshBasicMaterial,
  Object3D,
  type Scene,
} from "three";
import type { Vec } from "../../world/lowpoly";
import {
  hubNodes,
  type LavaUniforms,
  untranslated,
} from "../hub-node-materials";
import { chance, type Kit, model, pickOf } from "../riviera/riviera-shapes";
import { tinyMaterial } from "../tiny/tiny-village-view";
import { ORE } from "./foundry-shapes";
import { plain } from "./foundry-view";
import {
  LAVA,
  LAVA_FACES,
  LAVA_PATHS,
  LAVA_POINTS,
  LAVA_SHORES,
} from "./lava.data";
import { platesTexture } from "./lava-plates";

/**
 * La lave vivante de la vallée, par-dessus la lave plate de l'île (qui garde ses hauteurs et
 * ses règles) : sa nappe qui coule de la source aux deux bassins, ses rives de basalte, des
 * croûtes qui dérivent, des bulles qui gonflent et éclatent.
 */

/** La moitié de la rivière (px) ; d'où elle s'anime */
const SIZE = 640;
const ALIVE = 1100;
/** Au-dessus de la lave du sol (px) */
const LIFT = 0.35;
/** Les croûtes : combien par chemin, leur vitesse (px/s), l'écart entre deux points */
const RAFTS = 3;
const DRIFT = 8;
const STRIDE = 24;
/** Les bulles : combien, leur vie (s), quand elles éclatent, leurs gouttes */
const BUBBLES = 22;
const BUBBLE_LIFE = 4.2;
const POP = 0.72;
const DROPS = 4;
/** L'orange de l'île (island.json lavaColor) */
const FLAT = "#ff681c";

const STRIP = 6;
const BASALT = ["#3a333f", "#332d38", "#403845", "#2d2832"];
const EMBERS = ["#8e2a12", "#a83812", "#6f2114"];

/** La nappe : les facettes du sol ; `flow` : le courant (monde), loin de la rive (px) */
export function lavaSheet(): BufferGeometry {
  const count = LAVA_POINTS.length / STRIP;
  const [position, flow] = [
    new Float32Array(count * 3),
    new Float32Array(count * 3),
  ];
  for (let k = 0; k < count; k++) {
    const [x, y, z, fx, fy, away] = LAVA_POINTS.slice(
      k * STRIP,
      (k + 1) * STRIP
    );
    position.set([x, -y, z + LIFT], k * 3);
    flow.set([fx, -fy, away], k * 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("flow", new BufferAttribute(flow, 3));
  // (y à l'envers : les facettes regardent le ciel dans l'autre sens)
  const faces: number[] = [];
  for (let k = 0; k < LAVA_FACES.length; k += 3) {
    faces.push(LAVA_FACES[k], LAVA_FACES[k + 2], LAVA_FACES[k + 1]);
  }
  geometry.setIndex(faces);
  return geometry;
}

/** Les rives : des dalles de basalte de travers, basses, la braise dessous côté lave */
function shore(kit: Kit, line: (typeof LAVA_SHORES)[number], n: number) {
  for (let k = 1; k < line.length; k++) {
    const [p, q] = [line[k - 1], line[k]];
    if (!p[6] || !q[6]) {
      continue;
    }
    const seed = k * 3 + n * 101;
    // (chaque dalle a sa taille ; une sur six manque)
    const slab = chance(seed, 5) > 0.17;
    const high = slab ? 0.9 + chance(seed, 7) * 1.7 : 0.5;
    const [inner, outer] = [2 + chance(seed, 9) * 2.6, 6 + chance(seed, 2) * 3];
    const point = (
      [x, y, z, nx, ny, bank]: readonly number[],
      off: number,
      up: number
    ): Vec => {
      const t = Math.max(0, off) / 8;
      return kit.at(x + nx * off, y + ny * off, z + (bank - z) * t + up);
    };
    const [a, b] = [point(p, -inner, high), point(q, -inner, high * 0.8)];
    const [c, d] = [point(q, outer, 0.5), point(p, outer, 0.4)];
    const [m0, m1] = [point(p, 2, high + 0.5), point(q, 2, high + 0.3)];
    const tone = pickOf(BASALT, chance(seed, 4) * 99);
    kit.quad(a, b, m1, m0, tone);
    kit.quad(m0, m1, c, d, pickOf(BASALT, chance(seed, 8) * 99));
    // (la tranche au-dessus de la lave, rougie)
    kit.quad(
      a,
      b,
      point(q, -inner + 0.6, -0.6),
      point(p, -inner + 0.6, -0.6),
      pickOf(EMBERS, chance(seed, 6) * 99),
      true
    );
    kit.tri(d, point(p, outer, -3), a, tone);
    kit.tri(c, b, point(q, outer, -3), tone);
  }
}

export const shoresModel = (): BufferGeometry =>
  model(LAVA, false, (kit) =>
    LAVA_SHORES.forEach((line, n) => shore(kit, line, n))
  );

/** Une croûte : une plaque sombre un peu bombée, son tour de braise */
export function raftModel(): BufferGeometry {
  return model([0, 0], false, (kit) => {
    const f = kit.frame(0, 0);
    const parts = 7;
    const ring = (k: number, r: number, z: number): Vec => {
      const a = ((k % parts) / parts) * Math.PI * 2;
      const wide = r * (0.78 + chance(k % parts, 3) * 0.44);
      return f(Math.cos(a) * wide, Math.sin(a) * wide * 0.72, z);
    };
    for (let k = 0; k < parts; k++) {
      kit.tri(
        ring(k, 0.86, 0.12),
        ring(k + 1, 0.86, 0.12),
        f(0.05, 0, 0.2),
        pickOf(BASALT, k)
      );
      kit.quad(
        ring(k, 1.06, -0.05),
        ring(k + 1, 1.06, -0.05),
        ring(k + 1, 0.86, 0.12),
        ring(k, 0.86, 0.12),
        k % 2 ? "#c8431a" : "#a83812",
        true
      );
    }
  });
}

/** Où gonflent les bulles : au large, jamais contre une rive */
export function bubbleSpots(): readonly Vec[] {
  const wide: Vec[] = [];
  for (let k = 0; k < LAVA_POINTS.length; k += STRIP) {
    if (LAVA_POINTS[k + 5] > 13) {
      wide.push([LAVA_POINTS[k], -LAVA_POINTS[k + 1], LAVA_POINTS[k + 2]]);
    }
  }
  const step = wide.length / BUBBLES;
  return Array.from(
    { length: BUBBLES },
    (_, k) => wide[Math.floor((k + chance(k, 8) * 0.9) * step)]
  );
}

export class LavaView {
  private readonly group = new Group();
  private readonly uniforms: LavaUniforms = {
    tPlates: { value: platesTexture() },
    uLavaTime: { value: 0 },
    uLava: { value: new Color(FLAT) },
  };
  private readonly flow =
    hubNodes()?.lava(this.uniforms) ?? untranslated(this.uniforms);
  private readonly rock = tinyMaterial();
  private readonly hot = plain("forges-bulles");
  private readonly rafts: InstancedMesh;
  private readonly blobs: InstancedMesh;
  private readonly spots = bubbleSpots();
  private readonly spot = new Object3D();
  private readonly still: Mesh[];
  private time = 0;

  constructor(
    scene: Scene,
    private readonly reach: number
  ) {
    const { group, rock, hot, flow } = this;
    this.still = [new Mesh(lavaSheet(), flow), new Mesh(shoresModel(), rock)];
    this.rafts = this.swarm(raftModel(), rock, LAVA_PATHS.length * RAFTS);
    this.blobs = this.swarm(
      model([0, 0], false, (kit) => kit.b.blob([0, 0, 0], 1, 1, ORE.hotter, 0)),
      hot,
      BUBBLES * (1 + DROPS)
    );
    ["nappe", "rives"].forEach(
      (name, k) => (this.still[k].name = `forges-lave-${name}`)
    );
    this.rafts.name = "forges-lave-croutes";
    this.blobs.name = "forges-lave-bulles";
    group.add(...this.still, this.rafts, this.blobs);
    group.position.set(LAVA[0], -LAVA[1], 0);
    this.move();
    scene.add(group);
  }

  private swarm(
    geometry: BufferGeometry,
    material: MeshBasicMaterial,
    count: number
  ): InstancedMesh {
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    return mesh;
  }

  render(dt: number, cameraX: number, cameraY: number) {
    const away = Math.hypot(cameraX - LAVA[0], cameraY - LAVA[1]);
    this.group.visible = away < this.reach - SIZE;
    if (!this.group.visible) {
      return;
    }
    this.time += dt;
    this.uniforms.uLavaTime.value = this.time;
    const alive = away < ALIVE + SIZE;
    this.rafts.visible = this.blobs.visible = alive;
    if (alive) {
      this.move();
    }
  }

  private move() {
    const { time, rafts, blobs, spot, spots } = this;
    LAVA_PATHS.forEach((path, p) => {
      const long = (path.length - 1) * STRIDE;
      for (let k = 0; k < RAFTS; k++) {
        const id = p * RAFTS + k;
        const far =
          (time * DRIFT + ((k + chance(id, 4)) / RAFTS) * long) % long;
        const n = Math.min(path.length - 2, Math.floor(far / STRIDE));
        const t = far / STRIDE - n;
        const [a, b] = [path[n], path[n + 1]];
        // (elle naît de la source, elle fond dans le bassin)
        const size =
          (4 + chance(id, 9) * 4.5) * Math.min(1, far / 60, (long - far) / 60);
        const side = (chance(id, 6) - 0.5) * 16;
        const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
        const run = Math.hypot(dx, dy) || 1;
        spot.position.set(
          a[0] + dx * t - (dy / run) * side - LAVA[0],
          -(a[1] + dy * t + (dx / run) * side - LAVA[1]),
          a[2] + (b[2] - a[2]) * t + LIFT + Math.sin(time * 1.3 + id) * 0.15
        );
        spot.rotation.set(
          Math.sin(time * 0.8 + id * 2) * 0.05,
          Math.cos(time * 0.7 + id) * 0.05,
          id * 2.4 + time * (chance(id, 2) - 0.5) * 0.3
        );
        spot.scale.setScalar(Math.max(0.001, size));
        spot.updateMatrix();
        rafts.setMatrixAt(id, spot.matrix);
      }
    });
    rafts.instanceMatrix.needsUpdate = true;
    spot.rotation.set(0, 0, 0);
    spots.forEach(([x, y, z], k) => {
      const t = (time / BUBBLE_LIFE + chance(k, 12)) % 1;
      const big = 2.6 + chance(k, 3) * 3;
      // (le dôme gonfle, tremble, éclate)
      const swell =
        t < POP ? big * Math.sin((t / POP) * Math.PI * 0.5) ** 1.5 : 0.001;
      spot.position.set(x, y, z);
      spot.scale.set(swell, swell, Math.max(0.001, swell * 0.72));
      spot.updateMatrix();
      blobs.setMatrixAt(k * (1 + DROPS), spot.matrix);
      const u = (t - POP) / (1 - POP);
      for (let d = 0; d < DROPS; d++) {
        const a = d * 1.7 + k;
        const out = big * (0.6 + u * 1.5);
        spot.position.set(
          x + Math.cos(a) * out,
          y + Math.sin(a) * out,
          z + (7 + d * 2) * 4 * u * (1 - u)
        );
        spot.scale.setScalar(u > 0 ? 0.9 * (1 - u * 0.6) : 0.001);
        spot.updateMatrix();
        blobs.setMatrixAt(k * (1 + DROPS) + 1 + d, spot.matrix);
      }
    });
    blobs.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.group.removeFromParent();
    for (const mesh of this.still) {
      mesh.geometry.dispose();
    }
    for (const mesh of [this.rafts, this.blobs]) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    for (const material of [this.flow, this.rock, this.hot]) {
      material.dispose();
    }
    this.uniforms.tPlates.value.dispose();
  }
}
