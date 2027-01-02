import {
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DataTexture,
  DodecahedronGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { INK } from "./item-art";

/**
 * The thrown items' models (docs/nuit/2027-01-02-objets-lances.html: the player's
 * choices), one geometry each, about 1 in radius: flat toon colours by vertex, and the
 * ink round each piece in the same geometry (the piece swollen, inside out). One draw
 * an item, one material for all. Built facing +z, y up; turned at the end to the
 * world's axes: z up, x ahead, their front to the back (seen by who throws them).
 */
export type ItemModel =
  "star" | "hat" | "shuriken" | "rock" | "potion" | "missile" | "ufo";

/** The ink's width round the pieces (of the model's radius) */
const INK_WIDTH = 0.07;
/** The items' colours lit this much more than a kart's */
const BRIGHT = 1.5;
const TAU = Math.PI * 2;

const COLORS = {
  gold: "#ffc62e",
  amber: "#e88a12",
  plum: "#5a4792",
  violet: "#9a5cf0",
  steel: "#eef2fa",
  slate: "#8790ad",
  red: "#e8413a",
  stone: "#6b6f8c",
  paleStone: "#7d86a3",
  lava: "#ff8a1f",
  glass: "#d9f4f0",
  green: "#6fd63a",
  cork: "#c98a4b",
  white: "#fbf8f0",
  hull: "#e9edf7",
  dome: "#9ff0d8",
  lamp: "#ffd83d",
  iron: "#5a6180",
};

export interface Piece {
  shape: BufferGeometry;
  color: string;
  /** No ink round it (a drawing on another piece) */
  bare?: boolean;
}

const round = (s: number) => Math.sqrt(Math.max(0, 1 - s * s));

/** A solid swollen on an outline (its radius at each angle), twisted to its rim */
function puffed(
  radius: (angle: number) => number,
  height: number,
  sides: number,
  rings: number,
  twist = 0
): BufferGeometry {
  const positions: number[] = [];
  const index: number[] = [];
  for (const side of [1, -1]) {
    const base = positions.length / 3;
    for (let i = 0; i <= rings; i++) {
      const s = Math.sin(((i / rings) * Math.PI) / 2);
      for (let j = 0; j < sides; j++) {
        const angle = (j / sides) * TAU;
        const turned = angle + twist * s * s;
        const r = radius(angle) * s;
        positions.push(
          Math.cos(turned) * r,
          Math.sin(turned) * r,
          side * height * round(s)
        );
      }
    }
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < sides; j++) {
        const a = base + i * sides + j;
        const b = base + i * sides + ((j + 1) % sides);
        const c = a + sides;
        const d = b + sides;
        index.push(...(side > 0 ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
      }
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute("position", new Float32BufferAttribute(positions, 3));
  shape.setIndex(index);
  const merged = mergeVertices(shape, 1e-3);
  merged.computeVertexNormals();
  return merged;
}

const lathe = (points: [number, number][], sides = 20) =>
  new LatheGeometry(
    points.map(([x, y]) => new Vector2(x, y)),
    sides
  );

const ball = (
  r: number,
  [x, y, z]: [number, number, number],
  [sx, sy, sz]: [number, number, number] = [1, 1, 1]
) => new SphereGeometry(r, 12, 8).scale(sx, sy, sz).translate(x, y, z);

const starOutline = (angle: number) =>
  0.72 + 0.3 * ((1 + Math.cos(5 * angle)) / 2) ** 1.25;

function star(): Piece[] {
  const curls = [1, -1].map((side): Piece => {
    const points: Vector3[] = [];
    for (let a = 0; a < 1.35 * TAU; a += 0.55) {
      const r = 0.05 + a * 0.042;
      points.push(
        new Vector3(
          Math.cos(a) * r,
          Math.sin(a) * r,
          side * (0.42 * round(Math.min(1, r / 0.8)) + 0.015)
        )
      );
    }
    return {
      shape: new TubeGeometry(new CatmullRomCurve3(points), 20, 0.05, 5),
      color: COLORS.amber,
      bare: true,
    };
  });
  return [
    { shape: puffed(starOutline, 0.42, 40, 4), color: COLORS.gold },
    ...curls,
  ];
}

function hat(): Piece[] {
  // (its crown leaning, its brim turned up on its sides)
  const lean = (shape: BufferGeometry) => {
    const at = shape.getAttribute("position");
    for (let i = 0; i < at.count; i++) {
      const y = Math.max(0, at.getY(i) + 0.5);
      at.setX(i, at.getX(i) + 0.16 * y * y);
    }
    shape.computeVertexNormals();
    return shape;
  };
  const brim = lathe([
    [0, -0.6],
    [0.9, -0.6],
    [1.06, -0.54],
    [1.1, -0.47],
    [1.03, -0.43],
    [0.6, -0.48],
  ]);
  const at = brim.getAttribute("position");
  for (let i = 0; i < at.count; i++) {
    const bend = 0.26 * at.getX(i) ** 2 - 0.08 * at.getZ(i) ** 2;
    at.setY(i, at.getY(i) + bend);
  }
  brim.computeVertexNormals();
  return [
    { shape: brim, color: COLORS.plum },
    {
      shape: lean(
        lathe([
          [0.57, -0.5],
          [0.55, 0],
          [0.62, 0.45],
          [0.72, 0.8],
          [0.68, 0.88],
          [0, 0.9],
        ])
      ),
      color: COLORS.plum,
    },
    {
      shape: lean(
        lathe([
          [0.6, -0.46],
          [0.63, -0.42],
          [0.61, -0.14],
          [0.58, -0.1],
        ])
      ),
      color: COLORS.violet,
    },
    {
      shape: puffed(starOutline, 0.42, 20, 2)
        .rotateZ(Math.PI / 2)
        .scale(0.34, 0.34, 0.34)
        .translate(0.04, -0.2, 0.62),
      color: COLORS.gold,
    },
  ];
}

function shuriken(): Piece[] {
  const blades = (angle: number) => {
    const t = ((angle / TAU) * 4) % 1;
    return 0.36 + 0.98 * (1 - t) ** 1.7 * Math.min(1, t * 9 + 0.1);
  };
  return [
    { shape: puffed(blades, 0.19, 56, 3, 0.5), color: COLORS.steel },
    { shape: ball(0.27, [0, 0, 0]), color: COLORS.red },
    ...[1, -1].map((side): Piece => ({
      shape: new TorusGeometry(0.3, 0.06, 5, 16).translate(0, 0, side * 0.15),
      color: COLORS.slate,
    })),
  ];
}

/** Slabs of stone on a heart of lava (a dodecahedron's faces, each raised) */
function rock(): Piece[] {
  const faces = new DodecahedronGeometry(1).getAttribute("position");
  const pieces: Piece[] = [
    { shape: new DodecahedronGeometry(0.88), color: COLORS.lava, bare: true },
  ];
  const corner = new Vector3();
  for (let face = 0; face < 12; face++) {
    const corners = new Map<string, Vector3>();
    for (let i = face * 9; i < face * 9 + 9; i++) {
      corner.fromBufferAttribute(faces, i);
      const key = corner
        .toArray()
        .map((v) => v.toFixed(3))
        .join();
      corners.set(key, corner.clone());
    }
    const middle = new Vector3();
    for (const one of corners.values()) {
      middle.addScaledVector(one, 1 / corners.size);
    }
    const out = 0.94 + 0.16 * Math.abs(Math.sin(face * 2.7));
    const points = [middle.clone().multiplyScalar(out * 1.16)];
    for (const one of corners.values()) {
      const edge = middle.clone().lerp(one, 0.84);
      points.push(
        edge.clone().multiplyScalar(0.8),
        edge.clone().multiplyScalar(out)
      );
    }
    pieces.push({
      shape: new ConvexGeometry(points),
      color: face % 3 ? COLORS.stone : COLORS.paleStone,
    });
  }
  return pieces;
}

/** A flask of poison, its skull on its front */
function potion(): Piece[] {
  return [
    {
      shape: lathe([
        [0, -0.9],
        [0.74, -0.9],
        [0.84, -0.8],
        [0.8, -0.66],
        [0.52, -0.06],
      ]),
      color: COLORS.green,
    },
    {
      shape: lathe([
        [0.52, -0.06],
        [0.24, 0.5],
        [0.24, 0.7],
        [0.33, 0.72],
        [0.33, 0.82],
        [0.22, 0.86],
      ]),
      color: COLORS.glass,
    },
    {
      shape: new CylinderGeometry(0.22, 0.18, 0.3, 12).translate(0, 0.96, 0),
      color: COLORS.cork,
    },
    {
      shape: ball(0.27, [0, -0.36, 0.62], [1, 0.92, 0.5]),
      color: COLORS.white,
    },
    {
      shape: ball(0.16, [0, -0.6, 0.72], [1, 0.8, 0.5]),
      color: COLORS.white,
    },
    ...[-0.1, 0.1].map((x): Piece => ({
      shape: ball(0.072, [x, -0.37, 0.745], [1, 1.2, 0.5]),
      color: INK,
      bare: true,
    })),
  ];
}

/** A plump rocket, its nose to -z */
function missile(): Piece[] {
  const along = (points: [number, number][]) =>
    lathe(points, 14).rotateX(-Math.PI / 2);
  return [
    {
      shape: along([
        [0, -1],
        [0.36, -1],
        [0.44, -0.6],
        [0.46, 0],
        [0.4, 0.4],
        [0.28, 0.68],
      ]),
      color: COLORS.red,
    },
    {
      shape: along([
        [0.3, 0.64],
        [0.2, 0.86],
        [0, 1.05],
      ]),
      color: COLORS.white,
    },
    {
      shape: along([
        [0.47, 0.02],
        [0.49, 0.06],
        [0.46, 0.22],
        [0.43, 0.24],
      ]),
      color: COLORS.white,
    },
    ...[0, 1, 2, 3].map((i): Piece => ({
      shape: ball(0.3, [0, 0.48, 0.72], [0.22, 1, 0.95]).rotateZ(
        (i + 0.5) * (Math.PI / 2)
      ),
      color: COLORS.gold,
    })),
    {
      shape: new CylinderGeometry(0.26, 0.34, 0.18, 10)
        .rotateX(Math.PI / 2)
        .translate(0, 0, 1.05),
      color: COLORS.iron,
    },
  ];
}

/** A saucer, its small green pilot under the dome, looking to +z */
function ufo(): Piece[] {
  return [
    {
      shape: lathe([
        [0, -0.28],
        [0.5, -0.26],
        [1, -0.02],
        [1.04, 0.06],
        [0.96, 0.12],
        [0.45, 0.3],
        [0, 0.3],
      ]),
      color: COLORS.hull,
    },
    {
      shape: lathe([
        [0.98, -0.03],
        [1.07, 0.02],
        [1.07, 0.06],
        [0.98, 0.1],
      ]),
      color: COLORS.red,
    },
    { shape: ball(0.44, [0, 0.26, 0]), color: COLORS.dome },
    {
      shape: ball(0.24, [0, 0.36, 0.22], [1, 1.1, 1]),
      color: COLORS.green,
    },
    ...[-0.09, 0.09].map((x): Piece => ({
      shape: ball(0.07, [x, 0.42, 0.43], [1, 1.35, 0.6]),
      color: INK,
      bare: true,
    })),
    ...Array.from({ length: 8 }, (_, i): Piece => {
      const angle = (i / 8) * TAU;
      return {
        shape: new SphereGeometry(0.085, 6, 4).translate(
          Math.cos(angle) * 0.76,
          -0.14,
          Math.sin(angle) * 0.76
        ),
        color: COLORS.lamp,
      };
    }),
  ];
}

/** The snatch's grapple, its jaws (down) open (1) or shut (0): an orange head, a ring */
export function clawGeometry(open: number): BufferGeometry {
  const jaw = new CatmullRomCurve3([
    new Vector3(0.14, 0.1, 0),
    new Vector3(0.42 + 0.3 * open, -0.1, 0),
    new Vector3(0.5 + 0.34 * open, -0.5, 0),
    new Vector3(0.16 + 0.34 * open, -0.92, 0),
  ]);
  return inked([
    {
      shape: lathe([
        [0, 0.02],
        [0.3, 0.04],
        [0.34, 0.18],
        [0.2, 0.38],
        [0, 0.42],
      ]),
      color: COLORS.lava,
    },
    ...[0, 1, 2].map((i) => ({
      shape: new TubeGeometry(jaw, 10, 0.13, 6).rotateY((i / 3) * TAU),
      color: COLORS.steel,
    })),
    { shape: ball(0.15, [0, 0.34, 0]), color: COLORS.red },
  ]);
}

const PIECES: Record<ItemModel, () => Piece[]> = {
  star,
  hat,
  shuriken,
  rock,
  potion,
  missile,
  ufo,
};

/** The pieces and their ink (this wide) in one geometry, their own axes kept */
export function inked(pieces: Piece[], width = INK_WIDTH): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const tint = new Color();
  const add = (shape: BufferGeometry, color: string, swell: number) => {
    const at = shape.getAttribute("position");
    const normal = shape.getAttribute("normal");
    const base = positions.length / 3;
    tint.set(color);
    for (let i = 0; i < at.count; i++) {
      const [nx, ny, nz] = [normal.getX(i), normal.getY(i), normal.getZ(i)];
      positions.push(
        at.getX(i) + nx * swell,
        at.getY(i) + ny * swell,
        at.getZ(i) + nz * swell
      );
      normals.push(nx, ny, nz);
      colors.push(tint.r, tint.g, tint.b);
    }
    const count = shape.index?.count ?? at.count;
    for (let i = 0; i < count; i += 3) {
      const [a, b, c] = [0, 1, 2].map(
        (k) => base + (shape.index?.getX(i + k) ?? i + k)
      );
      // (the ink inside out: only its far side shows, round the piece)
      index.push(...(swell ? [a, c, b] : [a, b, c]));
    }
  };
  for (const { shape, color, bare } of pieces) {
    add(shape, color, 0);
    if (!bare) {
      const skin = new BufferGeometry();
      skin.setAttribute("position", shape.getAttribute("position").clone());
      skin.setIndex(shape.index);
      const ink = mergeVertices(skin, 1e-3);
      ink.computeVertexNormals();
      add(ink, INK, width);
    }
  }
  const whole = new BufferGeometry();
  whole.setAttribute("position", new Float32BufferAttribute(positions, 3));
  whole.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  whole.setAttribute("color", new Float32BufferAttribute(colors, 3));
  whole.setIndex(index);
  return whole;
}

/**
 * An item's model in the world's axes (the star and the shuriken: lying flat; the
 * missile: its nose along y, as Powers.orient turns it; the UFO's pilot looks to -y)
 */
export function itemGeometry(model: ItemModel): BufferGeometry {
  // (the UFO, seen from close: a thinner ink)
  const width = model === "ufo" ? INK_WIDTH / 2 : INK_WIDTH;
  const shape = inked(PIECES[model](), width);
  if (model === "star") {
    starShade(shape);
  }
  if (model === "missile" || model === "ufo") {
    shape.rotateX(Math.PI / 2);
  } else if (model !== "star" && model !== "shuriken") {
    shape.rotateX(Math.PI / 2).rotateZ(-Math.PI / 2);
  }
  return shape;
}

/**
 * The stars' own: they shine by themselves, as bright at night as by day (their sides
 * a little darker, painted in: starShade)
 */
export function starMaterial(): MeshBasicMaterial {
  return new MeshBasicMaterial({ vertexColors: true, transparent: true });
}

/** The star's shade, no light making it: its flat faces full, its edges darker */
function starShade(shape: BufferGeometry) {
  const normal = shape.getAttribute("normal");
  const color = shape.getAttribute("color");
  for (let i = 0; i < color.count; i++) {
    const k = Math.abs(normal.getZ(i)) > 0.45 ? 1 : 0.78;
    color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k);
  }
}

/** Drawn over its own trail (world/item-trails.ts), under the explosions */
export const ITEM_ORDER = 21;

/** The models' one material: the karts' two flat steps of light */
export function itemMaterial(): MeshToonMaterial {
  const steps = new DataTexture(
    new Uint8Array([150, 150, 150, 255, 255, 255, 255, 255]),
    2,
    1
  );
  steps.minFilter = steps.magFilter = NearestFilter;
  steps.needsUpdate = true;
  return new MeshToonMaterial({
    vertexColors: true,
    // (brighter than the karts: seen at once, in the rain and at night too)
    color: new Color().setScalar(BRIGHT),
    gradientMap: steps,
    // (among the see-through things: after its trail, never hidden by it)
    transparent: true,
  });
}
