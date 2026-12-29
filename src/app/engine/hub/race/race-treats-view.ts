import {
  DoubleSide,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Scene,
} from "three";
import { LowPolyBuilder, Vec } from "../../world/lowpoly";
import type { IslandStrip } from "../hub-platforms";

/** Le dessin des mini-tremplins des courses, et leurs pièces (race-treats.ts) */

const DECK = "#2d2358";
const EDGE = "#ff8a2a";
const CHEVRON = "#ffe04a";
/** Jamais plus sombre que ça, la nuit : on doit les voir venir */
const MIN_LIGHT = 0.6;

/** Un tremplin : son plateau, ses deux bords, son dos, trois chevrons */
export function drawTreatHop(
  b: LowPolyBuilder,
  { a, b: end, half }: IslandStrip
) {
  const [dx, dy] = [end[0] - a[0], end[1] - a[1]];
  const long = Math.hypot(dx, dy);
  const [ux, uy] = [dx / long, dy / long];
  // (s : 0 au pied … 1 au bord ; o : en travers ; le monde a -y)
  const at = (s: number, o: number, lift = 0): Vec => [
    a[0] + dx * s - uy * o,
    -(a[1] + dy * s + ux * o),
    a[2] + (end[2] - a[2]) * s + lift,
  ];
  const foot = (s: number, o: number): Vec => {
    const [x, y] = at(s, o);
    return [x, y, a[2] - 3];
  };
  const quad = (
    p: Vec,
    q: Vec,
    r: Vec,
    t: Vec,
    color: string,
    bright = false
  ) => {
    b.tri(p, q, r, color, true, bright);
    b.tri(p, r, t, color, true, bright);
  };
  const rim = half - 1.6;
  quad(
    at(0, -rim, 0.5),
    at(0, rim, 0.5),
    at(1, rim, 0.5),
    at(1, -rim, 0.5),
    DECK
  );
  for (const side of [-1, 1]) {
    const [o0, o1] = [side * half, side * rim];
    quad(at(0, o0, 0.8), at(0, o1, 0.8), at(1, o1, 0.8), at(1, o0, 0.8), EDGE);
    quad(foot(0, o0), foot(1, o0), at(1, o0, 0.8), at(0, o0, 0.8), EDGE);
  }
  quad(
    foot(1, -half),
    foot(1, half),
    at(1, half, 0.8),
    at(1, -half, 0.8),
    EDGE
  );
  for (const s of [0.1, 0.38, 0.66]) {
    for (const side of [-1, 1]) {
      quad(
        at(s + 0.2, 0, 1),
        at(s, side * 7, 1),
        at(s + 0.11, side * 7, 1),
        at(s + 0.31, 0, 1),
        CHEVRON,
        true
      );
    }
  }
}

/** Les tremplins de tous les circuits : un seul maillage */
export class TreatHops {
  private readonly mesh: Mesh | null;

  constructor(
    private readonly scene: Scene,
    hops: readonly IslandStrip[]
  ) {
    const b = new LowPolyBuilder(() => 0, 11);
    for (const hop of hops) {
      drawTreatHop(b, hop);
    }
    this.mesh = b.mesh();
    if (this.mesh) {
      scene.add(this.mesh);
    }
  }

  render(light: number) {
    (this.mesh?.material as MeshBasicMaterial | undefined)?.color.setScalar(
      Math.max(MIN_LIGHT, light)
    );
  }

  dispose() {
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
      (this.mesh.material as MeshBasicMaterial).dispose();
    }
  }
}

/** Une pièce se prend à cette distance, et à cette hauteur près (px) */
const REACH = 9;
const REACH_UP = 14;
/** Une pièce prise revient après ce temps (ms) : au tour d'après */
const BACK = 12_000;
/** … en gonflant */
const POP = 240;
const TURN = 1500;
/** Une course n'en rapporte jamais plus : gagner rapporte toujours davantage (80) */
export const COINS_MOST = 60;
/** Le mini boost d'une prise : toujours le même, la suivante le relance sans l'ajouter */
export const COIN_BOOST = { boost: 1.12, time: 350 };
/** Prises de suite dans ce temps (ms), leur son monte */
const STREAK = 900;

