import {
  AdditiveBlending,
  BufferAttribute,
  Color,
  DoubleSide,
  Euler,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  Scene,
  Vector3,
} from "three";

/**
 * Rain falling around the point the camera looks at: drops (vertical streaks facing the
 * camera) and splash rings where they land; or snow (SNOW_STYLE: flakes drifting). Adapted from pk-project's RainHelper, for
 * this engine: z is up, the ground is z = 0 and a map pixel is a world unit.
 */
export interface RainStyle {
  /** Drops at density = 1 */
  maxDrops: number;
  /** Fall speed (world units / s) */
  speed: number;
  length: number;
  width: number;
  color: number;
  opacity: number;
  /** Height (above the ground) where the drops appear */
  top: number;
  /** Half size of the square area where it rains, around the camera target */
  area: number;
  splashColor: number;
  /** Sideways sway (world units / s): snowflakes drift */
  drift?: number;
  /** Even all over (flakes), not a streak fading at its top (drops) */
  even?: boolean;
}

export const RAIN_STYLE: RainStyle = {
  maxDrops: 1800,
  speed: 110,
  length: 2.4,
  width: 0.09,
  color: 0xc8_d8_ff,
  opacity: 0.55,
  top: 40,
  area: 70,
  splashColor: 0x6a_80_a8,
};

/** Snow: small flakes falling slowly, drifting, no splash (black: invisible) */
export const SNOW_STYLE: RainStyle = {
  maxDrops: 900,
  speed: 14,
  length: 0.3,
  width: 0.3,
  color: 0xff_ff_ff,
  opacity: 0.9,
  top: 34,
  area: 70,
  splashColor: 0x00_00_00,
  drift: 3,
  even: true,
};

const MAX_SPLASHES = 300;
/** Drops closer to the camera would be huge streaks: not there (world units) */
const CAMERA_CLEARANCE = 9;
const SPLASH_LIFE = 0.25;
const X_AXIS = new Vector3(1, 0, 0);
const ONE = new Vector3(1, 1, 1);
const HIDDEN = new Matrix4().makeScale(0, 0, 0);

export class Rain {
  private readonly drops: InstancedMesh;
  private readonly splashes: InstancedMesh;

  private readonly dropX: Float32Array;
  private readonly dropY: Float32Array;
  private readonly dropZ: Float32Array;
  /** Height of the ground where each drop lands */
  private readonly dropFloor: Float32Array;
  private readonly dropAlive: Uint8Array;
  private activeDrops = 0;

  private readonly splashPos = new Float32Array(MAX_SPLASHES * 3);
  private readonly splashAge = new Float32Array(MAX_SPLASHES).fill(SPLASH_LIFE);
  private nextSplash = 0;

  private readonly matrix = new Matrix4();
  private readonly position = new Vector3();
  private readonly scale = new Vector3();
  private readonly facing = new Quaternion();
  private readonly standUp = new Quaternion().setFromAxisAngle(
    X_AXIS,
    Math.PI / 2
  );
  private readonly yaw = new Euler();
  private readonly flat = new Quaternion();
  private readonly splashColor = new Color();
  private readonly splashBaseColor: Color;

  /**
   * @param groundAt height of the ground at a world position (x, y): where the drops
   * land
   * @param sheltered under a roof at a world position (x, y): no drop there
   */
  constructor(
    scene: Scene,
    private readonly density: number,
    private readonly groundAt: (x: number, y: number) => number = () => 0,
    private readonly style: RainStyle = RAIN_STYLE,
    private readonly sheltered: (x: number, y: number) => boolean = () => false
  ) {
    const n = style.maxDrops;
    this.dropFloor = new Float32Array(n);
    this.dropX = new Float32Array(n);
    this.dropY = new Float32Array(n);
    this.dropZ = new Float32Array(n);
    this.dropAlive = new Uint8Array(n);
    this.splashBaseColor = new Color(style.splashColor);
    this.drops = Rain.makeDrops(style);
    this.splashes = Rain.makeSplashes();
    // Drawn after the (transparent) karts and sprites
    this.drops.renderOrder = 10;
    this.splashes.renderOrder = 10;
    scene.add(this.drops, this.splashes);
  }

