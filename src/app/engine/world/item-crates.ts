import { BufferGeometry } from "three";
import { LowPolyBuilder, Vec } from "./lowpoly";

/**
 * LES CAISSES À OBJET, une par décor (Powers, `crate`) : même taille, même étoile dorée sur
 * ses quatre côtés et même halo partout, pour la reconnaître de loin ; seul l'habillage
 * change. Des faces à plat, l'ombre dans leurs couleurs : un seul matériau pour toutes.
 *
 * Son repère : centrée sur l'origine, z vers le haut, CRATE px de côté.
 */

/** Son côté (px) : la caisse d'avant faisait 6 */
export const CRATE = 6;
const H = CRATE / 2;
/** Un tour sur elle-même (ms) */
export const CRATE_TURN = 3600;

export type CrateStyle =
  | "colis"
  | "minerai"
  | "lanterne"
  | "cadeau"
  | "cagette"
  | "idole"
  | "glace"
  | "coffre"
  | "neon"
  | "rouages"
  | "usine"
  | "champignon"
  | "bidon"
  | "capsule"
  | "malle"
  | "amphore";

const STYLES: Readonly<Record<string, CrateStyle>> = {
  "volcano-jungle": "idole",
  "soup-forest": "cagette",
  tina: "colis",
  "frost-peak": "glace",
  "ninja-maze": "lanterne",
  valhalla: "coffre",
  harbour: "neon",
  "gear-city": "rouages",
  "lava-works": "minerai",
  "robot-factory": "usine",
  gala: "cadeau",
  "mushroom-forest": "champignon",
  "toxic-lab": "bidon",
  "crystal-mine": "minerai",
  "alien-ship": "capsule",
  "orbital-station": "capsule",
  city: "neon",
  "urban-tour": "neon",
  riviera: "malle",
  "sunken-city": "amphore",
  "tiny-race": "champignon",
  "crater-arena": "colis",
  "ice-arena": "glace",
  "dojo-arena": "lanterne",
  "rooftop-arena": "neon",
  wukong: "lanterne",
  "dragon-azur": "lanterne",
  "carpe-celeste": "lanterne",
  "roi-champignon": "champignon",
  bourbeux: "champignon",
  "titan-lave": "minerai",
  "dj-neon": "neon",
  capitaine: "coffre",
  kraken: "coffre",
  aigle: "glace",
  colosse: "rouages",
};

/** L'habillage d'un circuit, d'une arène, d'un boss (inconnu : le colis) */
export function crateFor(id: string | null | undefined): CrateStyle {
  return STYLES[id ?? ""] ?? "colis";
}

const STAR = "#ffd84a";
const STAR_PALE = "#fff3b0";

/** L'étoile à quatre branches, à `out` du centre, sur les quatre côtés */
function stars(b: LowPolyBuilder, out: number, z = 0, size = 1.7) {
  for (let side = 0; side < 4; side++) {
    const a = (side * Math.PI) / 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const at = (y: number, up: number, x = out): Vec => [
      x * c - y * s,
      x * s + y * c,
      z + up,
    ];
    const middle = at(0, 0, out + 0.28);
    for (let k = 0; k < 8; k++) {
      const point = (n: number): Vec => {
        const angle = (n * Math.PI) / 4;
        const r = n % 2 === 0 ? size : size * 0.36;
        return at(Math.cos(angle) * r, Math.sin(angle) * r);
      };
      b.tri(
        middle,
        point(k),
        point(k + 1),
        k % 2 ? STAR : STAR_PALE,
        false,
        true
      );
    }
  }
}

/** Une boîte centrée en (x, y), posée à `z` */
function slab(
  b: LowPolyBuilder,
  [x, y, z]: Vec,
  [sx, sy, sz]: Vec,
  color: string,
  turn = 0
) {
  b.box([x, y, z], sx, sy, sz, turn, color, true);
}

