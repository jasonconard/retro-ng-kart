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
  add(x: number, y: number, z: number, size: number, color: string) {
    this.glows.push({ position: new Vector3(x, y, z), size, color });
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
  update(cameraQuaternion: Quaternion) {
    const mesh = this.mesh;
    if (!mesh) {
      return;
    }
    for (const [i, glow] of this.glows.entries()) {
      this.scale.set(glow.size, glow.size, 1);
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
