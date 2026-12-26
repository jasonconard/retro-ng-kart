import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Sphere,
  Vector2,
  Vector3,
  Vector4,
} from "three";
import { farColor } from "./hub-far";
import { GLOW, LAMP, LAMP_IDS, litByHub } from "./hub-light";
import { hubNodes } from "./hub-node-materials";
import { HUB_PROP_SCALE } from "./island";

/**
 * L'horizon : les arbres et les maisons de l'île au-delà de la portée des décors, en
 * formes de quelques triangles (horizon.json et horizon.bin, tools/hub/horizon.py :
 * chacun à la place, à la taille et dans la teinte du vrai). Une seule géométrie par
 * secteur de l'île, écrite une fois au départ : rien à replacer ni à renvoyer ensuite.
 * Le shader les fait sortir du sol là où les décors s'arrêtent, et y rentrer tout au
 * loin (hub/tsl : horizon) ; un secteur hors de portée ou hors champ n'est pas dessiné.
 *
 * Deux passes, comme les repères (hub-landmarks.ts) : dans la scène proche sur le sol
 * des morceaux, jusqu'au bord de ceux-ci ; dans la lointaine au-delà, sur le relief
 * grossier (un autre sol : `hubRise`).
 */

/** Une sorte (horizon.json) : sa forme, sa taille (unités de modèle), ses couleurs */
export interface HorizonKind {
  type: string;
  variant: number;
  shape: "cone" | "crown" | "palm" | "cap" | "house" | "tower" | "rock";
  size: [number, number, number];
  low: [number, number, number];
  high: [number, number, number];
}

export interface HorizonData {
  /** Le côté d'un secteur (px) */
  tile: number;
  count: number;
  kinds: HorizonKind[];
  x: Uint16Array;
  y: Uint16Array;
  /** Le sol sous lui, celui du relief lointain (px) */
  ground: Int16Array;
  far: Int16Array;
  kind: Uint8Array;
  biome: Uint8Array;
  /** Un tour : 256 */
  turn: Uint8Array;
  /** L'échelle (% / 2) */
  scale: Uint8Array;
}

/** Ses tableaux dans horizon.bin, dans l'ordre de tools/hub/horizon.py */
export function readHorizon(
  head: Pick<HorizonData, "tile" | "count" | "kinds">,
  data: ArrayBuffer
): HorizonData {
  const n = head.count;
  return {
    ...head,
    x: new Uint16Array(data, 0, n),
    y: new Uint16Array(data, n * 2, n),
    ground: new Int16Array(data, n * 4, n),
    far: new Int16Array(data, n * 6, n),
    kind: new Uint8Array(data, n * 8, n),
    biome: new Uint8Array(data, n * 9, n),
    turn: new Uint8Array(data, n * 10, n),
    scale: new Uint8Array(data, n * 11, n),
  };
}

/** L'horizon de l'île (aucun s'il n'est pas là : rien n'est dessiné) */
export async function loadHorizon(base: string): Promise<HorizonData | null> {
  try {
    const [head, data] = await Promise.all([
      fetch(`${base}horizon.json`),
      fetch(`${base}horizon.bin`),
    ]);
    if (!head.ok || !data.ok) {
      return null;
    }
    return readHorizon(await head.json(), await data.arrayBuffer());
  } catch {
    return null;
  }
}

type Rgb = readonly [number, number, number];

/** Une forme : ses sommets (x, y, z, r, g, b à la suite), ses triangles */
export interface HorizonShape {
  vertices: number[];
  triangles: number[];
}

/** Le tronc d'un feuillu (linéaire) */
const TRUNK: Rgb = [0.33, 0.22, 0.13];
/** Les fenêtres d'une façade au loin : leur couleur le jour (linéaire) */
const WINDOW: Rgb = [0.2, 0.26, 0.34];

class ShapeBuilder implements HorizonShape {
  readonly vertices: number[] = [];
  readonly triangles: number[] = [];

  point(x: number, y: number, z: number, [r, g, b]: Rgb): number {
    this.vertices.push(x, y, z, r, g, b);
    return this.vertices.length / 6 - 1;
  }

