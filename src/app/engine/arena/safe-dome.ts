import { BufferAttribute, BufferGeometry, Color, Mesh, Object3D } from "three";
import {
  HubUniformsMaterial,
  SafeDomeUniforms,
  hubNodes,
  untranslated,
} from "../hub/hub-node-materials";
import { domeShown } from "../hub/race/hub-dome";

/** Its ring's columns (one draw, a few hundred triangles) */
const COLUMNS = 72;
/**
 * Its profile, from its foot: [height over the floor's middle (px), how far it leans
 * in (px), its opacity]. Lower and fainter than the arena's dome (inside it, the
 * game seen through it): a wall to the karts' roofs, fading out above
 */
export const SAFE_DOME_PROFILE: readonly (readonly [number, number, number])[] =
  [
    [-10, 0, 0.75],
    [22, 0, 0.7],
    [60, 10, 0.4],
    [96, 26, 0],
  ];

/**
 * The geometry on a ring of radius 1 round (0, 0): x, y its columns' directions, z
 * the profile's heights; `aLean` its lean in (px), `aWall` the angle round it (its
 * material times the radius: bricks as long whatever the radius) and the height,
 * `aFade` the profile's opacity
 */
export function safeDomeGeometry(): BufferGeometry {
  const rows = SAFE_DOME_PROFILE.length;
  // (a column more: the ring closed, its bricks going on along it)
  const columns = COLUMNS + 1;
  const position = new Float32Array(columns * rows * 3);
  const lean = new Float32Array(columns * rows);
  const wall = new Float32Array(columns * rows * 2);
  const fade = new Float32Array(columns * rows);
  for (let c = 0; c < columns; c++) {
    const angle = (c / COLUMNS) * Math.PI * 2;
    for (const [r, [height, inward, opacity]] of SAFE_DOME_PROFILE.entries()) {
      const k = c * rows + r;
      position[k * 3] = Math.cos(angle);
      position[k * 3 + 1] = Math.sin(angle);
      position[k * 3 + 2] = height;
      lean[k] = inward;
      wall[k * 2] = angle;
      wall[k * 2 + 1] = height - SAFE_DOME_PROFILE[0][0];
      fade[k] = opacity;
    }
  }
  const index: number[] = [];
  for (let c = 0; c < COLUMNS; c++) {
    for (let r = 0; r < rows - 1; r++) {
      const a = c * rows + r;
      const b = (c + 1) * rows + r;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("aLean", new BufferAttribute(lean, 1));
  geometry.setAttribute("aWall", new BufferAttribute(wall, 2));
  geometry.setAttribute("aFade", new BufferAttribute(fade, 1));
  geometry.setIndex(index);
  return geometry;
}

/**
 * The Survie's safe zone seen (survival.ts): a second dome, red, in the arena's own
 * (its look: its lattice of bricks drifting up, its glow at the foot; race/hub-dome.ts),
 * standing on the safe zone's edge and shrinking with it. One mesh made with the game
 * (compiled with the race's, before the start), its radius a uniform: nothing made or
 * allocated after, the vertex stage setting it at its radius. Low and faint, the game
 * seen through it from inside.
 */
export class SafeDome {
  readonly mesh: Mesh<BufferGeometry, HubUniformsMaterial<SafeDomeUniforms>>;
  private readonly uniforms: SafeDomeUniforms;
  /** Its first frame (its rise's clock), -1 before */
  private born = -1;

  constructor(parent: Object3D) {
    this.uniforms = {
      uTime: { value: 0 },
      uShow: { value: 0 },
      uColor: { value: new Color(0xb0_1c_14) },
      uGlow: { value: new Color(0xff_8a_5a) },
      uRadius: { value: 1 },
    };
    const material =
      hubNodes()?.safeDome(this.uniforms) ?? untranslated(this.uniforms);
    this.mesh = new Mesh(safeDomeGeometry(), material);
    this.mesh.name = "arena-safe-dome";
    // (after the arena's dome: seen through it)
    this.mesh.renderOrder = 21;
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }

  /** The radius it stands at (map px) */
  get radius(): number {
    return this.uniforms.uRadius.value;
  }

  /**
   * A frame: round (x, y) at `ground` (the floor's middle), `radius` its size,
   * `time` the game's (s: its bricks' drift)
   */
  render(
    now: number,
    x: number,
    y: number,
    ground: number,
    radius: number,
    time: number
  ) {
    if (this.born < 0) {
      this.born = now;
    }
    this.mesh.position.set(x, -y, ground);
    this.uniforms.uRadius.value = radius;
    this.uniforms.uTime.value = time;
    this.uniforms.uShow.value = domeShown(now - this.born, false);
  }

  /** A pause: its rise waits */
  shift(waited: number) {
    if (this.born >= 0) {
      this.born += waited;
    }
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
