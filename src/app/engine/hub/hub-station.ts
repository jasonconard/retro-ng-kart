import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Scene,
} from "three";
import {
  glowing,
  rgb,
  Rgb,
  ShipBuilder,
  ShipMesh,
  startLine,
} from "./hub-mothership";
import { IslandStation, NO_BIOME } from "./island";
import type { SkyState } from "./time-of-day";

/**
 * La Station orbitale (tools/hub/orbital_station.py, island.json `station`) : un
 * volume d'espace caché très haut au-dessus de la mer du sud-ouest. Ses sols roulés
 * sont des tabliers `apart` (hub-decks.ts : ses loopings et ses routes tordues, des
 * rubans de world/antigravity.ts) et une plate-forme (hub-platforms.ts) ; son décor
 * est dessiné ici, d'un maillage avec le matériau des tabliers (aucun autre à
 * compiler) : les modules (le tube que la route traverse, la tour de la spirale, le
 * moyeu au nord du looping), la grande roue qui tourne, les panneaux solaires, les
 * navettes, la tribune et les dômes de la plate-forme ; et, dans la passe lointaine,
 * une grande planète. Rien n'est dessiné tant que la caméra n'est pas dans le volume
 * (`inside`) : invisible depuis l'île. Dedans : le ciel noir étoilé (`applySpaceSky`),
 * pas de météo (hub.service.ts).
 */

/** Le ciel de l'espace : son haut, son horizon (presque noirs), sa part (0..1) */
const SPACE_SKY = {
  top: new Color(0.004, 0.006, 0.02),
  horizon: new Color(0.02, 0.03, 0.08),
};

/** Le ciel noir étoilé de la station (en place, après la météo : applyWeather) */
export function applySpaceSky(sky: SkyState, amount: number) {
  if (amount <= 0) {
    return;
  }
  sky.skyTop.lerp(SPACE_SKY.top, amount);
  sky.skyHorizon.lerp(SPACE_SKY.horizon, amount);
  sky.stars += (1 - sky.stars) * amount;
}

const LOOK = {
  hull: [rgb("#d6dae3"), rgb("#c6cbd6")],
  hullDark: rgb("#7d8494"),
  band: rgb("#3a78d8"),
  trim: rgb("#5a6070"),
  window: glowing("#5ad8ff"),
  neon: glowing("#5ad8ff"),
  pink: glowing("#ff5ad8"),
  gold: rgb("#d8a84a"),
  panel: rgb("#1f3a78"),
  panelLine: rgb("#6f8fd8"),
  truss: rgb("#9aa1b0"),
  floor: [rgb("#8d93a3"), rgb("#7f8595")],
  seat: [rgb("#c84a4a"), rgb("#3a78d8"), rgb("#e8ebf2")],
  glass: glowing("#9fe8ff"),
  shuttle: rgb("#eef0f5"),
  wing: rgb("#2c3042"),
  flame: glowing("#ffb25a"),
  ocean: glowing("#2f6fd0"),
  land: glowing("#4fa85a"),
  cloud: glowing("#f2f6ff"),
  desert: glowing("#d8b878"),
} as const;

type Vec3 = readonly [number, number, number];

/** Les sommets : un point de carte (x, y, z) dans le monde */
const at = ShipBuilder.at;

