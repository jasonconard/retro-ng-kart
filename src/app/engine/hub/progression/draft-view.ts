import {
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
} from "three";
import { HUB_LIGHT } from "../hub-light";
import { type Updraft, draftTip } from "./glider";

/**
 * Les COURANTS D'AIR, dessinés : pour chacun des plus proches, une colonne douce rayée en
 * vis (on la voit de loin, et tout autour de soi dedans), des rubans blancs et turquoise
 * qui montent en tournant, des feuilles et des pétales emportés, une couronne de chevrons
 * au sol à son pied, un panache au-dessus de là où il porte (Updraft.beacon : plus haut
 * que le relief qui le cacherait).
 *
 * Quatre maillages instanciés, un seul matériau transparent (sa transparence fine est
 * dans la couleur des sommets, rgba) : quatre dessins au plus, tous compilés avec la
 * scène. Une colonne cachée est une instance réduite à un point.
 */

/** Autant de courants dessinés à la fois, vus d'aussi loin (px) */
export const DRAFTS_SHOWN = 3;
export const DRAFT_SEEN = 3400;
const FADE = 500;
/** Par courant : ses rubans, ses feuilles */
const RIBBONS = 22;
const LEAVES = 16;
/** Leur montée (px par s), leur tour (rad par s) ; celui de la colonne */
const CLIMB = 58;
const TURN = 0.9;
const VEIL_TURN = 0.35;
/** Un ruban : sa hauteur (px) ; plus haut de loin, pour rester lisible */
export const RIBBON_TALL = 15;
const LEAF_SIZE = 3.4;
/** Le panache : sa largeur en haut (part du rayon) */
const PLUME_WIDE = 0.34;
/** La nuit : un peu moins blancs (jamais éteints : ils éclairent d'eux-mêmes) */
const NIGHT_LIGHT = 0.72;
/** Tout près (px), les courants s'allègent jusque-là : la vue reste libre ; pleins au loin */
const CLOSE = [110, 520] as const;
const CLOSE_SHARE = 0.42;

const WHITE = "#ffffff";
const SKY = "#2fc4ee";
const DEEP = "#1488c8";
const LEAF_TINTS = ["#7fd14a", "#ffd23f", "#ff8fb8", "#4fbf5a", "#ffffff"];

type Rgba = readonly [Color, number];
type Spot = readonly [number, number, number];

/** Des triangles à la couleur de leurs sommets, transparence comprise */
class AirBuilder {
  private readonly spots: number[] = [];
  private readonly tints: number[] = [];

  tri(...corners: readonly (readonly [Spot, Rgba])[]) {
    for (const [spot, [color, alpha]] of corners) {
      this.spots.push(...spot);
      this.tints.push(color.r, color.g, color.b, alpha);
    }
  }

  quad(
    a: readonly [Spot, Rgba],
    b: readonly [Spot, Rgba],
    c: readonly [Spot, Rgba],
    d: readonly [Spot, Rgba]
  ) {
    this.tri(a, b, c);
    this.tri(b, d, c);
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      "position",
      new Float32BufferAttribute(this.spots, 3)
    );
    geometry.setAttribute("color", new Float32BufferAttribute(this.tints, 4));
    return geometry;
  }
}

/** Un arc de ruban (rayon 1, haut de 1), fin et transparent aux deux bouts */
function ribbon(): BufferGeometry {
  const b = new AirBuilder();
  const parts = 8;
  const white = new Color(WHITE);
  const at = (k: number, side: number): readonly [Spot, Rgba] => {
    const t = k / parts;
    const a = (t - 0.5) * 1.35;
    const body = Math.sin(t * Math.PI);
    return [
      [Math.sin(a), Math.cos(a), side * 0.5 * body + (t - 0.5) * 0.9],
      [white, 0.12 + 0.78 * body],
    ];
  };
  for (let k = 0; k < parts; k++) {
    b.quad(at(k, -1), at(k, 1), at(k + 1, -1), at(k + 1, 1));
  }
  return b.build();
}

/** La colonne (rayon 1, haute de 1), rayée en vis ; elle s'efface vers le haut */
function veil(): BufferGeometry {
  const b = new AirBuilder();
  const sides = 24;
  const rows = 10;
  const [pale, deep] = [new Color("#d9f7ff"), new Color(SKY)];
  const at = (
    side: number,
    row: number,
    band: boolean
  ): readonly [Spot, Rgba] => {
    const a = ((side + row * 0.9) / sides) * Math.PI * 2;
    const z = row / rows;
    const strong = 1 - z * z * 0.85;
    return [
      [Math.cos(a), Math.sin(a), z],
      band ? [pale, 0.34 * strong] : [deep, 0.13 * strong],
    ];
  };
  for (let side = 0; side < sides; side++) {
    const band = side % 4 === 0;
    for (let row = 0; row < rows; row++) {
      b.quad(
        at(side, row, band),
        at(side + 1, row, band),
        at(side, row + 1, band),
        at(side + 1, row + 1, band)
      );
    }
  }
  return b.build();
}

