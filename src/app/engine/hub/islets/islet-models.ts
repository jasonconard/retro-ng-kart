import {
  BufferAttribute,
  BufferGeometry,
  Material,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Vector3,
} from "three";
import { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { type LidPart, lidFaces } from "../chest-lid";
import { MATERIAL } from "../hub-materials";
import { villager } from "../hub-props";
import {
  ATOLL,
  Cap,
  LIGHTHOUSE,
  TURTLE,
  capHeight,
  rampPoint,
  sandHeight,
  shellHeight,
  soft,
} from "./islets";

/**
 * Les modèles des îlots secrets (islets.ts : les mêmes nombres), dans leur repère
 * (`u`, `v`, hauteur), tournés par islets-view.ts. Low-poly, une couleur par facette,
 * éclairés par l'île (litByHub) ; ce qui bouge est à part.
 */

const SAND = ["#f1dfa6", "#ead493", "#e2c983"];
const WOOD = "#7d5532";
const WOOD_DARK = "#573a22";
const WOOD_PALE = "#a07748";
const ROCK = ["#77727b", "#6a6570", "#85808a"];

function build(
  draw: (b: LowPolyBuilder) => void,
  seed = 5,
  materialOf: Record<string, number> | null = null
): BufferGeometry {
  const b = new LowPolyBuilder(() => 0, seed);
  b.albedo = true;
  b.materialOf = materialOf;
  draw(b);
  const mesh = b.mesh()!;
  (mesh.material as MeshBasicMaterial).dispose();
  return mesh.geometry;
}

const pick = (list: readonly string[], k: number) =>
  list[Math.abs(Math.floor(k)) % list.length];

/** Un relief rond : des anneaux de facettes, chacune sa couleur */
function relief(
  b: LowPolyBuilder,
  radii: readonly number[],
  sides: number,
  height: (u: number, v: number) => number,
  color: (u: number, v: number, h: number, k: number) => string,
  stretch = 1
) {
  const at = (ring: number, side: number): Vec => {
    const a = ((side + (ring % 2) * 0.5) / sides) * Math.PI * 2;
    const u = Math.cos(a) * radii[ring];
    const v = Math.sin(a) * radii[ring] * stretch;
    return [u, v, height(u, v)];
  };
  const face = (p: Vec, q: Vec, r: Vec, k: number) => {
    const mid = [0, 1, 2].map((i) => (p[i] + q[i] + r[i]) / 3);
    b.tri(p, q, r, color(mid[0], mid[1], mid[2], k));
  };
  for (let ring = 0; ring + 1 < radii.length; ring++) {
    for (let side = 0; side < sides; side++) {
      const [a, c] = [at(ring, side), at(ring, side + 1)];
      const [d, e] = [at(ring + 1, side), at(ring + 1, side + 1)];
      const k = ring * 7 + side * 3;
      if (ring % 2) {
        face(a, d, c, k);
        face(c, d, e, k + 1);
      } else {
        face(a, d, e, k);
        face(a, e, c, k + 1);
      }
    }
  }
}

const steps = (from: number, to: number, count: number) =>
  Array.from({ length: count + 1 }, (_, k) => from + ((to - from) * k) / count);

/** Un palmier : son tronc penché, ses palmes */
function palm(b: LowPolyBuilder, o: Vec, size: number, lean: number) {
  let foot = o;
  for (let k = 1; k <= 5; k++) {
    const t = k / 5;
    const top: Vec = [
      o[0] + Math.cos(lean) * 9 * t * t * size,
      o[1] + Math.sin(lean) * 9 * t * t * size,
      o[2] + 30 * t * size,
    ];
    b.prism(
      foot,
      top,
      (2.4 - 0.2 * k) * size,
      (2.1 - 0.2 * k) * size,
      6,
      k % 2 ? "#a77f4d" : "#8f6a3c"
    );
    foot = top;
  }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + lean;
    const point = (r: number, z: number, side: number): Vec => [
      foot[0] + Math.cos(a) * r * size - Math.sin(a) * side * size,
      foot[1] + Math.sin(a) * r * size + Math.cos(a) * side * size,
      foot[2] + z * size,
    ];
    const green = k % 2 ? "#3f9d3f" : "#57b548";
    for (const side of [-3.2, 3.2]) {
      b.tri(foot, point(9, 3.5, 0), point(8, 1, side), green, true);
      b.tri(point(9, 3.5, 0), point(19, -5, 0), point(8, 1, side), green, true);
    }
  }
  for (const a of [0.4, 2.5, 4.6]) {
    b.blob(
      [
        foot[0] + Math.cos(a) * 2 * size,
        foot[1] + Math.sin(a) * 2 * size,
        foot[2] - 1.6 * size,
      ],
      1.5 * size,
      1.5 * size,
      "#6b4526"
    );
  }
}

