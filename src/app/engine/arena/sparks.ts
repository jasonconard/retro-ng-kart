import {
  BoxGeometry,
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Object3D,
  Quaternion,
  Vector3,
} from "three";

/** En l'air à la fois : au-delà, les plus vieux cèdent leur place */
export const MOST = 180;
/** Ce qui retombe (px par ms²) */
const FALL = 0.000_16;
const SPARK = ["#fff3b0", "#ffd24a", "#ff9a2e"].map((c) => new Color(c));
const METAL = ["#b9bec8", "#7d8390", "#4a4d58"].map((c) => new Color(c));

const X = new Vector3(1, 0, 0);

/**
 * Les éclats d'un choc : des étincelles qui filent, et aux gros chocs des bouts de tôle
 * qui tournoient, rebondissent et restent un instant au sol. Un seul appel de dessin,
 * rien d'alloué en jouant (positions du monde : y = -y de la carte).
 */
export class Sparks {
  readonly mesh: InstancedMesh;
  private readonly born = new Float64Array(MOST).fill(-Infinity);
  private readonly life = new Float32Array(MOST);
  private readonly from = new Float32Array(MOST * 3);
  private readonly speed = new Float32Array(MOST * 3);
  /** Le sol sous le choc, la taille ; un bout de tôle : sa vitesse de rotation */
  private readonly floor = new Float32Array(MOST);
  private readonly size = new Float32Array(MOST);
  private readonly spin = new Float32Array(MOST);
  private next = 0;
  private until = -Infinity;
  private readonly matrix = new Matrix4();
  private readonly turn = new Quaternion();
  private readonly at = new Vector3();
  private readonly way = new Vector3();
  private readonly scale = new Vector3();

  constructor(private readonly scene: Object3D) {
    this.mesh = new InstancedMesh(
      new BoxGeometry(1, 1, 1),
      new MeshBasicMaterial(),
      MOST
    );
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.matrix.makeScale(0, 0, 0);
    for (let k = 0; k < MOST; k++) {
      this.mesh.setMatrixAt(k, this.matrix);
      this.mesh.setColorAt(k, SPARK[0]);
    }
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** Le même objet, à compiler avant la partie */
  sample(): Object3D {
    // (sa matière à lui : jetée une fois compilée)
    const one = new InstancedMesh(
      this.mesh.geometry,
      new MeshBasicMaterial(),
      MOST
    );
    this.matrix.makeScale(0, 0, 0);
    for (let k = 0; k < MOST; k++) {
      one.setMatrixAt(k, this.matrix);
      one.setColorAt(k, SPARK[0]);
    }
    one.frustumCulled = false;
    return one;
  }

  /**
   * Un choc de cette force (1 : pleine vitesse), à ce point du monde, `floor` le sol ;
   * (ux, uy) : vers où l'élan emporte les éclats
   */
  burst(
    now: number,
    x: number,
    y: number,
    floor: number,
    force: number,
    ux: number,
    uy: number
  ) {
    const strong = Math.min(1.6, force);
    const sparks = Math.round(4 + 12 * strong);
    const metal = strong < 0.6 ? 0 : Math.round(5 * strong);
    for (let k = 0; k < sparks + metal; k++) {
      const plate = k >= sparks;
      const i = this.next;
      this.next = (i + 1) % MOST;
      const a = Math.random() * Math.PI * 2;
      const out = (plate ? 0.03 : 0.07) * (0.35 + Math.random()) * strong;
      const along = (plate ? 0.02 : 0.05) * strong * Math.random();
      this.born[i] = now;
      this.life[i] = plate
        ? 1300 + Math.random() * 700
        : 220 + Math.random() * 260;
      this.from[i * 3] = x;
      this.from[i * 3 + 1] = y;
      this.from[i * 3 + 2] = floor + 3 + Math.random() * 2;
      this.speed[i * 3] = Math.cos(a) * out + ux * along;
      this.speed[i * 3 + 1] = Math.sin(a) * out + uy * along;
      this.speed[i * 3 + 2] =
        (plate ? 0.035 : 0.02) + Math.random() * 0.04 * strong;
      this.floor[i] = floor + 0.4;
      this.size[i] = plate ? 0.7 + Math.random() * 0.8 : 0.28;
      this.spin[i] = plate ? 0.006 + Math.random() * 0.014 : 0;
      const colors = plate ? METAL : SPARK;
      this.mesh.setColorAt(i, colors[k % colors.length]);
      this.until = Math.max(this.until, now + this.life[i]);
    }
    this.mesh.instanceColor!.needsUpdate = true;
  }

  /** Une pause de tant (ms) : ils ont l'âge d'avant */
  shift(waited: number) {
    for (let i = 0; i < MOST; i++) {
      this.born[i] += waited;
    }
    this.until += waited;
  }

  render(now: number) {
    const { mesh, matrix, at, way, turn, scale } = this;
    mesh.visible = now < this.until;
    if (!mesh.visible) {
      return;
    }
    mesh.layers.mask = this.scene.layers.mask;
    for (let i = 0; i < MOST; i++) {
      const age = now - this.born[i];
      if (!(age >= 0 && age < this.life[i])) {
        mesh.setMatrixAt(i, matrix.makeScale(0, 0, 0));
        continue;
      }
      const v = this.speed;
      // (tombé, un bout de tôle reste posé ; une étincelle s'y éteint)
      const rise = v[i * 3 + 2];
      const gap = this.from[i * 3 + 2] - this.floor[i];
      const lands = (rise + Math.sqrt(rise * rise + 4 * FALL * gap)) / 2 / FALL;
      const t = Math.min(age, lands);
      at.set(
        this.from[i * 3] + v[i * 3] * t,
        this.from[i * 3 + 1] + v[i * 3 + 1] * t,
        Math.max(this.floor[i], this.from[i * 3 + 2] + rise * t - FALL * t * t)
      );
      const left = 1 - age / this.life[i];
      const size = this.size[i] * Math.min(1, left * 3);
      if (this.spin[i] > 0) {
        way.set(0.4 + (i % 3), 1, (i % 5) - 2).normalize();
        turn.setFromAxisAngle(way, t * this.spin[i] + i);
        scale.set(size * 1.7, size, size * 0.25);
      } else {
        // (un trait, dans le sens où elle file)
        way.set(v[i * 3], v[i * 3 + 1], rise - 2 * FALL * t);
        const long = Math.min(4.5, way.length() * 45);
        turn.setFromUnitVectors(X, way.normalize());
        scale.set(long * Math.min(1, left * 2), size, size);
      }
      mesh.setMatrixAt(i, matrix.compose(at, turn, scale));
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