  /** Un anneau de `sides` sommets, tourné de `turn` pas */
  ring(
    sides: number,
    [w, d]: readonly [number, number],
    z: number,
    rgb: Rgb,
    turn = 0
  ): number[] {
    return Array.from({ length: sides }, (_, k) => {
      const a = ((k + turn) / sides) * Math.PI * 2;
      return this.point((Math.cos(a) * w) / 2, (Math.sin(a) * d) / 2, z, rgb);
    });
  }

  /** D'un anneau à une pointe */
  fan(ring: readonly number[], tip: number) {
    ring.forEach((p, k) =>
      this.triangles.push(p, ring[(k + 1) % ring.length], tip)
    );
  }

  quad(a: number, b: number, c: number, d: number) {
    this.triangles.push(a, b, c, a, c, d);
  }

  /** D'un anneau à un autre d'autant de sommets */
  band(low: readonly number[], high: readonly number[]) {
    low.forEach((p, k) => {
      const next = (k + 1) % low.length;
      this.quad(p, low[next], high[next], high[k]);
    });
  }

  /** Les quatre coins d'une boîte à cette hauteur */
  corners(w: number, d: number, z: number, rgb: Rgb): number[] {
    return [
      [-w, -d],
      [w, -d],
      [w, d],
      [-w, d],
    ].map(([x, y]) => this.point(x / 2, y / 2, z, rgb));
  }

  /** Une rangée de fenêtres sur les deux longues façades, allumée la nuit */
  windows(w: number, d: number, low: number, high: number, id: number) {
    for (const side of [-1, 1]) {
      const y = (side * (d + 0.8)) / 2;
      const [r, g, b] = WINDOW;
      const rgb: Rgb = [
        LAMP + 2 * ((id + (side > 0 ? 7 : 0)) % LAMP_IDS) + r,
        g,
        b,
      ];
      this.quad(
        this.point(-w * 0.32, y, low, rgb),
        this.point(w * 0.32, y, low, rgb),
        this.point(w * 0.32, y, high, rgb),
        this.point(-w * 0.32, y, high, rgb)
      );
    }
  }
}

const shade = ([r, g, b]: Rgb, by: number): Rgb => [r * by, g * by, b * by];

/** La forme d'une sorte, en unités de modèle, son pied en (0, 0, 0) */
export function horizonShape(kind: HorizonKind, id = 0): HorizonShape {
  const b = new ShapeBuilder();
  const [w, d, h] = kind.size;
  const low = farColor(kind.low);
  const high = farColor(kind.high);
  switch (kind.shape) {
    case "cone": {
      b.fan(b.ring(5, [w, d], h * 0.12, low), b.point(0, 0, h, high));
      break;
    }
    case "crown": {
      // (son tronc, puis le feuillage : large au milieu, une pointe en haut, en bas)
      b.fan(
        b.ring(3, [w * 0.16, w * 0.16], 0, TRUNK),
        b.point(0, 0, h * 0.5, TRUNK)
      );
      const wide = b.ring(5, [w, d], h * 0.58, low);
      b.fan(wide, b.point(0, 0, h, high));
      b.fan(wide, b.point(0, 0, h * 0.26, shade(low, 0.7)));
      break;
    }
    case "palm": {
      const trunk = b.ring(3, [2.4, 2.4], 0, low);
      const heart = b.point(w * 0.1, 0, h, high);
      b.fan(trunk, heart);
      b.fan(b.ring(5, [w, d], h * 0.68, shade(high, 0.85)), heart);
      break;
    }
    case "cap": {
      // (un grand champignon : son chapeau luit, comme de près)
      b.fan(b.ring(3, [w * 0.22, d * 0.22], 0, low), b.point(0, 0, h, low));
      const glow = ([r, g, c]: Rgb): Rgb => [r + GLOW, g, c];
      b.fan(
        b.ring(6, [w, d], h * 0.62, glow(shade(high, 0.7))),
        b.point(0, 0, h, glow(high))
      );
      break;
    }
    case "rock": {
      const top = b.ring(4, [w * 0.55, d * 0.55], h, high, 0.3);
      b.band(b.ring(4, [w, d], 0, low), top);
      b.quad(top[0], top[1], top[2], top[3]);
      break;
    }
    case "house": {
      const eave = h * 0.62;
      b.band(b.corners(w, d, 0, low), b.corners(w, d, eave, low));
      const roof = b.corners(w * 1.08, d * 1.1, eave, high);
      const [left, right] = [-1, 1].map((side) =>
        b.point(side * w * 0.42, 0, h, high)
      );
      b.quad(roof[0], roof[1], right, left);
      b.quad(roof[2], roof[3], left, right);
      b.triangles.push(roof[1], roof[2], right, roof[3], roof[0], left);
      b.windows(w, d, eave * 0.4, eave * 0.75, id);
      break;
    }
    case "tower": {
      const middle = h * 0.55;
      b.band(b.corners(w, d, 0, low), b.corners(w, d, h, low));
      const roof = b.corners(w, d, h, high);
      b.quad(roof[0], roof[1], roof[2], roof[3]);
      b.windows(w, d, h * 0.18, h * 0.3, id);
      b.windows(w, d, middle, middle + h * 0.14, id + 3);
      break;
    }
  }
  return b;
}