// ---- La tortue ----

const SCUTES = ["#5f8a4c", "#537d45", "#6d9857"];
const SEAM = "#3d5f3a";
const SKIN = "#7fa06a";
const SKIN_DARK = "#64854f";

/** Sa carapace : des écailles, de la mousse, un peu de sable et son palmier */
export function turtleShell(): BufferGeometry {
  return build((b) => {
    const { a, b: wide, palm: tree } = TURTLE;
    relief(
      b,
      steps(0, a * 0.985, 17),
      54,
      (u, v) => {
        const h = shellHeight(u, v);
        return Number.isNaN(h) ? TURTLE.foot : h;
      },
      (u, v, h, k) => {
        if (Math.hypot(u - tree.u, v - tree.v) < 34) {
          return pick(SAND, k);
        }
        if (h < 3) {
          return k % 3 ? "#b9c48a" : "#a7b67b";
        }
        // (des écailles hexagonales : la couture là où deux centres se valent)
        const cell = 46;
        const near: number[] = [];
        for (let i = -4; i <= 4; i++) {
          for (let j = -4; j <= 4; j++) {
            const cu = (i + (j % 2) * 0.5) * cell;
            near.push(Math.hypot(u - cu, v - j * cell * 0.87));
          }
        }
        near.sort((x, y) => x - y);
        if (near[1] - near[0] < 6.5) {
          return SEAM;
        }
        const moss = Math.sin(u * 0.05 + 1) * Math.sin(v * 0.06) > 0.55;
        return moss ? "#7fb04a" : pick(SCUTES, near[0] * 0.05 + u * 0.02);
      },
      wide / a
    );
    palm(b, [tree.u, tree.v, shellHeight(tree.u, tree.v) - 1], 1, 0.8);
    b.blob(
      [tree.u + 15, tree.v - 9, shellHeight(tree.u, tree.v)],
      4,
      3,
      ROCK[0]
    );
    b.blob([60, -50, shellHeight(60, -50) + 0.5], 7, 5, "#4f8f3d");
  });
}

/** Une boule allongée en facettes régulières (rayons rx, ry, rz) */
function ball(
  b: LowPolyBuilder,
  c: Vec,
  [rx, ry, rz]: Vec,
  color: (lat: number, k: number) => string,
  bright = false,
  rows = 6,
  sides = 12
) {
  const at = (row: number, side: number): Vec => {
    const lat = (row / rows - 0.5) * Math.PI;
    const a = ((side + (row % 2) * 0.5) / sides) * Math.PI * 2;
    return [
      c[0] + Math.cos(a) * Math.cos(lat) * rx,
      c[1] + Math.sin(a) * Math.cos(lat) * ry,
      c[2] + Math.sin(lat) * rz,
    ];
  };
  for (let row = 0; row < rows; row++) {
    for (let side = 0; side < sides; side++) {
      const tint = color(row / rows, side + row);
      const near = row % 2;
      b.tri(
        at(row, side),
        at(row, side + 1),
        at(row + 1, side + near),
        tint,
        false,
        bright
      );
      b.tri(
        at(row + 1, side + near),
        at(row, side + (near ? 0 : 1)),
        at(row + 1, side + (near ? -1 : 1) + near),
        tint,
        false,
        bright
      );
    }
  }
}