/** Son pied (rayon 1, hauteurs en px) : un cercle, douze chevrons debout qui montrent le haut */
function foot(): BufferGeometry {
  const b = new AirBuilder();
  const [white, sky, deep] = [WHITE, SKY, DEEP].map((one) => new Color(one));
  const sides = 36;
  const ring = (k: number, r: number, z: number): Spot => {
    const a = (k / sides) * Math.PI * 2;
    return [Math.cos(a) * r, Math.sin(a) * r, z];
  };
  for (let k = 0; k < sides; k++) {
    // (un muret de lumière : il se voit même sur un sol en pente)
    b.quad(
      [ring(k, 1, -14), [deep, 0.85]],
      [ring(k + 1, 1, -14), [deep, 0.85]],
      [ring(k, 1, 16), [sky, 0]],
      [ring(k + 1, 1, 16), [sky, 0]]
    );
  }
  const signs = 12;
  for (let k = 0; k < signs; k++) {
    const at = (side: number, z: number): Spot =>
      ring(((k + 0.5) * sides) / signs + side, 0.97, z);
    for (const [z, alpha] of [
      [8, 0.95],
      [19, 0.6],
    ]) {
      for (const side of [-1, 1]) {
        b.quad(
          [at(side, z), [white, alpha]],
          [at(side, z + 7), [white, alpha]],
          [at(0, z + 9), [white, alpha]],
          [at(0, z + 16), [white, alpha]]
        );
      }
    }
  }
  return b.build();
}

/** Une feuille pliée en deux (de 2 de long) */
function leaf(): BufferGeometry {
  const b = new AirBuilder();
  const [light, dark] = [new Color(WHITE), new Color("#c9c9c9")];
  const [head, tail]: Spot[] = [
    [0, 1.2, 0],
    [0, -1.2, 0],
  ];
  b.tri(
    [head, [light, 1]],
    [tail, [light, 1]],
    [
      [0.8, 0, 0.35],
      [light, 1],
    ]
  );
  b.tri(
    [head, [dark, 1]],
    [
      [-0.8, 0, 0.35],
      [dark, 1],
    ],
    [tail, [dark, 1]]
  );
  return b.build();
}

/** Le matériau de l'air : un seul, partagé (les courants, la chute d'eau, les pétales) */
export function airMaterial(): MeshBasicMaterial {
  const air = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
  });
  air.name = "updraft";
  return air;
}

/** Un maillage d'instances de l'air, toutes cachées */
export function airMesh(
  geometry: BufferGeometry,
  air: MeshBasicMaterial,
  count: number,
  name: string
): InstancedMesh {
  const mesh = new InstancedMesh(geometry, air, count);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  const white = new Color(WHITE);
  for (let k = 0; k < count; k++) {
    mesh.setColorAt(k, white);
  }
  (mesh.instanceMatrix.array as Float32Array).fill(0);
  return mesh;
}

export const leafGeometry = leaf;

export class DraftView {
  readonly air = airMaterial();
  readonly meshes: readonly InstancedMesh[];
  private readonly veils: InstancedMesh;
  private readonly feet: InstancedMesh;
  private readonly ribbons: InstancedMesh;
  private readonly leaves: InstancedMesh;
  private readonly spot = new Object3D();
  /** Les plus proches, du plus près au plus loin, et leur distance */
  private readonly nearest: (Updraft | null)[] =
    Array<null>(DRAFTS_SHOWN).fill(null);
  private readonly gaps = Array<number>(DRAFTS_SHOWN).fill(Infinity);
  private time = 0;

  constructor(
    parent: Object3D,
    reach: number,
    private readonly drafts: readonly Updraft[]
  ) {
    this.seen = Math.min(DRAFT_SEEN, reach);
    const { air } = this;
    this.veils = airMesh(veil(), air, DRAFTS_SHOWN * 2, "updraft-veil");
    this.feet = airMesh(foot(), air, DRAFTS_SHOWN, "updraft-foot");
    this.ribbons = airMesh(ribbon(), air, DRAFTS_SHOWN * RIBBONS, "updraft");
    this.leaves = airMesh(leaf(), air, DRAFTS_SHOWN * LEAVES, "updraft-leaf");
    const tint = new Color();
    for (let k = 0; k < this.ribbons.count; k++) {
      // (blanc sur le sombre, turquoise sur le clair : l'un des deux se lit toujours)
      tint.set([WHITE, SKY, WHITE, DEEP][k % 4]);
      this.ribbons.setColorAt(k, tint);
    }
    for (let k = 0; k < this.leaves.count; k++) {
      this.leaves.setColorAt(k, tint.set(LEAF_TINTS[k % LEAF_TINTS.length]));
    }
    this.meshes = [this.veils, this.feet, this.ribbons, this.leaves];
    this.meshes.forEach((mesh, k) => (mesh.renderOrder = k));
    parent.add(...this.meshes);
  }

  private readonly seen: number;

  /** Un courant se voit d'ici */
  get near(): boolean {
    return this.nearest[0] !== null;
  }

