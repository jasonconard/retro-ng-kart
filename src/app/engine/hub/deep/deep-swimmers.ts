import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from "three";
import { P3, Rgb, blend, rgb, shade } from "./deep-builder";
import {
  DEEP_LIFTS,
  DeepZoneId,
  MARK_TONES,
  PATH_MARKS_ALL,
  deepRandom,
  deepZone,
} from "./deep-layout";
import { CITY_VENTS, VENT_TOP } from "./city/city-course";
import type { DeepDecor } from "./deep-scatter";
import type { DeepGround } from "./deep-ground";

/**
 * Ce qui bouge sans le processeur : les bancs de poissons, les raies, les méduses
 * (matière `swim`), les rayons, les bulles, les halos, le plancton (matière `light`).
 * Chaque point porte sa ronde ; le vertex shader (tsl/hub-deep.tsl.ts) fait le reste.
 */

class Pack {
  private readonly data: Record<string, number[]> = {};
  private readonly sizes: Record<string, number> = {};

  push(name: string, values: readonly number[]) {
    this.sizes[name] = values.length;
    const list = (this.data[name] ??= []);
    for (const value of values) {
      list.push(value);
    }
  }

  take(): BufferGeometry {
    const geometry = new BufferGeometry();
    for (const [name, list] of Object.entries(this.data)) {
      const bytes = name === "deepColor";
      geometry.setAttribute(
        name,
        bytes
          ? new BufferAttribute(
              Uint8Array.from(list, (x) =>
                Math.round(Math.max(0, Math.min(1, x)) * 255)
              ),
              this.sizes[name],
              true
            )
          : new BufferAttribute(Float32Array.from(list), this.sizes[name])
      );
    }
    return geometry;
  }
}

type Tri = readonly [P3, P3, P3, Rgb, number?];

/** Un poisson de `long` px, la tête vers +x */
function fish(long: number, high: number, a: Rgb, b: Rgb): Tri[] {
  const l = long / 2;
  const h = high / 2;
  const w = Math.min(h, long * 0.16) * 0.6;
  const nose: P3 = [l, 0, 0];
  const tail: P3 = [-l * 0.55, 0, 0];
  const top: P3 = [l * 0.15, 0, h];
  const low: P3 = [l * 0.15, 0, -h];
  const out: Tri[] = [];
  for (const side of [-1, 1]) {
    const cheek: P3 = [l * 0.2, side * w, 0];
    out.push(
      [nose, top, cheek, a],
      [top, tail, cheek, b],
      [nose, cheek, low, shade(a, 1.2)],
      [low, cheek, tail, shade(b, 1.15)]
    );
  }
  out.push([tail, [-l, 0, h * 0.8], [-l, 0, -h * 0.8], a]);
  return out;
}

/** Un bébé hippocampe, debout : sa queue, son ventre, son museau, sa crête */
function foal(high: number, c: Rgb): Tri[] {
  const h = high;
  return [
    [[0, 0, h], [-h * 0.32, 0, h * 0.35], [h * 0.3, 0, h * 0.3], c],
    [
      [-h * 0.32, 0, h * 0.35],
      [-h * 0.1, 0, -h * 0.7],
      [h * 0.3, 0, h * 0.3],
      shade(c, 1.2),
    ],
    [
      [-h * 0.1, 0, -h * 0.7],
      [h * 0.3, 0, -h * 0.75],
      [0, 0, -h * 0.3],
      shade(c, 0.85),
    ],
    [[0, 0, h], [h * 0.1, 0, h * 0.62], [h * 0.75, 0, h * 0.68], shade(c, 1.1)],
    [
      [-h * 0.1, 0, h * 0.9],
      [-h * 0.5, 0, h * 0.75],
      [-h * 0.24, 0, h * 0.4],
      shade(c, 1.35),
    ],
  ];
}