  private static makeDrops(style: RainStyle): InstancedMesh {
    // A streak along y, transparent at the top, opaque at the bottom (its origin);
    // stood up (y -> z) and turned to the camera in update
    const geo = new PlaneGeometry(style.width, style.length);
    geo.translate(0, style.length / 2, 0);
    const pos = geo.getAttribute("position");
    const colors = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) {
      const fade = !style.even && pos.getY(i) > style.length / 2;
      colors.set([1, 1, 1, fade ? 0 : 1], i * 4);
    }
    geo.setAttribute("color", new BufferAttribute(colors, 4));
    const mat = new MeshBasicMaterial({
      color: style.color,
      vertexColors: true,
      transparent: true,
      opacity: style.opacity,
      depthWrite: false,
      side: DoubleSide,
    });
    const mesh = new InstancedMesh(geo, mat, style.maxDrops);
    mesh.frustumCulled = false;
    mesh.count = 0;
    return mesh;
  }

  private static makeSplashes(): InstancedMesh {
    // (flat on the ground: the ring is in the xy plane)
    const geo = new RingGeometry(0.12, 0.22, 8);
    // Additive: fading the instance color to black makes the splash vanish
    const mat = new MeshBasicMaterial({
      color: 0xff_ff_ff,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });
    const mesh = new InstancedMesh(geo, mat, MAX_SPLASHES);
    mesh.frustumCulled = false;
    const black = new Color(0);
    const hidden = new Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_SPLASHES; i++) {
      mesh.setMatrixAt(i, hidden);
      mesh.setColorAt(i, black);
    }
    return mesh;
  }

  /**
   * @param dt seconds since the last frame
   * @param target the point (on the ground) the camera looks at
   * @param cameraAngle direction the camera looks to (radians, in the xy plane)
   * @param cameraX the camera's position (no drop right next to it)
   */
  update(
    dt: number,
    target: Vector3,
    cameraAngle: number,
    cameraX: number,
    cameraY: number
  ) {
    this.cameraX = cameraX;
    this.cameraY = cameraY;
    const count = Math.round(this.style.maxDrops * this.density);
    this.activeDrops = count;
    // The streaks face the camera
    this.yaw.set(0, 0, cameraAngle - Math.PI / 2);
    this.facing.setFromEuler(this.yaw).multiply(this.standUp);

    const area = this.style.area;
    for (let i = 0; i < count; i++) {
      if (!this.dropAlive[i]) {
        this.respawnDrop(i, target, true);
        if (!this.dropAlive[i]) {
          // (only sheltered places found: none this frame)
          this.drops.setMatrixAt(i, HIDDEN);
          continue;
        }
      }
      this.dropZ[i] -= this.style.speed * dt;
      if (this.style.drift) {
        // (each flake its own sway)
        this.dropX[i] +=
          Math.sin(this.dropZ[i] * 0.35 + i) * this.style.drift * dt;
      }
      if (
        Math.abs(this.dropX[i] - target.x) > area ||
        Math.abs(this.dropY[i] - target.y) > area
      ) {
        // The camera moved away: recycle the drop in the new area
        this.respawnDrop(i, target, true);
        if (!this.dropAlive[i]) {
          this.drops.setMatrixAt(i, HIDDEN);
          continue;
        }
      } else if (this.dropZ[i] <= this.dropFloor[i]) {
        if (this.style.splashColor) {
          this.addSplash(this.dropX[i], this.dropY[i], this.dropFloor[i]);
        }
        this.respawnDrop(i, target, false);
        if (!this.dropAlive[i]) {
          this.drops.setMatrixAt(i, HIDDEN);
          continue;
        }
      }
      this.position.set(this.dropX[i], this.dropY[i], this.dropZ[i]);
      this.matrix.compose(this.position, this.facing, ONE);
      this.drops.setMatrixAt(i, this.matrix);
    }
    this.drops.count = count;
    this.drops.instanceMatrix.needsUpdate = true;
    this.updateSplashes(dt);
  }

  private cameraX = 0;
  private cameraY = 0;

  private respawnDrop(i: number, target: Vector3, randomHeight: boolean) {
    const area = this.style.area;
    let x = 0;
    let y = 0;
    let found = false;
    for (let tries = 0; tries < 4; tries++) {
      x = target.x + (Math.random() * 2 - 1) * area;
      y = target.y + (Math.random() * 2 - 1) * area;
      if (
        Math.hypot(x - this.cameraX, y - this.cameraY) > CAMERA_CLEARANCE &&
        !this.sheltered(x, y)
      ) {
        found = true;
        break;
      }
    }
    if (!found && this.sheltered(x, y)) {
      this.dropAlive[i] = 0;
      return;
    }
    this.dropX[i] = x;
    this.dropY[i] = y;
    const floor = this.groundAt(x, y);
    this.dropFloor[i] = floor;
    // Random height on (re)activation so the drops don't fall in a single wave
    this.dropZ[i] = floor + (randomHeight ? Math.random() : 1) * this.style.top;
    this.dropAlive[i] = 1;
  }

  private addSplash(x: number, y: number, z: number) {
    const i = this.nextSplash;
    this.nextSplash = (this.nextSplash + 1) % MAX_SPLASHES;
    this.splashPos[i * 3] = x;
    this.splashPos[i * 3 + 1] = y;
    // Slightly above the ground (no z-fighting)
    this.splashPos[i * 3 + 2] = z + 0.05;
    this.splashAge[i] = 0;
  }

  private updateSplashes(dt: number) {
    for (let i = 0; i < MAX_SPLASHES; i++) {
      if (this.splashAge[i] >= SPLASH_LIFE) {
        continue;
      }
      this.splashAge[i] += dt;
      const t = Math.min(this.splashAge[i] / SPLASH_LIFE, 1);
      const s = t < 1 ? 0.4 + 1.6 * t : 0;
      this.position.set(
        this.splashPos[i * 3],
        this.splashPos[i * 3 + 1],
        this.splashPos[i * 3 + 2]
      );
      this.scale.set(s, s, s);
      this.matrix.compose(this.position, this.flat, this.scale);
      this.splashes.setMatrixAt(i, this.matrix);
      this.splashes.setColorAt(
        i,
        this.splashColor.copy(this.splashBaseColor).multiplyScalar(1 - t)
      );
    }
    this.splashes.instanceMatrix.needsUpdate = true;
    if (this.splashes.instanceColor) {
      this.splashes.instanceColor.needsUpdate = true;
    }
  }

  /** Drops currently falling (for the tests) */
  get dropCount(): number {
    return this.activeDrops;
  }
}
