import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Fog,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from "three";

/**
 * Le blizzard du Colosse de givre, dessiné : la brume de l'île (celle des deux scènes,
 * `haze`) se referme autour du kart, un voile couvre ce qui est au-delà et le ciel, des
 * traits de neige filent dans le vent. Les lueurs (son cœur, les feux) le percent : elles
 * ne connaissent ni la brume, ni ce qui les cache (`Glow`).
 */

const STREAKS = 150;
/** Les traits de neige : autour de la caméra, dans cette boîte (px) */
const BOX = { x: 170, y: 170, z: 90 };
const WIND = { x: 210, y: 90, z: -46 };
const WHITE = new Color("#c3d3e6");
const VEIL_RADIUS = 620;

export class StormView {
  private readonly veil: Mesh;
  private readonly veilMaterial: MeshBasicMaterial;
  private readonly streaks: InstancedMesh;
  private readonly seeds: Float32Array;
  private readonly matrix = new Matrix4();
  private readonly spot = new Vector3();
  private readonly size = new Vector3();
  private readonly turn = new Quaternion();
  private readonly color = new Color();
  private readonly near = { from: 0, to: 0 };

  constructor(root: Group) {
    this.veilMaterial = new MeshBasicMaterial({
      color: WHITE,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: BackSide,
      fog: false,
    });
    this.veil = new Mesh(
      new SphereGeometry(VEIL_RADIUS, 16, 10),
      this.veilMaterial
    );
    this.veil.frustumCulled = false;
    this.veil.renderOrder = -30;
    this.veil.name = "storm-veil";
    const streak = new BufferGeometry();
    streak.setAttribute(
      "position",
      new BufferAttribute(
        new Float32Array([
          -0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0,
        ]),
        3
      )
    );
    streak.setIndex([0, 1, 2, 0, 2, 3]);
    this.streaks = new InstancedMesh(
      streak,
      new MeshBasicMaterial({
        color: "#ffffff",
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
        side: DoubleSide,
        fog: false,
      }),
      STREAKS
    );
    this.streaks.frustumCulled = false;
    this.streaks.renderOrder = 20;
    this.seeds = Float32Array.from({ length: STREAKS * 4 }, () =>
      Math.random()
    );
    // (couchés dans le vent)
    this.turn.setFromUnitVectors(
      new Vector3(1, 0, 0),
      new Vector3(WIND.x, WIND.y, WIND.z).normalize()
    );
    root.add(this.veil, this.streaks);
  }

  /** `storm` 0..1 ; `sight` : jusqu'où voit le kart, à `back` px de la caméra */
  render(
    now: number,
    storm: number,
    sight: number,
    back: number,
    camera: Vector3 | null
  ) {
    const on = storm > 0.01 && camera !== null;
    this.veil.visible = on;
    this.streaks.visible = on;
    if (!on) {
      return;
    }
    this.near.from = back + sight * 0.3;
    this.near.to = back + sight * 1.12;
    this.veil.position.copy(camera);
    this.veilMaterial.opacity = Math.min(1, storm * 1.05);
    const t = now / 1000;
    const wrap = (value: number, size: number) =>
      (((value % size) + size) % size) - size / 2;
    for (let k = 0; k < STREAKS; k++) {
      const s = this.seeds;
      const pace = 0.75 + 0.5 * s[k * 4 + 3];
      this.spot.set(
        camera.x + wrap(s[k * 4] * BOX.x + WIND.x * pace * t - camera.x, BOX.x),
        camera.y +
          wrap(s[k * 4 + 1] * BOX.y + WIND.y * pace * t - camera.y, BOX.y),
        camera.z +
          wrap(s[k * 4 + 2] * BOX.z + WIND.z * pace * t - camera.z, BOX.z)
      );
      const shown = k / STREAKS < storm ? 1 : 0;
      this.size.set((5 + 5 * s[k * 4 + 3]) * shown, 0.42 * shown, 1);
      this.streaks.setMatrixAt(
        k,
        this.matrix.compose(this.spot, this.turn, this.size)
      );
    }
    this.streaks.instanceMatrix.needsUpdate = true;
  }

  /** La brume d'une scène, refermée d'autant ; après celle du temps qu'il fait */
  haze(fog: Fog, storm: number) {
    if (storm <= 0.01) {
      return;
    }
    const k = Math.min(1, storm * 1.2);
    fog.color.lerp(this.color.copy(WHITE), k);
    fog.near += (this.near.from - fog.near) * k;
    fog.far += (this.near.to - fog.far) * k;
  }

  dispose() {
    this.veil.geometry.dispose();
    this.veilMaterial.dispose();
    this.streaks.geometry.dispose();
    (this.streaks.material as MeshBasicMaterial).dispose();
    this.streaks.dispose();
  }
}

/** Une lueur ronde, face à la caméra, vue à travers tout (la neige, son armure) */
export class Glow {
  readonly mesh: Mesh;
  private readonly material: MeshBasicMaterial;

  constructor(root: Group, geometry: BufferGeometry, color: string) {
    this.material = new MeshBasicMaterial({
      color,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      fog: false,
      side: DoubleSide,
    });
    this.mesh = new Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 15;
    this.mesh.visible = false;
    root.add(this.mesh);
  }

  show(
    x: number,
    y: number,
    z: number,
    size: number,
    strength: number,
    camera: Vector3 | null
  ) {
    this.mesh.visible = strength > 0.01 && size > 0.1;
    if (!this.mesh.visible) {
      return;
    }
    this.mesh.position.set(x, y, z);
    this.mesh.scale.setScalar(size);
    this.material.opacity = Math.min(1, strength);
    if (camera) {
      this.mesh.lookAt(camera);
    }
  }

  dispose() {
    this.material.dispose();
  }
}

/** Le disque d'une lueur : plein au milieu, plus rien au bord (l'alpha de ses points) */
export function glowDisc(): BufferGeometry {
  const rings = [
    [0, 0.95],
    [0.2, 0.8],
    [0.5, 0.3],
    [1, 0],
  ];
  const sides = 22;
  const spots: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  for (const [r, alpha] of rings) {
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      spots.push(Math.cos(a) * r, Math.sin(a) * r, 0);
      colors.push(1, 1, 1, alpha);
    }
  }
  for (let k = 0; k + 1 < rings.length; k++) {
    for (let s = 0; s < sides; s++) {
      const a = k * sides + s;
      const b = k * sides + ((s + 1) % sides);
      index.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(spots), 3)
  );
  geometry.setAttribute(
    "color",
    new BufferAttribute(new Float32Array(colors), 4)
  );
  geometry.setIndex(index);
  return geometry;
}
