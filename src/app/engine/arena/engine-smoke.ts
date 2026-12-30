import {
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Object3D,
  Vector3,
} from "three";
import { LowPolyBuilder } from "../world/lowpoly";
import type { EngineState } from "./wreck-rules";

/** En l'air à la fois : huit karts qui fument noir tiennent dedans */
export const MOST = 170;

/** Selon l'état du moteur : la couleur, une bouffée toutes les (ms), sa taille, sa vie */
export const SMOKE = {
  1: { colors: ["#ffffff", "#e6ebf0"], every: 190, size: 1.5, life: 850 },
  2: { colors: ["#b4b3bd", "#a3a1ac"], every: 120, size: 1.9, life: 1000 },
  3: { colors: ["#4a4550", "#38343e"], every: 70, size: 2.4, life: 1200 },
} as const satisfies Record<
  Exclude<EngineState, 0>,
  { colors: readonly string[]; every: number; size: number; life: number }
>;
/** (l'ombre des facettes assombrit déjà la boule : le blanc reste blanc) */
const COLORS = {
  1: SMOKE[1].colors.map((c) => new Color(c).multiplyScalar(1.35)),
  2: SMOKE[2].colors.map((c) => new Color(c).multiplyScalar(1.35)),
  3: SMOKE[3].colors.map((c) => new Color(c)),
};

/** Elle monte (px par ms) */
const RISE = 0.013;
const scaled = new Vector3();
/** Près de la caméra elle rapetisse, puis disparaît (px) : jamais devant les yeux */
const EYE_NONE = 10;
const EYE_FULL = 34;
/** ... celle du kart suivi, petite et toujours tout près */
const OWN_NONE = 4;
const OWN_FULL = 11;

/**
 * La fumée des moteurs : des boules opaques qui gonflent, montent, puis rétrécissent. On
 * lit de loin l'état d'un kart à leur couleur. Un seul appel de dessin pour tous les
 * karts, rien d'alloué en jouant (positions du monde).
 */
export class EngineSmoke {
  readonly mesh: InstancedMesh;
  private readonly born = new Float64Array(MOST).fill(-Infinity);
  private readonly life = new Float32Array(MOST);
  private readonly size = new Float32Array(MOST);
  private readonly from = new Float32Array(MOST * 3);
  private readonly speed = new Float32Array(MOST * 2);
  private readonly rise = new Float32Array(MOST);
  private next = 0;
  private until = -Infinity;
  private readonly matrix = new Matrix4();

  constructor(private readonly scene: Object3D) {
    const b = new LowPolyBuilder(() => 0, 5);
    b.blob([0, 0, 0], 1, 1, "#ffffff", 0.25, false);
    this.mesh = EngineSmoke.build(b.mesh()?.geometry ?? new BufferGeometry());
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  private static build(geometry: BufferGeometry): InstancedMesh {
    const material = new MeshBasicMaterial({ vertexColors: true });
    const mesh = new InstancedMesh(geometry, material, MOST);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    const none = new Matrix4().makeScale(0, 0, 0);
    for (let k = 0; k < MOST; k++) {
      mesh.setMatrixAt(k, none);
      mesh.setColorAt(k, COLORS[1][0]);
    }
    mesh.frustumCulled = false;
    return mesh;
  }

  /** Le même objet, à compiler avant la partie (sa matière à lui : jetée ensuite) */
  sample(): Object3D {
    return EngineSmoke.build(this.mesh.geometry);
  }

  /** Une bouffée, emportée un peu par le kart (vx, vy : px par ms) ; `share` : sa taille (petite, elle dure moins et monte moins) */
  puff(
    now: number,
    state: Exclude<EngineState, 0>,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    share = 1
  ) {
    const i = this.next;
    this.next = (i + 1) % MOST;
    const { size, life } = SMOKE[state];
    this.born[i] = now;
    this.life[i] = life * (share < 1 ? 0.55 : 1) * (0.85 + Math.random() * 0.3);
    this.size[i] = size * share * (0.8 + Math.random() * 0.4);
    this.from[i * 3] = x + (Math.random() - 0.5) * 1.5 * share;
    this.from[i * 3 + 1] = y + (Math.random() - 0.5) * 1.5 * share;
    this.from[i * 3 + 2] = z;
    this.rise[i] = RISE * (share < 1 ? 0.4 : 1);
    this.speed[i * 2] = vx + (Math.random() - 0.5) * 0.006;
    this.speed[i * 2 + 1] = vy + (Math.random() - 0.5) * 0.006;
    this.mesh.setColorAt(i, COLORS[state][i % 2]);
    this.mesh.instanceColor!.needsUpdate = true;
    this.until = Math.max(this.until, now + this.life[i]);
  }

  /** Une pause de tant (ms) : elles ont l'âge d'avant */
  shift(waited: number) {
    for (let i = 0; i < MOST; i++) {
      this.born[i] += waited;
    }
    this.until += waited;
  }

  render(now: number, eye: { x: number; y: number; z: number }) {
    const { mesh, matrix } = this;
    mesh.visible = now < this.until;
    if (!mesh.visible) {
      return;
    }
    mesh.layers.mask = this.scene.layers.mask;
    for (let i = 0; i < MOST; i++) {
      const age = now - this.born[i];
      const t = age / this.life[i];
      if (!(t >= 0 && t < 1)) {
        mesh.setMatrixAt(i, matrix.makeScale(0, 0, 0));
        continue;
      }
      // (elle gonfle vite, puis s'en va doucement)
      const grown = t < 0.3 ? 0.4 + 2 * t : 1 - ((t - 0.3) / 0.7) ** 2;
      // (l'élan du kart s'essouffle)
      const drift = age * (1 - t / 2);
      const x = this.from[i * 3] + this.speed[i * 2] * drift;
      const y = this.from[i * 3 + 1] + this.speed[i * 2 + 1] * drift;
      const z = this.from[i * 3 + 2] + this.rise[i] * age;
      const away = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
      const own = this.rise[i] < RISE * 0.9;
      const none = own ? OWN_NONE : EYE_NONE;
      const clear = (away - none) / ((own ? OWN_FULL : EYE_FULL) - none);
      const size = this.size[i] * grown * Math.min(1, Math.max(0, clear));
      matrix.makeRotationZ(age / 900 + i);
      matrix.scale(scaled.setScalar(size));
      matrix.setPosition(x, y, z);
      mesh.setMatrixAt(i, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshBasicMaterial).dispose();
    this.mesh.dispose();
  }
}