const BELLY = "#c9cf95";
const skin = (lat: number, k: number) => {
  if (lat < 0.3) {
    return BELLY;
  }
  return k % 5 === 0 ? SKIN_DARK : SKIN;
};

/** Sa tête sans ses yeux (son cou part de sous la carapace) */
export function turtleHead(): BufferGeometry {
  return build((b) => {
    const { head, a } = TURTLE;
    ball(b, [a - 6, 0, 2], [34, 17, 11], skin);
    ball(b, [head.u - 16, 0, 7], [22, 15, 12], skin);
    ball(b, [head.u + 2, 0, 14], [24, 19, 15], skin, false, 8, 16);
    ball(b, [head.u + 20, 0, 10], [13, 13, 9], skin, false, 6, 14);
    // (son bec, sa bouche qui sourit, ses narines)
    ball(b, [head.u + 30, 0, 8], [5, 8, 6], () => "#8a7a4a", false, 4, 8);
    for (const side of [-1, 1]) {
      b.prism(
        [head.u + 32, side * 4, 5],
        [head.u + 10, side * 15.5, 9],
        0.7,
        0.7,
        4,
        "#3c5232"
      );
      ball(
        b,
        [head.u + 30, side * 3, 13.6],
        [1.1, 1, 0.9],
        () => "#2f4228",
        false,
        3,
        6
      );
    }
    // (des taches claires sur le crâne)
    for (const [u, v, r] of [
      [-6, 0, 6],
      [-14, 7, 4],
      [-14, -7, 4],
    ]) {
      ball(
        b,
        [head.u + u, v, 27.4 - r * 0.25],
        [r, r, 1.6],
        () => "#a3bf7c",
        false,
        4,
        8
      );
    }
  }, 9);
}

/** Un œil (sa paupière à part), à l'origine, vers +v */
export function turtleEye(): BufferGeometry {
  return build((b) => {
    ball(b, [0, 0, 0], [6.4, 5, 6.4], () => "#ffd45a", true, 6, 12);
    ball(b, [0.6, 3.1, 0], [2.4, 2.6, 4.2], () => "#1c140c", false, 6, 10);
    ball(b, [1.7, 5.3, 1.9], [1, 0.7, 1], () => "#ffffff", true, 4, 8);
  });
}
export function turtleLid(): BufferGeometry {
  return build((b) => {
    ball(b, [0, 0, 0], [7.2, 6.4, 7.2], () => SKIN_DARK, false, 6, 12);
    b.box([0, 5.6, -2.6], 9.5, 1.3, 1, 0, "#36492e");
  });
}

/** Une nageoire, de l'épaule (l'origine) vers +v */
export function turtleFlipper(long: number): BufferGeometry {
  return build((b) => {
    const top: Vec[] = [
      [16, 0, 3],
      [12, long * 0.55, 2.4],
      [-8, long, 0.5],
      [-22, long * 0.86, 0],
      [-20, long * 0.4, 2],
      [-16, 0, 3],
    ];
    for (let k = 1; k + 1 < top.length; k++) {
      b.tri(top[0], top[k], top[k + 1], k % 2 ? SKIN : SKIN_DARK, true);
    }
  });
}

// ---- Le galion ----

/** Ses couleurs : les matières `wreck_<rôle>` de son modèle Blender */
const WRECK_COLORS: Record<string, string> = {
  plank0: WOOD,
  plank1: "#6b4729",
  plank2: "#8b6238",
  dark: WOOD_DARK,
  pale: WOOD_PALE,
  red: "#8f2f2a",
  gold: "#d9a53a",
  glass: "#ffd06a",
  sail: "#e9e0c9",
  sail_dark: "#d8ccb0",
  rock0: ROCK[0],
  rock1: ROCK[1],
  rock2: ROCK[2],
  sand: SAND[1],
  weed: "#4f7f4a",
  iron: "#3b3d45",
};
const WRECK_WOODS = ["plank0", "plank1", "plank2", "dark", "pale"];