/** Une raie : une aile large, une longue queue */
function ray(long: number, c: Rgb): Tri[] {
  const l = long / 2;
  const out: Tri[] = [];
  for (const side of [-1, 1]) {
    const tip: P3 = [-l * 0.15, side * l * 1.25, l * 0.22];
    out.push(
      [[l, 0, 0], [0, 0, l * 0.2], tip, c],
      [[0, 0, l * 0.2], [-l * 0.7, 0, 0], tip, shade(c, 0.85)],
      [[l, 0, 0], tip, [-l * 0.7, 0, 0], shade(blend(c, [1, 1, 1], 0.6), 1)]
    );
  }
  out.push([[-l * 0.7, 0.6, 0], [-l * 0.7, -0.6, 0], [-l * 2, 0, 0], c]);
  return out;
}

/** Une méduse : sa cloche, ses bras (en bas) */
function medusa(r: number, c: Rgb): Tri[] {
  const out: Tri[] = [];
  const n = 9;
  const rows: [number, number][] = [
    [r, 0],
    [r * 0.92, r * 0.45],
    [r * 0.55, r * 0.8],
    [0, r * 0.95],
  ];
  const p = (row: number, k: number): P3 => {
    const a = (k / n) * 6.2832;
    return [
      Math.cos(a) * rows[row][0],
      Math.sin(a) * rows[row][0],
      rows[row][1] + 0.1,
    ];
  };
  for (let k = 0; k < n; k++) {
    for (let row = 0; row < 3; row++) {
      const tone = shade(c, (k % 2 ? 0.75 : 0.95) + row * 0.08);
      out.push([p(row, k), p(row, k + 1), p(row + 1, k), tone, 0.8]);
      if (row < 2) {
        out.push([p(row, k + 1), p(row + 1, k + 1), p(row + 1, k), tone, 0.8]);
      }
    }
    const a = ((k + 0.5) / n) * 6.2832;
    const x = Math.cos(a) * r * 0.75;
    const y = Math.sin(a) * r * 0.75;
    const s = r * 0.09;
    const long = -r * (1.8 + (k % 3) * 0.6);
    out.push(
      [
        [x - y * 0.1, y + x * 0.1, 0],
        [x + y * 0.1, y - x * 0.1, 0],
        [x * 0.8 + s, y * 0.8, long * 0.5],
        shade(c, 1.1),
        0.9,
      ],
      [
        [x * 0.8 - s, y * 0.8, long * 0.5],
        [x * 0.8 + s, y * 0.8, long * 0.5],
        [x * 0.6, y * 0.6, long],
        shade(c, 0.8),
        0.9,
      ]
    );
  }
  return out;
}

const REEF = [
  [rgb("#ffb02e"), rgb("#ff7a2e")],
  [rgb("#3aa8ff"), rgb("#ffe14d")],
  [rgb("#ff6fa8"), rgb("#b06bff")],
  [rgb("#fff3d6"), rgb("#2f7fd0")],
  [rgb("#52e0c0"), rgb("#2a9fd6")],
] as const;
const SILVER = [
  [rgb("#cfe0ea"), rgb("#8fb0c4")],
  [rgb("#b8d0c0"), rgb("#6f9f8a")],
] as const;

/** Les bancs d'une zone : combien, combien de poissons, leur longueur, leurs couleurs */
const SCHOOLS: Record<
  DeepZoneId,
  { count: number; of: number; long: number; tones: "reef" | "silver" }
> = {
  coraux: { count: 26, of: 13, long: 6.5, tones: "reef" },
  algues: { count: 14, of: 16, long: 7, tones: "silver" },
  ruines: { count: 14, of: 14, long: 6.5, tones: "reef" },
  epaves: { count: 12, of: 18, long: 7, tones: "silver" },
  fosse: { count: 4, of: 8, long: 6, tones: "silver" },
  village: { count: 6, of: 9, long: 5, tones: "reef" },
  carrefour: { count: 8, of: 14, long: 7, tones: "reef" },
  boyau: { count: 26, of: 8, long: 4.5, tones: "silver" },
};

/** Une géométrie par zone : sculptées l'une après l'autre, cachées de loin */
export const SWIM_PARTS = Object.keys(SCHOOLS) as DeepZoneId[];