  render(dt: number, cameraX: number, cameraY: number) {
    this.time += dt;
    this.pick(cameraX, cameraY);
    for (const mesh of this.meshes) {
      mesh.visible = this.near;
    }
    if (!this.near) {
      return;
    }
    this.air.color.setScalar(1 - (1 - NIGHT_LIGHT) * HUB_LIGHT.uNight.value);
    const away = (this.gaps[0] - CLOSE[0]) / (CLOSE[1] - CLOSE[0]);
    this.air.opacity =
      CLOSE_SHARE + (1 - CLOSE_SHARE) * Math.max(0, Math.min(1, away));
    for (let n = 0; n < DRAFTS_SHOWN; n++) {
      this.lay(n, this.nearest[n], this.gaps[n]);
    }
    for (const mesh of this.meshes) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    for (const mesh of this.meshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.air.dispose();
  }

  private pick(x: number, y: number) {
    const { nearest, gaps } = this;
    nearest.fill(null);
    gaps.fill(Infinity);
    for (const one of this.drafts) {
      const gap = Math.hypot(x - one.x, y - one.y);
      if (gap >= this.seen) {
        continue;
      }
      let n = DRAFTS_SHOWN - 1;
      if (gap >= gaps[n]) {
        continue;
      }
      for (; n > 0 && gap < gaps[n - 1]; n--) {
        gaps[n] = gaps[n - 1];
        nearest[n] = nearest[n - 1];
      }
      gaps[n] = gap;
      nearest[n] = one;
    }
  }

  private lay(n: number, draft: Updraft | null, gap: number) {
    // (il grandit en approchant du bord de sa portée : rien n'apparaît d'un coup)
    const show = draft ? Math.min(1, (this.seen - gap) / FADE) : 0;
    const x = draft?.x ?? 0;
    const y = -(draft?.y ?? 0);
    const wide = (draft?.radius ?? 0) * show;
    const base = draft?.base ?? 0;
    const tall = draft ? draft.top - base : 0;
    const tip = draft ? draftTip(draft) : 0;
    const turn = this.time * VEIL_TURN;
    this.put(this.veils, n * 2, x, y, base - 8, turn, wide, (tall + 8) * show);
    // (le panache : de plus bas que le sommet, plus étroit)
    const from = base + tall * 0.7;
    this.put(
      this.veils,
      n * 2 + 1,
      x,
      y,
      from,
      -turn * 1.6,
      wide * PLUME_WIDE,
      (tip - from) * show
    );
    const beat = 1 + 0.03 * Math.sin(this.time * 3);
    this.put(this.feet, n, x, y, base, turn, wide * beat, show);
    const far = 1 + Math.min(1.6, gap / 700);
    for (let k = 0; k < RIBBONS; k++) {
      const own = (k * 0.618_034 + n * 0.21) % 1;
      const rise =
        (own + (this.time * CLIMB * (0.8 + 0.4 * own)) / (tip - base || 1)) % 1;
      const z = base + rise * (tip - base);
      const thin = Math.sqrt(Math.max(0, Math.sin(rise * Math.PI)));
      this.put(
        this.ribbons,
        n * RIBBONS + k,
        x,
        y,
        z,
        own * 44 + this.time * TURN * (1.4 - own * 0.6),
        this.widthAt(draft, z) * show * (0.4 + 0.6 * ((k * 0.754_878) % 1)),
        RIBBON_TALL * far * thin * show
      );
    }
    for (let k = 0; k < LEAVES; k++) {
      const own = (k * 0.618_034 + n * 0.37) % 1;
      const rise =
        (own + (this.time * CLIMB * (0.6 + own * 0.5)) / (tip - base || 1)) % 1;
      const z = base + rise * (tip - base);
      const a = own * 60 + this.time * 1.3;
      const r = this.widthAt(draft, z) * (0.25 + 0.65 * ((k * 0.569_84) % 1));
      const { spot } = this;
      spot.position.set(x + Math.cos(a) * r, y + Math.sin(a) * r, z);
      spot.rotation.set(this.time * 2 + k, this.time * 1.4 + k * 2, a);
      const size =
        LEAF_SIZE * far * show * Math.min(1, rise * 12, (1 - rise) * 6);
      spot.scale.setScalar(Math.max(1e-4, size));
      spot.updateMatrix();
      this.leaves.setMatrixAt(n * LEAVES + k, spot.matrix);
    }
  }

  /** La largeur à cette hauteur : la colonne, puis le panache qui se resserre */
  private widthAt(draft: Updraft | null, z: number): number {
    if (!draft) {
      return 0;
    }
    const over = Math.min(1, Math.max(0, (z - draft.top + 30) / 60));
    return draft.radius * (1 - (1 - PLUME_WIDE) * over);
  }

  private put(
    mesh: InstancedMesh,
    k: number,
    x: number,
    y: number,
    z: number,
    turn: number,
    wide: number,
    tall: number
  ) {
    const { spot } = this;
    spot.position.set(x, y, z);
    spot.rotation.set(0, 0, turn);
    spot.scale.set(
      Math.max(1e-4, wide),
      Math.max(1e-4, wide),
      Math.max(1e-4, tall)
    );
    spot.updateMatrix();
    mesh.setMatrixAt(k, spot.matrix);
  }
}