/** Le modèle de l'épave (design/islets/galleon_kit.py) aux couleurs des îlots */
export function galleonWreck(model: Object3D): BufferGeometry {
  return build(
    (b) => {
      model.updateMatrixWorld(true);
      const spot = new Vector3();
      model.traverse((child) => {
        const mesh = child as Mesh;
        if (!mesh.isMesh) {
          return;
        }
        const { index, attributes } = mesh.geometry;
        const role = (mesh.material as Material).name.replace("wreck_", "");
        const color = WRECK_COLORS[role] ?? WOOD;
        const count = index ? index.count : attributes["position"].count;
        // (glTF, le haut en +Y : retour au repère de l'îlot)
        const at = (k: number): Vec => {
          spot
            .fromBufferAttribute(
              attributes["position"] as BufferAttribute,
              index ? index.getX(k) : k
            )
            .applyMatrix4(mesh.matrixWorld);
          return [spot.x, -spot.z, spot.y];
        };
        for (let k = 0; k + 2 < count; k += 3) {
          b.tri(at(k), at(k + 1), at(k + 2), color);
        }
      });
    },
    11,
    Object.fromEntries(
      WRECK_WOODS.map((role) => [WRECK_COLORS[role], MATERIAL.wood])
    )
  );
}

/** Le bois du couvercle, son creux plus sombre, ses ferrures (chest-lid.ts) */
const LID_TINTS: Record<LidPart, string> = {
  wood: WOOD_PALE,
  pale: "#ad8250",
  inside: "#54381f",
  rim: "#8c6539",
  gold: "#d9a53a",
};
/**
 * Le coffre : son bac, ouvert sur son trésor ; son couvercle à part (chest-lid.ts), sa
 * charnière à l'origine : à poser en (6.5, 0, 8), l'arrière du bac
 */
export function chestBox(): BufferGeometry {
  return build((b) => {
    b.box([0, 0, 0], 13, 18, 1.4, 0, WOOD);
    for (const s of [-1, 1]) {
      b.box([s * 5.9, 0, 0], 1.2, 18, 8, 0, WOOD);
      b.box([0, s * 8.4, 0], 10.6, 1.2, 8, 0, WOOD);
    }
    b.box([0, 0, 1.4], 10.6, 15.6, 4.8, 0, "#c98f2a");
    for (const v of [-6.5, 6.5]) {
      for (const u of [-6.6, 6.6]) {
        b.box([u, v, 0], 0.7, 2, 8.1, 0, "#d9a53a");
      }
    }
    b.box([-6.9, 0, 2.6], 0.9, 3.4, 3.6, 0, "#ffd65c");
    for (let k = 0; k < 11; k++) {
      b.blob(
        [((k * 4) % 9) - 4, k * 1.25 - 6.2, 6.5 + (k % 3) * 0.5],
        1.8,
        1.4,
        "#ffd23f",
        0.1,
        true
      );
    }
  });
}
export function chestLid(): BufferGeometry {
  return build((b) => {
    for (const { part, p } of lidFaces()) {
      b.tri(p[0], p[1], p[2], LID_TINTS[part]);
      b.tri(p[0], p[2], p[3], LID_TINTS[part]);
    }
  });
}

// ---- Le phare ----