/** Les éléments de chaque secteur, dans l'ordre du fichier (au hasard dans un secteur) */
export function horizonTiles(data: HorizonData): number[][] {
  const tiles = new Map<string, number[]>();
  for (let k = 0; k < data.count; k++) {
    const key = `${Math.floor(data.x[k] / data.tile)},${Math.floor(data.y[k] / data.tile)}`;
    const tile = tiles.get(key);
    if (tile) {
      tile.push(k);
    } else {
      tiles.set(key, [k]);
    }
  }
  return [...tiles.values()];
}

/** De quoi reconnaître une sorte dans ses formes toutes faites : ses fenêtres */
const WINDOW_SETS = 4;

/** Un secteur : son milieu (monde), sa portée, sa géométrie */
export function horizonGeometry(
  data: HorizonData,
  chosen: readonly number[],
  shapeOf: (kind: number, set: number) => HorizonShape
): { geometry: BufferGeometry; origin: Vector3 } {
  let vertices = 0;
  let indices = 0;
  for (const k of chosen) {
    const shape = shapeOf(data.kind[k], k % WINDOW_SETS);
    vertices += shape.vertices.length / 6;
    indices += shape.triangles.length;
  }
  const position = new Float32Array(vertices * 3);
  const color = new Float32Array(vertices * 3);
  const rise = new Float32Array(vertices * 2);
  const biome = new Float32Array(vertices);
  const index = new Uint32Array(indices);
  const first = chosen[0];
  // (l'origine du secteur : ses fenêtres s'allument à leur heure, hubWindowColor)
  const origin = new Vector3(
    (Math.floor(data.x[first] / data.tile) + 0.5) * data.tile,
    -(Math.floor(data.y[first] / data.tile) + 0.5) * data.tile,
    0
  );
  let v = 0;
  let t = 0;
  for (const k of chosen) {
    const shape = shapeOf(data.kind[k], k % WINDOW_SETS);
    const scale = (data.scale[k] / 50) * HUB_PROP_SCALE;
    const angle = (data.turn[k] / 128) * Math.PI;
    const [cos, sin] = [Math.cos(angle) * scale, Math.sin(angle) * scale];
    const start = v;
    for (let q = 0; q < shape.vertices.length; q += 6, v++) {
      const [x, y, z, r, g, b] = shape.vertices.slice(q, q + 6);
      position[v * 3] = data.x[k] - origin.x + x * cos - y * sin;
      position[v * 3 + 1] = -data.y[k] - origin.y + x * sin + y * cos;
      position[v * 3 + 2] = data.ground[k] + z * scale;
      color[v * 3] = r;
      color[v * 3 + 1] = g;
      color[v * 3 + 2] = b;
      rise[v * 2] = z * scale;
      rise[v * 2 + 1] = data.far[k] - data.ground[k];
      biome[v] = data.biome[k];
    }
    for (const corner of shape.triangles) {
      index[t++] = start + corner;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("color", new BufferAttribute(color, 3));
  geometry.setAttribute("hubRise", new BufferAttribute(rise, 2));
  geometry.setAttribute("hubBiome", new BufferAttribute(biome, 1));
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.computeBoundingSphere();
  // (posé sur l'un ou l'autre sol)
  (geometry.boundingSphere as Sphere).radius += 120;
  return { geometry, origin };
}

/** Ils sortent du sol sur cette distance avant la portée des décors (px) */
const GROW = 260;
/** ...et y rentrent sur ce dernier quart de la leur */
const SINK = 0.25;

/** Les réglages d'une passe, lus par son shader (hub/tsl : horizon) */
export interface HorizonUniforms {
  /** Le kart (monde) : d'où se compte la portée des décors */
  uHorizonKart: { value: Vector2 };
  /** La caméra (monde) : d'où se compte le bord des morceaux */
  uHorizonEye: { value: Vector2 };
  /** Sortis du sol : de, à ; rentrés : de, à (px du kart) */
  uHorizonReach: { value: Vector4 };
  /** Le bord entre les deux passes (px de la caméra) */
  uHorizonEdge: { value: number };
}

interface Tile {
  origin: Vector3;
  near: Mesh;
  far: Mesh;
}

export class HubHorizon {
  private readonly tiles: Tile[] = [];
  private readonly materials: MeshBasicMaterial[] = [];
  private readonly reach: Vector4;
  private readonly kart = { value: new Vector2() };
  private readonly eye = { value: new Vector2() };
  private readonly edge = { value: 0 };
  private readonly half: number;
  private on = true;

  constructor(
    data: HorizonData,
    /** La scène proche, la lointaine */
    scene: Object3D,
    farScene: Object3D,
    /** La portée des décors, la sienne (px), la part des éléments gardés (0 à 1) */
    private readonly propRange: number,
    private readonly range: number,
    keep: number
  ) {
    this.reach = new Vector4(
      propRange - GROW,
      propRange - 20,
      range * (1 - SINK),
      range
    );
    this.half = (data.tile / 2) * Math.SQRT2;
    const shapes = new Map<number, HorizonShape>();
    const shapeOf = (kind: number, set: number) => {
      const key = kind * WINDOW_SETS + set;
      let shape = shapes.get(key);
      if (!shape) {
        shape = horizonShape(data.kinds[kind], kind * 3 + set * 5);
        shapes.set(key, shape);
      }
      return shape;
    };
    const near = this.material(false);
    const far = this.material(true);
    for (const all of horizonTiles(data)) {
      const { geometry, origin } = horizonGeometry(
        data,
        all.slice(0, Math.max(1, Math.round(all.length * keep))),
        shapeOf
      );
      const mesh = (material: MeshBasicMaterial, parent: Object3D) => {
        const made = new Mesh(geometry, material);
        made.position.copy(origin);
        made.updateMatrix();
        made.matrixAutoUpdate = false;
        parent.add(made);
        return made;
      };
      this.tiles.push({
        origin,
        near: mesh(near, scene),
        far: mesh(far, farScene),
      });
    }
  }

  /** Le matériau d'une passe : la lumière de l'île, sans ombre au sol */
  private material(far: boolean): MeshBasicMaterial {
    const material = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
      hubNodes()?.horizon(
        {
          uHorizonKart: this.kart,
          uHorizonEye: this.eye,
          uHorizonReach: { value: this.reach },
          uHorizonEdge: this.edge,
        },
        far
      )
    );
    this.materials.push(material);
    return material;
  }

  /**
   * Chaque image : le kart (px, carte), la caméra (monde), le bord des morceaux (px) ;
   * les secteurs hors de portée d'une passe n'y sont pas dessinés
   */
  update(x: number, y: number, eyeX: number, eyeY: number, edge: number) {
    this.kart.value.set(x, -y);
    this.eye.value.set(eyeX, eyeY);
    this.edge.value = edge;
    for (const { origin, near, far } of this.tiles) {
      const kart = Math.hypot(origin.x - x, origin.y + y);
      const eye = Math.hypot(origin.x - eyeX, origin.y - eyeY);
      const within =
        this.on &&
        kart - this.half < this.range &&
        kart + this.half > this.propRange - GROW;
      near.visible = within && eye - this.half < edge;
      far.visible = within && eye + this.half > edge;
    }
  }

  /** Coupé ou remis (hubDebug.horizon : comparer) */
  show(on: boolean) {
    this.on = on;
  }

  /** Ses dessins (la mesure : hubDebug.perfSweep) */
  allMeshes(): Mesh[] {
    return this.tiles.flatMap(({ near, far }) => [near, far]);
  }

  dispose() {
    for (const { near, far } of this.tiles) {
      near.geometry.dispose();
      near.removeFromParent();
      far.removeFromParent();
    }
    for (const material of this.materials) {
      material.dispose();
    }
  }
}
