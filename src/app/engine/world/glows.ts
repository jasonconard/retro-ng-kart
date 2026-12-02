import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from "three";

interface Glow {
  position: Vector3;
  size: number;
  color: string;
  /** 0..1, how often it flickers off */
  flicker: number;
}

/** Flicker: time slots (ms), a value 0..1 per glow and slot (no Math.random: stable) */
const FLICKER_SLOT = 90;

function hash(a: number, b: number): number {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43_758.5453;
  return x - Math.floor(x);
}

/** A glow's brightness now (0: off) */
export function flickerLevel(
  flicker: number,
  index: number,
  now: number
): number {
  if (!flicker) {
    return 1;
  }
  const slot = Math.floor(now / FLICKER_SLOT);
  // Bursts of off slots, rare, more frequent with `flicker`
  const burst = hash(index, Math.floor(slot / 12)) < flicker * 0.35;
  if (burst && hash(index + 0.5, slot) < 0.55) {
    return 0;
  }
  return 0.85 + 0.15 * hash(index + 0.25, slot);
}

/**
 * The glows around the lamps' heads, all drawn at once (one draw call): soft additive
 * discs turned to the camera every frame.
 */
export class Glows {
  private readonly glows: Glow[] = [];
  private mesh: InstancedMesh | null = null;
  private readonly matrix = new Matrix4();
  private readonly scale = new Vector3();

  /** A glow at a world position (x, y, z up), of a size in world units */
  add(
    x: number,
    y: number,
    z: number,
    size: number,
    color: string,
    flicker = 0
  ) {
    this.glows.push({ position: new Vector3(x, y, z), size, color, flicker });
  }

  get count(): number {
    return this.glows.length;
  }

  build(): InstancedMesh {
    const material = new MeshBasicMaterial({
      map: Glows.makeTexture(),
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    const mesh = new InstancedMesh(
      new PlaneGeometry(1, 1),
      material,
      this.glows.length
    );
    const color = new Color();
    for (const [i, glow] of this.glows.entries()) {
      mesh.setColorAt(i, color.set(glow.color));
    }
    // (the glows move with the camera's orientation: no bounding sphere to cull with)
    mesh.frustumCulled = false;
    // Drawn after the sprites they shine over
    mesh.renderOrder = 5;
    this.mesh = mesh;
    this.update(new Quaternion());
    return mesh;
  }

  /** Every glow faces the camera (its orientation) */
  update(cameraQuaternion: Quaternion, now = 0) {
    const mesh = this.mesh;
    if (!mesh) {
      return;
    }
    for (const [i, glow] of this.glows.entries()) {
      const size = glow.size * flickerLevel(glow.flicker, i, now);
      this.scale.set(size, size, 1);
      this.matrix.compose(glow.position, cameraQuaternion, this.scale);
      mesh.setMatrixAt(i, this.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** White radial gradient, tinted by each glow's color */
  private static makeTexture(): CanvasTexture {
    const size = 32;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    const gradient = ctx.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2
    );
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.25, "rgba(255,255,255,0.55)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    return new CanvasTexture(canvas);
  }
}