/** Les quatre montants et les deux ceintures d'une caisse */
function frame(b: LowPolyBuilder, color: string, thick = 0.8, half = H) {
  const p = half - thick / 2;
  for (const [x, y] of [
    [p, p],
    [-p, p],
    [p, -p],
    [-p, -p],
  ]) {
    slab(b, [x, y, -half], [thick, thick, half * 2], color);
  }
  for (const z of [-half, half - thick]) {
    for (const way of [p, -p]) {
      slab(b, [way, 0, z], [thick, half * 2, thick], color);
      slab(b, [0, way, z], [half * 2, thick, thick], color);
    }
  }
}

/** Un cristal pointu */
function shard(b: LowPolyBuilder, foot: Vec, tip: Vec, r: number, hue: string) {
  const mid: Vec = [
    foot[0] + (tip[0] - foot[0]) * 0.6,
    foot[1] + (tip[1] - foot[1]) * 0.6,
    foot[2] + (tip[2] - foot[2]) * 0.6,
  ];
  b.prism(foot, mid, r * 0.8, r, 5, hue);
  b.prism(mid, tip, r, 0.02, 5, hue);
}

const BUILD: Record<CrateStyle, (b: LowPolyBuilder) => void> = {
  // Un colis ficelé
  colis(b) {
    slab(b, [0, 0, -H], [5.4, 5.4, 5.4], "#d9a767");
    slab(b, [0, 0, -H - 0.05], [5.6, 1, 5.6], "#e2503c");
    slab(b, [0, 0, -H - 0.05], [1, 5.6, 5.6], "#e2503c");
    b.blob([0.8, 0, 2.7], 0.8, 0.6, "#f0705a", 0);
    b.blob([-0.8, 0, 2.7], 0.8, 0.6, "#f0705a", 0);
    stars(b, 2.85);
  },
  // Un wagonnet de minerai, ses cristaux qui dépassent
  minerai(b) {
    slab(b, [0, 0, -2.6], [4.8, 4.8, 4.2], "#5b4a46");
    frame(b, "#c98545", 0.7, 2.7);
    shard(b, [0.9, 0.5, 1.2], [1.7, 1, 3.6], 0.9, "#ffa13d");
    shard(b, [-1, -0.6, 1.2], [-1.7, -1, 3.2], 0.85, "#ff6a2e");
    shard(b, [-0.5, 1.2, 1.2], [-0.6, 2, 2.9], 0.7, "#ffc861");
    stars(b, 2.75, -0.4, 1.5);
  },
  // Une lanterne de papier rouge
  lanterne(b) {
    b.prism([0, 0, -2.2], [0, 0, -1], 1.7, 2.7, 8, "#d8372f");
    b.prism([0, 0, -1], [0, 0, 1], 2.7, 2.7, 8, "#ee4a3a");
    b.prism([0, 0, 1], [0, 0, 2.2], 2.7, 1.7, 8, "#d8372f");
    b.prism([0, 0, 2.1], [0, 0, 2.7], 1.9, 1.9, 8, "#2c2430", undefined, true);
    b.prism(
      [0, 0, -2.7],
      [0, 0, -2.1],
      1.9,
      1.9,
      8,
      "#2c2430",
      undefined,
      true
    );
    b.prism([0, 0, 2.7], [0, 0, 3.3], 0.3, 0.3, 4, STAR, undefined, true);
    b.prism([0, 0, -3.5], [0, 0, -2.7], 0.15, 0.4, 5, STAR);
    stars(b, 2.72, 0, 1.4);
  },
  // Une boîte à cadeau, son grand nœud
  cadeau(b) {
    slab(b, [0, 0, -H], [5, 5, 4.2], "#6a3fb5");
    slab(b, [0, 0, 1.2], [5.6, 5.6, 1], "#8355d6");
    slab(b, [0, 0, -H - 0.05], [5.1, 0.9, 4.2], "#f6dd8d");
    slab(b, [0, 0, -H - 0.05], [0.9, 5.1, 4.2], "#f6dd8d");
    slab(b, [0, 0, 1.15], [5.75, 0.95, 1.12], "#f6dd8d");
    slab(b, [0, 0, 1.15], [0.95, 5.75, 1.12], "#f6dd8d");
    b.blob([1.1, 0.3, 2.8], 1.1, 0.7, "#ffe9a8", 0);
    b.blob([-1.1, -0.3, 2.8], 1.1, 0.7, "#ffe9a8", 0);
    stars(b, 2.62, -0.8, 1.5);
  },
  // Une cagette du potager
  cagette(b) {
    slab(b, [0, 0, -2.6], [4.7, 4.7, 3.6], "#7a5230");
    for (const z of [-2.8, -1.3, 0.2]) {
      for (const way of [2.6, -2.6]) {
        slab(b, [way, 0, z], [0.45, 5.5, 1.1], "#d8a45c");
        slab(b, [0, way, z], [5.5, 0.45, 1.1], "#d8a45c");
      }
    }
    for (const [x, y] of [
      [1.2, 0.9],
      [-1.1, 1],
    ]) {
      b.prism([x, y, 0.8], [x * 1.25, y * 1.2, 2.3], 0.7, 0.9, 6, "#f0862b");
      b.blob([x * 1.3, y * 1.25, 2.7], 0.8, 0.7, "#52b84a");
    }
    b.blob([0.2, -1.1, 1.5], 1.35, 1.2, "#e2463c", 0.05);
    stars(b, 2.86, -0.8, 1.5);
  },
  // Un bloc de temple moussu
  idole(b) {
    slab(b, [0, 0, -H], [5.4, 5.4, 5], "#8d8f7a");
    slab(b, [0, 0, -H], [5.8, 5.8, 1], "#6f715f");
    slab(b, [0, 0, 1.6], [5.8, 5.8, 1.1], "#a3a58c");
    b.blob([1.6, 1.3, 2.8], 1.5, 0.5, "#5fae3f");
    b.blob([-1.6, -1.5, 2.7], 1.2, 0.45, "#4a9335");
    slab(b, [2.75, 1.8, -0.6], [0.3, 0.7, 2.6], "#5fae3f");
    slab(b, [-1.7, -2.75, 0], [0.7, 0.3, 2], "#4a9335");
    stars(b, 2.72, -0.6, 1.6);
  },
  // Un glaçon, son givre
  glace(b) {
    slab(b, [0, 0, -2.7], [5.2, 5.2, 5.2], "#8fd6f2");
    frame(b, "#d9f5ff", 0.6, 2.8);
    b.blob([0.9, 0.6, 2.9], 1.8, 0.5, "#ffffff");
    b.blob([-1.2, -1, 2.8], 1.4, 0.45, "#f2fbff");
    for (const [x, y] of [
      [2.6, 1.4],
      [-2.6, -0.8],
      [1.2, -2.6],
    ]) {
      b.prism([x, y, -2.6], [x, y, -3.6], 0.35, 0.02, 4, "#e4f8ff");
    }
    stars(b, 2.85);
  },
  // Un coffre viking, bombé et ferré
  coffre(b) {
    slab(b, [0, 0, -2.8], [5.2, 4.8, 3.4], "#8a5a2b");
    const arc = [0, 1, 2, 3, 4].map((k): [number, number] => {
      const a = Math.PI * (1 - k / 4);
      return [Math.cos(a) * 2.5, 0.6 + Math.sin(a) * 2];
    });
    for (let k = 0; k < 4; k++) {
      const [[y0, z0], [y1, z1]] = [arc[k], arc[k + 1]];
      const hue = k % 2 ? "#9c6a35" : "#8a5a2b";
      b.tri([2.7, y0, z0], [2.7, y1, z1], [-2.7, y1, z1], hue, true);
      b.tri([2.7, y0, z0], [-2.7, y1, z1], [-2.7, y0, z0], hue, true);
      for (const x of [2.7, -2.7]) {
        b.tri([x, 0, 0.6], [x, y0, z0], [x, y1, z1], "#7a4d23", true);
      }
    }
    for (const x of [2.1, -2.1]) {
      slab(b, [x, 0, -2.9], [0.6, 5, 3.6], "#d8b24a");
    }
    slab(b, [0, 0, 0.35], [5.6, 5.1, 0.55], "#d8b24a");
    stars(b, 2.72, -1.3, 1.4);
  },
  // Une caisse sombre aux arêtes de néon
  neon(b) {
    slab(b, [0, 0, -2.6], [5.2, 5.2, 5.2], "#241a3f");
    const p = 2.6;
    for (const [k, [x, y]] of [
      [p, p],
      [-p, p],
      [-p, -p],
      [p, -p],
    ].entries()) {
      tube(b, [x, y, -p], [x, y, p], k % 2 ? "#ff4fc3" : "#35e6ff");
    }
    for (const z of [-p, p]) {
      tube(b, [-p, p, z], [p, p, z], "#35e6ff");
      tube(b, [-p, -p, z], [p, -p, z], "#35e6ff");
      tube(b, [p, -p, z], [p, p, z], "#ff4fc3");
      tube(b, [-p, -p, z], [-p, p, z], "#ff4fc3");
    }
    stars(b, 2.66);
  },
  // Un coffret de laiton, un engrenage dessus et dessous
  rouages(b) {
    slab(b, [0, 0, -2.2], [4.6, 4.6, 4.4], "#7b4a2c");
    frame(b, "#d9a441", 0.65, 2.5);
    for (const z of [2.3, -3]) {
      b.prism(
        [0, 0, z],
        [0, 0, z + 0.7],
        1.8,
        1.8,
        10,
        "#e8bd5c",
        undefined,
        true
      );
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        slab(
          b,
          [Math.cos(a) * 2, Math.sin(a) * 2, z],
          [0.7, 0.6, 0.7],
          "#c98f33",
          a
        );
      }
    }
    stars(b, 2.55, 0, 1.5);
  },
  // Une caisse d'usine à bandes de sécurité
  usine(b) {
    slab(b, [0, 0, -2.4], [5, 5, 4.8], "#5f7384");
    for (const z of [-2.9, 1.8]) {
      for (let k = 0; k < 5; k++) {
        const hue = k % 2 ? "#2b2b30" : "#f7c62f";
        const y = (k - 2) * 1.12;
        for (const way of [2.6, -2.6]) {
          slab(b, [way, y, z], [0.5, 1.12, 1.1], hue);
          slab(b, [y, way, z], [1.12, 0.5, 1.1], hue);
        }
      }
    }
    slab(b, [0, 0, 2.3], [3, 3, 0.6], "#8aa0b2");
    stars(b, 2.56, 0, 1.6);
  },
  // Un gros champignon
  champignon(b) {
    b.prism([0, 0, -H], [0, 0, 0.4], 2.2, 1.9, 8, "#f4e6cb", undefined, true);
    b.prism([0, 0, 0], [0, 0, 1], 3.1, 3, 10, "#d8372f");
    b.prism([0, 0, 1], [0, 0, 2.3], 3, 1.9, 10, "#e8493d");
    b.prism([0, 0, 2.3], [0, 0, 3], 1.9, 0.05, 10, "#f05a4b");
    b.prism([0, 0, -0.1], [0, 0, 0], 1.9, 3.1, 10, "#e9d2ab");
    for (let k = 0; k < 5; k++) {
      const a = (k * Math.PI * 2) / 5;
      b.blob(
        [Math.cos(a) * 2.45, Math.sin(a) * 2.45, 1.65],
        0.6,
        0.5,
        "#ffffff",
        0
      );
    }
    stars(b, 2.2, -1.6, 1.25);
  },
  // Un bidon de laboratoire, son liquide qui luit
  bidon(b) {
    b.prism([0, 0, -H], [0, 0, -1.9], 2.6, 2.6, 10, "#4b5560", undefined, true);
    b.prism(
      [0, 0, -1.9],
      [0, 0, 1.7],
      2.35,
      2.35,
      10,
      "#7be03a",
      undefined,
      true
    );
    b.prism([0, 0, 1.7], [0, 0, 2.6], 2.6, 2.3, 10, "#4b5560", undefined, true);
    b.prism([0, 0, 2.6], [0, 0, 3.1], 0.9, 0.9, 8, "#f7c62f", undefined, true);
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      slab(
        b,
        [Math.cos(a) * 2.4, Math.sin(a) * 2.4, -2],
        [0.5, 0.5, 3.8],
        "#66727f",
        a
      );
    }
    stars(b, 2.5, -0.1, 1.45);
  },
  // Une capsule spatiale
  capsule(b) {
    b.prism([0, 0, -H], [0, 0, -1.7], 1.4, 2.7, 8, "#aebccb", undefined, true);
    b.prism([0, 0, -1.7], [0, 0, 1.7], 2.7, 2.7, 8, "#eef3f8");
    b.prism([0, 0, 1.7], [0, 0, H], 2.7, 1.4, 8, "#aebccb", undefined, true);
    for (const z of [-1.8, 1.5]) {
      b.prism(
        [0, 0, z],
        [0, 0, z + 0.35],
        2.85,
        2.85,
        8,
        "#36d3e8",
        undefined,
        true
      );
    }
    stars(b, 2.76, 0, 1.35);
  },
  // Une malle de voyage
  malle(b) {
    slab(b, [0, 0, -2.7], [5.2, 5, 5], "#2f7f8c");
    for (const y of [1.6, -1.6]) {
      slab(b, [0, y, -2.8], [5.5, 0.6, 5.2], "#e9d3a4");
    }
    slab(b, [0, 0, 0.7], [5.4, 5.2, 0.35], "#f3e6c8");
    for (const x of [2.5, -2.5]) {
      for (const y of [2.4, -2.4]) {
        for (const z of [-2.85, 1.55]) {
          slab(b, [x, y, z], [0.9, 0.9, 0.9], "#e0a83a");
        }
      }
    }
    slab(b, [0, 0, 2.7], [2, 0.5, 0.5], "#8a4f2b");
    stars(b, 2.8, -0.9, 1.35);
  },
  // Une amphore des profondeurs
  amphore(b) {
    b.prism([0, 0, -H], [0, 0, -1.2], 1.1, 2.5, 9, "#c96f43", undefined, true);
    b.prism([0, 0, -1.2], [0, 0, 0.6], 2.5, 2.4, 9, "#dd8452");
    b.prism([0, 0, 0.6], [0, 0, 1.7], 2.4, 1, 9, "#c96f43");
    b.prism([0, 0, 1.7], [0, 0, 2.5], 1, 1.1, 9, "#dd8452");
    b.prism([0, 0, 2.5], [0, 0, H], 1.6, 1.6, 9, "#f0b37e", undefined, true);
    for (const x of [1.9, -1.9]) {
      slab(b, [x, 0, 0.9], [0.45, 0.5, 1.7], "#b85f38");
      slab(b, [x * 0.75, 0, 2.2], [1.2, 0.5, 0.4], "#b85f38");
    }
    stars(b, 2.55, -0.3, 1.3);
  },
};

/** Une arête qui brille (le néon) */
function tube(b: LowPolyBuilder, from: Vec, to: Vec, color: string) {
  const axis = from.findIndex((v, k) => v !== to[k]);
  const [u, w] = [0, 1, 2].filter((k) => k !== axis);
  const corner = (end: Vec, k: number): Vec => {
    const out: Vec = [end[0], end[1], end[2]];
    out[u] += k === 0 ? 0.3 : k === 2 ? -0.3 : 0;
    out[w] += k === 1 ? 0.3 : k === 3 ? -0.3 : 0;
    return out;
  };
  for (let k = 0; k < 4; k++) {
    const n = (k + 1) % 4;
    const [p, q, r, s] = [
      corner(from, k),
      corner(from, n),
      corner(to, n),
      corner(to, k),
    ];
    b.tri(p, q, r, color, false, true);
    b.tri(p, r, s, color, false, true);
  }
}

/** Le modèle d'une caisse (à libérer par qui l'a demandé) */
export function crateGeometry(style: CrateStyle): BufferGeometry {
  const b = new LowPolyBuilder(() => 0, 7);
  BUILD[style](b);
  return b.mesh()!.geometry;
}

export const CRATE_STYLES = Object.keys(BUILD) as CrateStyle[];