/** Un cylindre d'axe quelconque (px de carte), ouvert ou fermé, ses faces */
function tube(
  b: ShipBuilder,
  a: Vec3,
  c: Vec3,
  radius: number,
  sides: number,
  color: Rgb | ((i: number) => Rgb),
  caps: Rgb | null = null
) {
  const d = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const len = Math.hypot(d[0], d[1], d[2]) || 1;
  const w = [d[0] / len, d[1] / len, d[2] / len];
  // (deux vecteurs en travers de l'axe)
  const ref = Math.abs(w[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const u = [
    w[1] * ref[2] - w[2] * ref[1],
    w[2] * ref[0] - w[0] * ref[2],
    w[0] * ref[1] - w[1] * ref[0],
  ];
  const ul = Math.hypot(u[0], u[1], u[2]);
  u[0] /= ul;
  u[1] /= ul;
  u[2] /= ul;
  const v = [
    w[1] * u[2] - w[2] * u[1],
    w[2] * u[0] - w[0] * u[2],
    w[0] * u[1] - w[1] * u[0],
  ];
  const ring = (p: Vec3, k: number): Vec3 => {
    const t = (k / sides) * Math.PI * 2;
    const cx = Math.cos(t) * radius;
    const cy = Math.sin(t) * radius;
    return at(
      p[0] + u[0] * cx + v[0] * cy,
      p[1] + u[1] * cx + v[1] * cy,
      p[2] + u[2] * cx + v[2] * cy
    );
  };
  for (let k = 0; k < sides; k++) {
    const col = typeof color === "function" ? color(k) : color;
    b.quad(ring(a, k), ring(a, k + 1), ring(c, k + 1), ring(c, k), col);
    if (caps) {
      b.tri(at(a[0], a[1], a[2]), ring(a, k + 1), ring(a, k), caps);
      b.tri(at(c[0], c[1], c[2]), ring(c, k), ring(c, k + 1), caps);
    }
  }
}

/** Une sphère (ou une demi : `upper`) en tranches, sa couleur par point */
function sphere(
  b: ShipBuilder,
  x: number,
  y: number,
  z: number,
  radius: number,
  sides: number,
  rows: number,
  color: (nx: number, ny: number, nz: number) => Rgb,
  upper = false
) {
  const from = upper ? Math.floor(rows / 2) : 0;
  const p = (i: number, j: number): [Vec3, Vec3] => {
    const lat = (j / rows) * Math.PI - Math.PI / 2;
    const lon = (i / sides) * Math.PI * 2;
    const n: Vec3 = [
      Math.cos(lat) * Math.cos(lon),
      Math.cos(lat) * Math.sin(lon),
      Math.sin(lat),
    ];
    return [at(x + n[0] * radius, y + n[1] * radius, z + n[2] * radius), n];
  };
  for (let j = from; j < rows; j++) {
    for (let i = 0; i < sides; i++) {
      const [a, na] = p(i, j);
      const [c] = p(i + 1, j);
      const [d] = p(i + 1, j + 1);
      const [e] = p(i, j + 1);
      b.quad(a, c, d, e, color(na[0], na[1], na[2]));
    }
  }
}

/** Un anneau (tore à section carrée) : son milieu, son axe (unitaire), ses rayons */
function torus(
  b: ShipBuilder,
  centre: Vec3,
  axis: Vec3,
  radius: number,
  thick: number,
  sides: number,
  color: (k: number) => Rgb,
  turn = 0
) {
  const ref = Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const u = unit([
    axis[1] * ref[2] - axis[2] * ref[1],
    axis[2] * ref[0] - axis[0] * ref[2],
    axis[0] * ref[1] - axis[1] * ref[0],
  ]);
  const v = unit([
    axis[1] * u[2] - axis[2] * u[1],
    axis[2] * u[0] - axis[0] * u[2],
    axis[0] * u[1] - axis[1] * u[0],
  ]);
  const point = (k: number, r: number, h: number): Vec3 => {
    const t = (k / sides) * Math.PI * 2 + turn;
    const c = Math.cos(t);
    const s = Math.sin(t);
    return at(
      centre[0] + (u[0] * c + v[0] * s) * r + axis[0] * h,
      centre[1] + (u[1] * c + v[1] * s) * r + axis[1] * h,
      centre[2] + (u[2] * c + v[2] * s) * r + axis[2] * h
    );
  };
  const r0 = radius - thick;
  const r1 = radius + thick;
  for (let k = 0; k < sides; k++) {
    const col = color(k);
    for (const [ra, ha, rb, hb] of [
      [r1, -thick, r1, thick],
      [r0, thick, r0, -thick],
      [r0, -thick, r1, -thick],
      [r1, thick, r0, thick],
    ]) {
      b.quad(
        point(k, ra, ha),
        point(k + 1, ra, ha),
        point(k + 1, rb, hb),
        point(k, rb, hb),
        col
      );
    }
  }
}

function unit(v: number[]): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/** Un pavé droit aligné (px de carte : ses coins bas x0, y0, z0 et hauts) */
function slab(
  b: ShipBuilder,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  color: Rgb,
  top: Rgb = color
) {
  b.box(
    (x0 + x1) / 2,
    (y0 + y1) / 2,
    z0,
    (x1 - x0) / 2,
    (y1 - y0) / 2,
    z1 - z0,
    color,
    0,
    top
  );
}

/**
 * Les deux grandes ailes de panneaux solaires, de part et d'autre du circuit : leur
 * poutre (u, de v, à v : px de la station), au large de ses routes (le bord de la
 * ligne droite est : u 1598, celui de la descente ouest : u 22)
 */
const SOLAR_WINGS = [
  [1900, 150, 1350],
  [-300, 150, 1200],
] as const;
/** Un panneau d'aile : ses demi-côtés, son milieu à ça de la poutre (px) */
export const SOLAR_HALF = [115, 55] as const;
const SOLAR_ASIDE = 130;

/** Les panneaux des ailes : leur milieu (u, v : px de la station), leur pente */
export function solarPanels(): [number, number, number][] {
  return SOLAR_WINGS.flatMap(([u, v0, v1]) =>
    [0, 1, 2, 3, 4].flatMap((k): [number, number, number][] => {
      const v = v0 + 120 + k * ((v1 - v0 - 240) / 4);
      return [
        [u - SOLAR_ASIDE, v, 0.25],
        [u + SOLAR_ASIDE, v, -0.25],
      ];
    })
  );
}

/** Un panneau solaire : un cadre, ses cellules bleues, ses lignes (u, v : demi-côtés) */
function solar(
  b: ShipBuilder,
  x: number,
  y: number,
  z: number,
  hu: number,
  hv: number,
  tilt: number
) {
  // (incliné autour de son axe nord-sud)
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  const p = (du: number, dv: number, dz = 0): Vec3 =>
    at(x + du * c, y + dv, z + du * s + dz);
  b.quad(p(-hu, -hv), p(hu, -hv), p(hu, hv), p(-hu, hv), LOOK.panel);
  b.quad(
    p(-hu, hv, -1.5),
    p(hu, hv, -1.5),
    p(hu, -hv, -1.5),
    p(-hu, -hv, -1.5),
    LOOK.trim
  );
  const lines = 6;
  for (let k = 0; k <= lines; k++) {
    const du = -hu + (2 * hu * k) / lines;
    b.quad(
      p(du - 1, -hv, 0.4),
      p(du + 1, -hv, 0.4),
      p(du + 1, hv, 0.4),
      p(du - 1, hv, 0.4),
      LOOK.panelLine
    );
  }
  b.quad(
    p(-hu, -1, 0.5),
    p(hu, -1, 0.5),
    p(hu, 1, 0.5),
    p(-hu, 1, 0.5),
    LOOK.panelLine
  );
}

/** Une navette : un fuselage, son nez, ses ailes en delta, sa dérive, ses réacteurs */
function shuttle(
  b: ShipBuilder,
  x: number,
  y: number,
  z: number,
  heading: number,
  size: number
) {
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  const p = (f: number, r: number, h: number): Vec3 => [
    x + (f * c - r * s) * size,
    y + (f * s + r * c) * size,
    z + h * size,
  ];
  tube(b, p(-3, 0, 0), p(2.4, 0, 0), size * 0.7, 8, LOOK.shuttle, LOOK.trim);
  tube(b, p(2.4, 0, 0), p(3.6, 0, 0), size * 0.35, 8, LOOK.hullDark);
  const wing = (side: number) => {
    b.tri(
      at(...p(1, side * 0.6, -0.2)),
      at(...p(-2.8, side * 3, -0.3)),
      at(...p(-2.8, side * 0.6, -0.2)),
      LOOK.wing
    );
  };
  wing(1);
  wing(-1);
  b.tri(
    at(...p(-1.2, 0, 0.6)),
    at(...p(-3, 0, 2.2)),
    at(...p(-3, 0, 0.6)),
    LOOK.wing
  );
  for (const r of [-0.35, 0.35]) {
    tube(b, p(-3.6, r, 0), p(-3, r, 0), size * 0.25, 6, LOOK.flame);
  }
}

/**
 * Le décor proche de la station (px de carte, hauteurs absolues) : modules, roue
 * (à part : elle tourne), panneaux, navettes, tribune et dômes
 */
export function stationMesh(st: IslandStation): ShipMesh {
  const b = new ShipBuilder();
  const z0 = st.z;
  const [bx0, by0] = st.box;
  const P = (u: number, v: number): [number, number] => [bx0 + u, by0 + v];
  // Le module en tube que la route traverse (son axe au-dessus de la route)
  const [ax, ay, cx, cy] = st.tube;
  const len = Math.hypot(cx - ax, cy - ay) || 1;
  const wx = (cx - ax) / len;
  const wy = (cy - ay) / len;
  const a: Vec3 = [ax + wx * 30, ay + wy * 30, z0 + 26];
  const c: Vec3 = [cx - wx * 20, cy - wy * 20, z0 + 26];
  tube(b, a, c, 70, 16, (k) => (k % 4 === 1 ? LOOK.band : LOOK.hull[k % 2]));
  // (ses anneaux aux deux bouts : leur face intérieure 2 px hors de la paroi — à
  // 70 px, pile sur elle, les deux faces se disputaient la profondeur : la paroi
  // scintillait)
  for (const end of [a, c]) {
    torus(b, end, [wx, wy, 0], 76, 4, 16, (k) =>
      k % 2 ? LOOK.neon : LOOK.trim
    );
  }
  // (une rangée de hublots sur son dos, posés au-dessus de son faîte (z0 + 96) :
  // enfoncés de 2 à 4 px, leur dessous se voyait du dedans, presque dans le plan du
  // plafond, et scintillait)
  for (let k = 1; k < 8; k++) {
    const t = k / 8;
    slab(
      b,
      a[0] + (c[0] - a[0]) * t - 6,
      a[1] - 4,
      z0 + 96.5,
      a[0] + (c[0] - a[0]) * t + 6,
      a[1] + 4,
      z0 + 101,
      LOOK.window
    );
  }
  // La tour de la spirale : un fût, des bandes, un dôme, une antenne
  const [tx, ty, tr] = st.tower;
  b.cylinder(tx, ty, z0 - 320, z0 - 240, tr * 0.5, tr, 16, LOOK.hullDark);
  b.cylinder(tx, ty, z0 - 240, z0 + 240, tr, tr, 16, LOOK.hull[0]);
  for (const h of [-120, 0, 120, 200]) {
    b.cylinder(
      tx,
      ty,
      z0 + h,
      z0 + h + 10,
      tr + 3,
      tr + 3,
      16,
      h === 0 ? LOOK.neon : LOOK.band
    );
  }
  sphere(b, tx, ty, z0 + 240, tr, 16, 8, () => LOOK.hull[1], true);
  b.cylinder(tx, ty, z0 + 320, z0 + 420, 4, 2, 6, LOOK.truss);
  b.cylinder(tx, ty, z0 + 420, z0 + 428, 8, 8, 6, LOOK.pink, {
    top: LOOK.pink,
  });
  // Le moyeu au nord du looping : une sphère, deux bras en tube, des antennes
  const [hx, hy] = P(1000, 230);
  sphere(b, hx, hy, z0 + 60, 90, 16, 10, (_x, _y, nz) =>
    Math.abs(nz) < 0.15 ? LOOK.band : LOOK.hull[0]
  );
  tube(
    b,
    [hx - 380, hy, z0 + 60],
    [hx + 380, hy, z0 + 60],
    40,
    12,
    (k) => (k % 3 === 0 ? LOOK.band : LOOK.hull[1]),
    LOOK.trim
  );
  for (const ex of [hx - 380, hx + 380]) {
    sphere(b, ex, hy, z0 + 60, 55, 12, 8, () => LOOK.hull[0]);
    torus(b, [ex, hy, z0 + 60], [1, 0, 0], 58, 3, 12, () => LOOK.neon);
  }
  b.cylinder(hx, hy, z0 + 150, z0 + 300, 3, 2, 6, LOOK.truss);
  // (une parabole sur le moyeu)
  sphere(b, hx + 60, hy - 40, z0 + 150, 38, 12, 6, () => LOOK.hull[1], true);
  // Les panneaux solaires : deux grandes ailes de part et d'autre, sur leur poutre
  for (const [u, v0, v1] of SOLAR_WINGS) {
    const [px, py0] = P(u, v0);
    const [, py1] = P(u, v1);
    tube(b, [px, py0, z0 + 40], [px, py1, z0 + 40], 8, 6, LOOK.truss);
  }
  for (const [u, v, tilt] of solarPanels()) {
    solar(b, ...P(u, v), z0 + 40, SOLAR_HALF[0], SOLAR_HALF[1], tilt);
  }
  // (une aile au sud-est, sous la plate-forme)
  {
    const [px, py] = P(1450, 1780);
    tube(b, [px - 300, py, z0 - 60], [px + 300, py, z0 - 60], 8, 6, LOOK.truss);
    for (let k = -2; k <= 2; k++) {
      solar(b, px + k * 120, py - 75, z0 - 60, 55, 60, 0.15);
      solar(b, px + k * 120, py + 75, z0 - 60, 55, 60, 0.15);
    }
  }
  // Les navettes, au repos dans le vide autour de la station
  const ships: [number, number, number, number, number][] = [
    [1650, 1650, 90, 2.6, 9],
    [300, 260, 170, -0.6, 8],
    [1050, 760, 200, 0.9, 7],
    [-200, 1650, -40, 0.2, 10],
  ];
  for (const [u, v, h, heading, size] of ships) {
    const [sx, sy] = P(u, v);
    shuttle(b, sx, sy, z0 + h, heading, size);
  }
  // La plate-forme : la tribune au nord (gradins, sièges, auvent), les dômes au sud
  const [px0, py0, px1, py1] = st.plaza;
  startLine(b, st);
  const midX = (px0 + px1) / 2;
  const standX0 = midX - 230;
  const standX1 = midX + 130;
  for (let k = 0; k < 4; k++) {
    const yTop = py0 - 8 - k * 16;
    slab(
      b,
      standX0,
      yTop - 16,
      z0 - 6,
      standX1,
      yTop,
      z0 + 8 + k * 10,
      LOOK.floor[k % 2]
    );
    // (une rangée de spectateurs : des petits pavés de couleur)
    for (let x = standX0 + 8; x < standX1 - 8; x += 10) {
      const col = LOOK.seat[(Math.floor(x / 10) + k) % 3];
      slab(
        b,
        x - 3,
        yTop - 10,
        z0 + 8 + k * 10,
        x + 3,
        yTop - 5,
        z0 + 16 + k * 10,
        col
      );
    }
  }
  slab(
    b,
    standX0 - 6,
    py0 - 84,
    z0 + 70,
    standX1 + 6,
    py0 - 4,
    z0 + 74,
    LOOK.gold,
    LOOK.hull[0]
  );
  for (const x of [standX0, (standX0 + standX1) / 2, standX1]) {
    slab(b, x - 2, py0 - 82, z0, x + 2, py0 - 78, z0 + 70, LOOK.truss);
  }
  // (le dessous de la plate-forme et sa bordure lumineuse)
  slab(b, px0, py0, z0 - 26, px1, py1, z0 - 1, LOOK.hullDark, LOOK.floor[1]);
  slab(
    b,
    px0,
    py1 + 2,
    z0 - 30,
    px1,
    py1 + 190,
    z0 - 2,
    LOOK.hullDark,
    LOOK.floor[0]
  );
  slab(b, px0, py1 + 188, z0 - 2, px1, py1 + 192, z0 + 2, LOOK.neon);
  for (const dx of [-200, 200]) {
    const [dxp, dyp] = [midX + dx, py1 + 95];
    sphere(
      b,
      dxp,
      dyp,
      z0,
      80,
      16,
      8,
      (nx, ny) =>
        Math.abs(nx * 3 - Math.round(nx * 3)) < 0.12 ||
        Math.abs(ny * 3 - Math.round(ny * 3)) < 0.12
          ? LOOK.trim
          : LOOK.glass,
      true
    );
    b.cylinder(dxp, dyp, z0 - 2, z0 + 2, 82, 82, 16, LOOK.neon);
  }
  // (les poutres qui tiennent la plate-forme au tube et à la tour)
  tube(b, [px1, py0 + 20, z0 - 20], [tx, ty, z0 - 200], 10, 6, LOOK.truss);
  tube(
    b,
    [px0, py1, z0 - 20],
    [px0 - 220, py1 + 220, z0 - 120],
    10,
    6,
    LOOK.truss
  );
  return b.mesh;
}

/** La grande roue (l'anneau de la station) : sa jante, ses rayons, son moyeu */
export function wheelMesh(radius: number): ShipMesh {
  const b = new ShipBuilder();
  // (autour de l'origine, son axe est-ouest : elle tourne autour de x)
  const axis: Vec3 = [1, 0, 0];
  torus(b, [0, 0, 0], axis, radius, 16, 32, (k) =>
    k % 4 === 0 ? LOOK.window : LOOK.hull[k % 2]
  );
  torus(b, [0, 0, 0], axis, radius - 30, 4, 32, () => LOOK.neon);
  for (let k = 0; k < 6; k++) {
    const t = (k / 6) * Math.PI * 2;
    tube(
      b,
      [0, 0, 0],
      [0, Math.cos(t) * (radius - 14), Math.sin(t) * (radius - 14)],
      6,
      6,
      LOOK.truss
    );
  }
  tube(b, [-50, 0, 0], [50, 0, 0], 36, 12, LOOK.hull[0], LOOK.band);
  return b.mesh;
}

/** La grande planète de la passe lointaine : océans, terres, nuages (px) */
export function planetMesh(radius: number): ShipMesh {
  const b = new ShipBuilder();
  const n = (a: number, c: number) =>
    Math.sin(a * 3.1 + c * 1.7) + Math.sin(a * 5.3 - c * 2.9) * 0.6;
  sphere(b, 0, 0, 0, radius, 32, 18, (nx, ny, nz) => {
    const lon = Math.atan2(ny, nx);
    const lat = Math.asin(nz);
    const land = n(lon, lat * 2);
    if (Math.abs(Math.sin(lat * 7 + lon * 2)) > 0.93) {
      return LOOK.cloud;
    }
    if (land > 0.9) {
      return Math.abs(lat) < 0.35 ? LOOK.desert : LOOK.land;
    }
    return Math.abs(lat) > 1.25 ? LOOK.cloud : LOOK.ocean;
  });
  return b.mesh;
}

function geometryOf(mesh: ShipMesh): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute(mesh.position, 3)
  );
  geometry.setAttribute("color", new Float32BufferAttribute(mesh.color, 3));
  // (dans le vide : pas de météo dessus)
  geometry.setAttribute(
    "hubBiome",
    new Float32BufferAttribute(
      new Float32Array(mesh.position.length / 3).fill(NO_BIOME),
      1
    )
  );
  geometry.computeBoundingSphere();
  return geometry;
}