export function swimmers(ground: DeepGround, id: DeepZoneId): BufferGeometry {
  const pack = new Pack();
  const dice = deepRandom(400 + SWIM_PARTS.indexOf(id));
  // (la bulle où ils nagent tous : cachés quand elle sort de la vue)
  const low = new Vector3(Infinity, Infinity, Infinity);
  const high = new Vector3(-Infinity, -Infinity, -Infinity);
  const spread = new Vector3();
  const at = new Vector3();
  const add = (
    tris: readonly Tri[],
    home: readonly number[],
    swim: readonly number[],
    shift: P3
  ) => {
    at.set(home[0], home[1], home[2]);
    spread.set(swim[0] + 95, swim[0] + 95, swim[1] + 70);
    high.max(at.clone().add(spread));
    low.min(at.sub(spread));
    for (const [a, b, c, color, glow = 0] of tris) {
      for (const p of [a, b, c]) {
        pack.push("position", p);
        pack.push("deepColor", [...color, glow]);
        pack.push("deepHome", home);
        pack.push("deepSwim", swim);
        pack.push("deepShift", shift);
      }
    }
  };
  {
    const school = SCHOOLS[id];
    const zone = deepZone(id);
    for (let k = 0; k < school.count; k++) {
      const a = dice() * 6.28;
      const d = Math.sqrt(dice()) * zone.r * 0.78;
      const u = zone.u + Math.cos(a) * d;
      const v = zone.v + Math.sin(a) * d;
      // (dans ses salles, pas dans la roche entre elles)
      if (id === "boyau" && ground.floorAt(u, v) > zone.floor + 175) {
        continue;
      }
      const [one, two] = (school.tones === "reef" ? REEF : SILVER)[
        Math.floor(dice() * (school.tones === "reef" ? REEF.length : 2))
      ];
      const long = school.long * (0.8 + dice() * 0.6);
      const shape = fish(long, long * (0.4 + dice() * 0.4), one, two);
      const up = 24 + dice() * Math.min(110, -zone.floor * 0.5);
      const home = [u, -v, ground.floorAt(u, v) + up, dice()];
      const swim = [36 + dice() * 70, 5 + dice() * 9, 15 + dice() * 14, 0];
      for (let n = 0; n < school.of; n++) {
        add(shape, home, swim, [
          (dice() - 0.5) * 34,
          (dice() - 0.5) * 34,
          (dice() - 0.5) * 20,
        ]);
      }
    }
  }
  // Les grands solitaires : des raies, deux requins gris au-dessus des épaves
  for (const [home, kind, u, v, z, around, long] of [
    ["carrefour", "raie", 1760, 1620, -110, 170, 34],
    ["algues", "raie", 980, 1960, -90, 190, 30],
    ["ruines", "raie", 2300, 900, -120, 180, 34],
    ["coraux", "raie", 700, 2600, -75, 210, 28],
    ["epaves", "requin", 2880, 1420, -140, 220, 46],
    ["epaves", "requin", 3000, 1300, -170, 160, 38],
  ] as const) {
    if (home !== id) {
      continue;
    }
    add(
      kind === "raie"
        ? ray(long, rgb("#4f6f9f"))
        : fish(long, long * 0.26, rgb("#7f94a6"), rgb("#65798c")),
      [u, -v, z, dice()],
      [around, 12, 20, 0],
      [0, 0, 0]
    );
  }
  const glows = [
    rgb("#ff8fe0"),
    rgb("#6fe8ff"),
    rgb("#a98bff"),
    rgb("#8fffc0"),
  ];
  const jellies = (count: number, low: number, high: number) => {
    const zone = deepZone(id);
    for (let k = 0; k < count; k++) {
      const a = dice() * 6.28;
      const d = Math.sqrt(dice()) * zone.r * 0.72;
      add(
        medusa(6 + dice() ** 2 * 15, glows[Math.floor(dice() * 4)]),
        [
          zone.u + Math.cos(a) * d,
          -(zone.v + Math.sin(a) * d * 0.75),
          low + dice() * (high - low),
          dice(),
        ],
        [10 + dice() * 26, 10 + dice() * 20, 2 + dice() * 3, 1],
        [0, 0, 0]
      );
    }
  };
  switch (id) {
    case "fosse": {
      jellies(34, -500, -190);

      break;
    }
    case "ruines": {
      jellies(5, -130, -80);

      break;
    }
    case "algues": {
      jellies(3, -120, -70);

      break;
    }
    case "village": {
      // Les deux cents petits du caporal Trot (seize, les autres dorment)
      for (let k = 0; k < 16; k++) {
        add(
          foal(3 + dice() * 1.4, REEF[k % REEF.length][0]),
          [3040, -2890, ground.floorAt(3040, 2890) + 46, 0.3],
          [30, 5, 11, 0],
          [(dice() - 0.5) * 22, (dice() - 0.5) * 22, (dice() - 0.5) * 16]
        );
      }

      break;
    }
    // No default
  }
  const geometry = pack.take();
  geometry.boundingSphere = new Sphere(
    low.clone().add(high).multiplyScalar(0.5),
    low.distanceTo(high) / 2
  );
  return geometry;
}