/** Une pièce : un disque d'or épais, une étoile sur ses deux faces */
export function coinMesh(): Mesh {
  const b = new LowPolyBuilder(() => 0, 5);
  b.prism([0, -0.5, 0], [0, 0.5, 0], 2.7, 2.7, 12, "#f2b632", "#ffd552", true);
  b.prism([0, 0.5, 0], [0, -0.5, 0], 2.7, 2.7, 12, "#f2b632", "#ffd552", true);
  for (const y of [-0.62, 0.62]) {
    for (let k = 0; k < 8; k++) {
      const point = (n: number): Vec => {
        const angle = (n * Math.PI) / 4;
        const r = n % 2 ? 0.7 : 1.9;
        return [Math.cos(angle) * r, y, Math.sin(angle) * r];
      };
      b.tri([0, y * 1.25, 0], point(k), point(k + 1), "#fff4bd", true, true);
    }
  }
  return b.mesh()!;
}

/**
 * Les pièces d'une course ou d'un défi : pour le joueur de cet appareil seulement.
 * `most` : la place gardée pour en poser d'autres (`lay`) sans rien refaire
 */
export class RaceCoins {
  /** Ramassées dans cette course */
  taken = 0;
  /** Prises à la suite : la hauteur du son */
  streak = 0;
  private takenAt: number[] = [];
  private readonly mesh: InstancedMesh;
  private readonly matrix = new Matrix4();
  private lastAt = -Infinity;

  constructor(
    private readonly scene: Scene,
    private coins: readonly (readonly [number, number, number])[],
    most = coins.length
  ) {
    const { geometry, material } = coinMesh();
    (material as MeshBasicMaterial).side = DoubleSide;
    this.mesh = new InstancedMesh(geometry, material, most);
    // (posées loin les unes des autres : toujours dessinées, elles sont légères)
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.lay(coins);
  }

  /** D'autres pièces, toutes à prendre (aucune : rien n'est dessiné) */
  lay(coins: readonly (readonly [number, number, number])[]) {
    this.coins = coins;
    this.takenAt = coins.map(() => -Infinity);
    this.taken = 0;
    this.streak = 0;
    this.lastAt = -Infinity;
    this.mesh.count = coins.length;
    this.mesh.visible = coins.length > 0;
  }

  /** Un pas : vrai s'il vient d'en prendre une */
  tick(kart: { x: number; y: number; h: number }, now: number): boolean {
    for (let k = 0; k < this.coins.length; k++) {
      const [x, y, h] = this.coins[k];
      if (
        now - this.takenAt[k] >= BACK &&
        Math.abs(kart.x - x) < REACH &&
        Math.abs(kart.y - y) < REACH &&
        Math.abs(kart.h + 3 - h) < REACH_UP
      ) {
        this.takenAt[k] = now;
        this.streak = now - this.lastAt < STREAK ? this.streak + 1 : 0;
        this.lastAt = now;
        this.taken = Math.min(COINS_MOST, this.taken + 1);
        return true;
      }
    }
    return false;
  }

  /** Une pause finie : les pièces prises n'ont pas vieilli */
  shift(waited: number) {
    for (let k = 0; k < this.takenAt.length; k++) {
      this.takenAt[k] += waited;
    }
  }

  render(now: number) {
    const { matrix, mesh } = this;
    if (this.coins.length === 0) {
      return;
    }
    for (let k = 0; k < this.coins.length; k++) {
      const [x, y, h] = this.coins[k];
      const back = now - this.takenAt[k] - BACK;
      const size = back < 0 ? 0 : Math.min(1, back / POP);
      matrix.makeRotationZ(((now % TURN) / TURN) * Math.PI * 2 + k * 0.4);
      matrix.elements[0] *= size;
      matrix.elements[1] *= size;
      matrix.elements[4] *= size;
      matrix.elements[5] *= size;
      matrix.elements[10] = size;
      matrix.setPosition(x, -y, h + Math.sin(now / 380 + k) * 0.4);
      mesh.setMatrixAt(k, matrix);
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