/** La planète : loin à l'est de la station, au-dessus de l'horizon (px) */
const PLANET = { radius: 1500, east: 5200, south: 1800, up: 900 };
/** La roue tourne (radians par seconde) */
const WHEEL_SPIN = 0.08;
/** La roue : son milieu au-dessus du niveau 0 (px) */
const WHEEL_UP = 60;

export class HubStation {
  private readonly near: Mesh;
  private readonly wheel: Mesh;
  private readonly wheelPivot = new Object3D();
  private readonly planet: Mesh;
  /** Les triangles (les mesures) */
  readonly triangles: number;
  /** La caméra dans le volume de la station (le dernier `update`) */
  shown = false;

  constructor(
    private readonly scene: Scene,
    private readonly farScene: Scene,
    readonly info: IslandStation,
    material: MeshBasicMaterial
  ) {
    const near = stationMesh(info);
    const wheel = wheelMesh(info.wheel[2]);
    const planet = planetMesh(PLANET.radius);
    this.near = new Mesh(geometryOf(near), material);
    this.wheel = new Mesh(geometryOf(wheel), material);
    this.planet = new Mesh(geometryOf(planet), material);
    const [wx, wy] = info.wheel;
    this.wheelPivot.position.set(wx, -wy, info.z + WHEEL_UP);
    this.wheelPivot.add(this.wheel);
    const [x0, y0, x1, y1] = info.box;
    this.planet.position.set(
      (x0 + x1) / 2 + PLANET.east,
      -((y0 + y1) / 2 + PLANET.south),
      info.z + PLANET.up
    );
    this.planet.rotation.set(0.4, 0.2, 0.8);
    for (const mesh of [this.near, this.wheelPivot, this.planet]) {
      mesh.visible = false;
    }
    scene.add(this.near, this.wheelPivot);
    farScene.add(this.planet);
    this.triangles =
      (near.position.length + wheel.position.length + planet.position.length) /
      9;
  }

  /** Un point (px de carte, hauteur absolue) dans le volume caché de la station */
  inside(x: number, y: number, z: number): boolean {
    const [x0, y0, x1, y1] = this.info.box;
    const [low, high] = this.info.volume;
    return x >= x0 && x <= x1 && y >= y0 && y <= y1 && z >= low && z <= high;
  }

  /** Chaque image : tout dessiné si la caméra est dans le volume, rien sinon */
  update(cameraX: number, cameraY: number, cameraZ: number, time: number) {
    this.shown = this.inside(cameraX, -cameraY, cameraZ);
    this.near.visible = this.shown;
    this.wheelPivot.visible = this.shown;
    this.planet.visible = this.shown;
    if (this.shown) {
      this.wheel.rotation.x = time * WHEEL_SPIN;
    }
  }

  dispose() {
    this.scene.remove(this.near, this.wheelPivot);
    this.farScene.remove(this.planet);
    for (const mesh of [this.near, this.wheel, this.planet]) {
      mesh.geometry.dispose();
    }
  }
}