const CORNERS: readonly (readonly [number, number])[] = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, -1],
  [1, 1],
  [-1, 1],
];

/** Un carré tourné vers l'œil : une bulle (1), un halo (2), un grain de plancton (3) */
function board(
  pack: Pack,
  home: readonly number[],
  swim: readonly number[],
  color: readonly number[]
) {
  for (const [x, y] of CORNERS) {
    pack.push("position", [x, y, 0]);
    pack.push("deepColor", color);
    pack.push("deepHome", home);
    pack.push("deepSwim", swim);
  }
}

/** Les halos d'un décor qui luit : (hauteur, rayon, couleur, force) */
const HALOS: Record<string, readonly [number, number, string, number]> = {
  ...Object.fromEntries(
    PATH_MARKS_ALL.map((mark): [string, [number, number, string, number]] => [
      `balise-${mark}`,
      [6, mark === "bulles" ? 20 : 15, MARK_TONES[mark][1], 0.38],
    ])
  ),
  "lueur-rose": [22, 38, "#ff7de0", 0.4],
  cloche: [16, 46, "#ffcf7a", 0.3],
  poteau: [69, 34, "#ffd98a", 0.4],
  fouille: [9, 24, "#ffd98a", 0.3],
  etal: [14, 34, "#9fe0c0", 0.2],
  cartes: [9, 20, "#ffd98a", 0.4],
  terrasse: [10, 18, "#ffd98a", 0.4],
  main: [18, 24, "#ffe3a8", 0.3],
  lueur: [22, 30, "#6fd8ff", 0.3],
  parasol: [40, 52, "#6f9fff", 0.3],
  cheminee: [40, 26, "#ff8a3d", 0.45],
  perle: [34, 80, "#ffe9c0", 0.55],
  lampion: [17, 24, "#ffd98a", 0.4],
  portail: [44, 46, "#ffd98a", 0.3],
  galion: [40, 60, "#ffc46b", 0.18],
  cuisine: [14, 44, "#ff9a47", 0.3],
  stele: [12, 20, "#6ff5e6", 0.35],
  puits: [6, 34, "#2fb7c9", 0.4],
  "cite-depart": [104, 64, "#ffcf5c", 0.4],
  "cite-horloge": [110, 70, "#ffcf7a", 0.28],
};

/** Ce qui lâche des bulles : combien, d'où (sa hauteur, devant son milieu) */
const BUBBLES: Record<string, readonly [number, number, number]> = {
  cheminee: [16, 20, 0],
  benitier: [4, 20, 0],
  cloche: [9, 54, -33],
  cuisine: [10, 36, -18],
};