export function lighthouseRock(): BufferGeometry {
  return build((b) => {
    const { flat, shore, ground, tower, gallery, deck, ramp } = LIGHTHOUSE;
    relief(
      b,
      [0, 30, 62, flat, 108, 122, 136, 150, 164, shore],
      40,
      (u, v) =>
        ground -
        (ground + 6) * soft((Math.hypot(u, v) - flat) / (shore - flat)),
      (u, v, h, k) => {
        if (h < 3) {
          return pick(SAND, k);
        }
        return h < 11 ? pick(ROCK, k) : k % 4 ? "#7fae58" : "#8dbb62";
      }
    );
    // La tour rayée, évasée sous sa galerie
    const bands = 7;
    for (let k = 0; k < bands; k++) {
      const z0 = ground - 2 + ((gallery - ground - 8) * k) / bands;
      const z1 = ground - 2 + ((gallery - ground - 8) * (k + 1)) / bands;
      const r = (z: number) => tower - 5 * ((z - ground) / gallery);
      b.prism(
        [0, 0, z0],
        [0, 0, z1],
        r(z0),
        r(z1),
        14,
        k % 2 ? "#f3efe6" : "#c8413c"
      );
    }
    b.prism(
      [0, 0, gallery - 10],
      [0, 0, gallery - 1.6],
      21,
      deck - 3,
      18,
      "#d9d3c6"
    );
    b.prism(
      [0, 0, gallery - 1.6],
      [0, 0, gallery],
      deck,
      deck,
      24,
      "#6d6a75",
      "#a9a4ad"
    );
    b.box([tower - 3, 0, ground], 5, 11, 17, 0, "#5b3a28");
    // Sa rampe : ses dalles, ses parapets, ses consoles
    const count = 100;
    const edge = (t: number, off: number, dz: number): Vec => {
      const [u, v, h] = rampPoint(t);
      const [u2, v2] = rampPoint(Math.min(1, t + 0.004));
      const [u1, v1] = rampPoint(Math.max(0, t - 0.004));
      const l = Math.hypot(u2 - u1, v2 - v1) || 1;
      return [u - ((v2 - v1) / l) * off, v + ((u2 - u1) / l) * off, h + dz];
    };
    const reach = ramp.half + ramp.rim;
    for (let k = 0; k < count; k++) {
      const t0 = k / count;
      const t1 = (k + 1) / count;
      const quad = (p: Vec, q: Vec, r: Vec, s: Vec, c: string) => {
        b.tri(p, q, r, c);
        b.tri(p, r, s, c);
      };
      const stone = k % 2 ? "#b7b0a4" : "#a9a296";
      if (t1 <= 0.94) {
        quad(
          edge(t0, -reach, 0.1),
          edge(t1, -reach, 0.1),
          edge(t1, reach, 0.1),
          edge(t0, reach, 0.1),
          stone
        );
        quad(
          edge(t0, -reach, -3),
          edge(t1, -reach, -3),
          edge(t1, reach, -3),
          edge(t0, reach, -3),
          "#77727b"
        );
      }
      for (const side of [-1, 1]) {
        const out = side * reach;
        const inn = side * ramp.half;
        if (t1 <= 0.94) {
          quad(
            edge(t0, out, -3),
            edge(t1, out, -3),
            edge(t1, out, 0),
            edge(t0, out, 0),
            "#8d8780"
          );
        }
        if (k >= 5 && t1 <= 0.86) {
          const c = k % 8 < 4 ? "#f3efe6" : "#c8413c";
          quad(
            edge(t0, out, 0),
            edge(t1, out, 0),
            edge(t1, out, 4),
            edge(t0, out, 4),
            c
          );
          quad(
            edge(t0, inn, 0),
            edge(t1, inn, 0),
            edge(t1, inn, 4),
            edge(t0, inn, 4),
            c
          );
          quad(
            edge(t0, inn, 4),
            edge(t1, inn, 4),
            edge(t1, out, 4),
            edge(t0, out, 4),
            c
          );
        }
      }
      if (k % 8 === 4 && t0 < 0.86) {
        const [u, v, h] = rampPoint(t0);
        const r = Math.hypot(u, v);
        const near: Vec = [(u / r) * 20, (v / r) * 20, h - 16];
        b.prism(near, [u, v, h - 3], 2, 2.6, 5, "#6d6a75");
      }
    }
    // La lanterne : quatre poteaux, un toit rouge, sa girouette
    const top = LIGHTHOUSE.lamp + 14;
    for (let k = 0; k < 4; k++) {
      const a = (k + 0.5) * (Math.PI / 2);
      const foot: Vec = [Math.cos(a) * 34, Math.sin(a) * 34, gallery];
      b.prism(
        foot,
        [Math.cos(a) * 27, Math.sin(a) * 27, top],
        1.7,
        1.5,
        6,
        "#4b4955"
      );
    }
    b.prism([0, 0, top], [0, 0, top + 3], 33, 31, 16, "#4b4955");
    b.prism([0, 0, top + 3], [0, 0, top + 20], 31, 3, 16, "#c8413c");
    b.prism([0, 0, top + 20], [0, 0, top + 34], 1, 0.6, 5, "#4b4955");
    b.prism([0, 0, LIGHTHOUSE.lamp + 6], [0, 0, top], 3, 3, 6, "#4b4955");
    for (const a of [0.7, 2.4, 3.9, 5.6]) {
      b.blob([Math.cos(a) * 146, Math.sin(a) * 146, 0], 13, 11, ROCK[1]);
    }
  }, 13);
}

/** Sa lampe (éteinte, allumée), à l'origine */
export function lighthouseLamp(lit: boolean): BufferGeometry {
  return build((b) => {
    b.blob([0, 0, 0], 8, 10, lit ? "#fff0a8" : "#6f7f8c", 0, lit);
  });
}

// ---- Le pêcheur ----

export function fisherman(): BufferGeometry {
  return build((b) => villager(b, false));
}

// ---- L'atoll ----

const CAPS = ["#e2453f", "#f08a2c", "#b65bd6", "#38a6d8", "#e85b9c"];

export function atollSand(): BufferGeometry {
  return build((b) => {
    relief(
      b,
      steps(ATOLL.ring - ATOLL.half, ATOLL.ring + ATOLL.half, 12),
      96,
      sandHeight,
      (_u, _v, h, k) => (h < 0 ? "#d2bd80" : pick(SAND, k))
    );
    for (const [k, tree] of ATOLL.palms.entries()) {
      palm(
        b,
        [tree.u, tree.v, sandHeight(tree.u, tree.v) - 0.5],
        0.85 + 0.1 * (k % 3),
        k * 1.7
      );
    }
    for (const cap of ATOLL.caps) {
      if (cap.stem > 0) {
        b.prism(
          [cap.u, cap.v, -9],
          [cap.u, cap.v, cap.top - 8],
          cap.stem * 1.15,
          cap.stem * 0.85,
          10,
          "#f3e6cd"
        );
      }
    }
  });
}

/** Le chapeau d'un champignon, son dessus à l'origine (il s'écrase quand on y saute) */
export function mushroomCap(cap: Cap): BufferGeometry {
  return build((b) => {
    const color = CAPS[cap.hue % CAPS.length];
    const spots = [0.2, 1.5, 2.6, 3.8, 5.1];
    relief(
      b,
      steps(0, cap.r, 6),
      26,
      (u, v) => capHeight(cap, Math.hypot(u, v)) - cap.top,
      (u, v) =>
        Math.hypot(u, v) < cap.r * 0.2 ||
        spots.some(
          (a) =>
            Math.hypot(
              u - Math.cos(a) * cap.r * 0.64,
              v - Math.sin(a) * cap.r * 0.64
            ) <
            cap.r * 0.17
        )
          ? "#fff6e4"
          : color
    );
    const rim = capHeight(cap, cap.r) - cap.top;
    b.prism(
      [0, 0, rim - (cap.stem > 0 ? 5 : 3)],
      [0, 0, rim],
      cap.r * 0.72,
      cap.r,
      26,
      "#f0d9b8",
      color
    );
  }, 17);
}