export function lights(
  ground: DeepGround,
  decors: readonly DeepDecor[]
): BufferGeometry {
  const pack = new Pack();
  const dice = deepRandom(500);
  // Les rayons du soleil, penchés
  for (const id of [
    "coraux",
    "algues",
    "ruines",
    "epaves",
    "village",
    "carrefour",
  ] as const) {
    const zone = deepZone(id);
    const count = id === "village" || id === "carrefour" ? 5 : 11;
    for (let k = 0; k < count; k++) {
      const a = dice() * 6.28;
      const d = Math.sqrt(dice()) * zone.r * 0.85;
      const x = zone.u + Math.cos(a) * d;
      const y = -zone.v - Math.sin(a) * d;
      const w = 12 + dice() * 26;
      const turn = dice() * 3.14;
      const cx = Math.cos(turn) * w;
      const cy = Math.sin(turn) * w;
      const low = ground.floorAt(x, -y) - 6;
      const slant = 60 + dice() * 50;
      const lean = low * 0.28;
      const force = 0.05 + dice() * 0.05;
      const points: P3[] = [
        [x - cx, y - cy, 0],
        [x + cx, y + cy, 0],
        [x + cx * 1.7 + lean, y + cy * 1.7 + slant, low],
        [x - cx * 1.7 + lean, y - cy * 1.7 + slant, low],
      ];
      const phase = dice();
      for (const j of [0, 1, 2, 0, 2, 3]) {
        pack.push("position", points[j]);
        pack.push("deepColor", [0.75, 0.95, 1, j < 2 ? force : 0]);
        pack.push("deepHome", [x, y, 0, phase]);
        pack.push("deepSwim", [1, 1, 0, 0]);
      }
    }
  }
  // Les colonnes de bulles qui remontent à la mer, et leur lumière
  for (const gate of DEEP_LIFTS) {
    const low = ground.floorAt(gate.u, gate.v);
    for (let k = 0; k < 90; k++) {
      const a = dice() * 6.28;
      const d = Math.sqrt(dice()) * 20;
      board(
        pack,
        [gate.u + Math.cos(a) * d, -gate.v + Math.sin(a) * d, low, dice()],
        [1.2 + dice() * 2.6, -low, 40 + dice() * 34, 1],
        [0.85, 1, 1, 0.75]
      );
    }
    for (const [up, r] of [
      [14, 60],
      [70, 46],
      [130, 40],
    ]) {
      board(
        pack,
        [gate.u, -gate.v, low + up, dice()],
        [r, 1, 0, 2],
        [0.6, 0.95, 1, 0.34]
      );
    }
  }
  // Celles de la Cité engloutie, larges, qui portent le kart (city/city-water.ts)
  for (const vent of CITY_VENTS) {
    const low = ground.floorAt(vent.u, vent.v);
    for (let k = 0; k < 64; k++) {
      const a = dice() * 6.28;
      const d = Math.sqrt(dice()) * vent.r * 0.8;
      board(
        pack,
        [vent.u + Math.cos(a) * d, -vent.v + Math.sin(a) * d, low, dice()],
        [1.4 + dice() * 3, VENT_TOP - low, 52 + dice() * 40, 1],
        [0.8, 1, 1, 0.7]
      );
    }
    board(
      pack,
      [vent.u, -vent.v, low + 16, dice()],
      [vent.r, 1, 0, 2],
      [0.6, 0.95, 1, 0.3]
    );
  }
  for (const decor of decors) {
    const halo = HALOS[decor.kind];
    if (halo) {
      const [up, r, color, force] = halo;
      board(
        pack,
        [decor.u, -decor.v, decor.z + up * decor.scale, dice()],
        [r * decor.scale, 1, 0, 2],
        [...rgb(color), force]
      );
    }
    const [count, up, aside] = BUBBLES[decor.kind] ?? [0, 0, 0];
    if (count > 0) {
      // (`aside` : devant ou derrière lui, d'où elles sortent)
      const u = decor.u + Math.cos(decor.turn) * aside;
      const y = -decor.v + Math.sin(decor.turn) * aside;
      for (let k = 0; k < count; k++) {
        board(
          pack,
          [
            u + (dice() - 0.5) * 8,
            y + (dice() - 0.5) * 8,
            decor.z + up,
            dice(),
          ],
          [1 + dice() * 1.6, 130, 18 + dice() * 14, 1],
          [0.8, 0.95, 1, 0.5]
        );
      }
    }
  }
  for (let k = 0; k < 260; k++) {
    board(
      pack,
      [dice() * 300, dice() * 300, dice() * 300, dice()],
      [0.35 + dice() * 0.45, 1, 0, 3],
      [0.7, 0.95, 1, 0.3 + dice() * 0.3]
    );
  }
  return pack.take();
}
