import {
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Scene,
} from "three";
import { GLOW } from "./hub-light";
import { IslandMothership, NO_BIOME } from "./island";

/**
 * Le vaisseau mère du Vaisseau alien (tools/hub/alien_mothership.py, island.json
 * `mothership`) : il plane très haut au-dessus du site du crash du désert. Rien de lui
 * n'est dans la carte de hauteurs ni parmi les décors : il est dessiné ici, d'un seul
 * maillage proche (la coque tournée autour de son axe, ses hublots et la grande baie
 * du cockpit ouverts sur l'île en contrebas, ses feux ; dedans, le sol, le puits et le
 * générateur, le hangar et ses murs, le socle du téléporteur, les nervures du plafond,
 * les cuves, les consoles du cockpit) et d'un modèle de loin (la coque seule, moins
 * fine, ses feux), avec le matériau des tabliers (hub-decks.ts : aucun autre à
 * compiler). Ses sols roulés sont des tabliers et des plates-formes (hub-platforms.ts) ;
 * le rayon tracteur et l'iris sont des plots (hub-markers.ts), leur mécanique celle
 * des rebonds guidés (world/bouncers.ts, `beam`).
 */

/** Les secteurs du modèle de loin */
const FAR_SECTORS = 32;
/** Le dedans : sous le sol de l'intérieur de ça, au-dessus de son sommet de ça (px) */
const INSIDE_LOW = 60;
const INSIDE_HIGH = 320;
/** Le puits du générateur : son fond (px sous z), le générateur (rayon, sommet) */
const WELL_DEPTH = 150;
const CORE = { radius: 38, top: 280, rings: [40, 120, 200] };
/** Le hangar : la hauteur de ses murs, le dessus des portes (px au-dessus de z) */
const HANGAR_WALL = 110;
const DOOR_TOP = 78;
/** Le tube du rayon sous l'iris : son rayon (px) */
const BEAM_TUBE = 46;
/** Les nervures du plafond, les cuves le long du mur, leur taille (px) */
const RIBS = 16;
const PODS = 12;
const POD = { radius: 13, height: 58 };

export type Rgb = readonly [number, number, number];

export function rgb(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return [
    ((value >> 16) & 255) / 255,
    ((value >> 8) & 255) / 255,
    (value & 255) / 255,
  ];
}

/** Une couleur qui luit (jamais assombrie, plus vive la nuit : hub-light.ts GLOW) */
export function glowing(hex: string): Rgb {
  const [r, g, b] = rgb(hex);
  return [r + GLOW, g, b];
}

const LOOK = {
  belly: [rgb("#4a5162"), rgb("#424859")],
  rim: rgb("#8b93a8"),
  dome: [rgb("#a2abbe"), rgb("#98a1b4")],
  inner: rgb("#3a4052"),
  floor: [rgb("#2a2f3e"), rgb("#2f3445")],
  well: rgb("#1d2130"),
  core: glowing("#46e8ff"),
  coreDark: rgb("#2b3550"),
  hangar: [rgb("#59607a"), rgb("#535a72")],
  hangarWall: rgb("#454c62"),
  stripe: glowing("#4ff3ff"),
  lights: glowing("#9cfbff"),
  window: glowing("#5cd8ff"),
  rib: rgb("#323849"),
  pod: rgb("#3c4356"),
  podLiquid: glowing("#7dff8a"),
  console: rgb("#2b3142"),
  screen: glowing("#58b8ff"),
  socle: rgb("#30354a"),
  // (allumé : le téléporteur vers la Station orbitale, orbital_station.py)
  socleOff: glowing("#7ef9ff"),
  belt: glowing("#7ef9ff"),
  // (la ligne de départ et sa grille)
  white: glowing("#f4f7ff"),
  black: rgb("#14171f"),
  // (le décor : bobines, cuves à spécimens, soucoupes, caisses, cristaux d'énergie)
  coil: rgb("#565f78"),
  coilRing: rgb("#8a93ad"),
  spark: glowing("#b56bff"),
  specimen: rgb("#2f6b3c"),
  eye: glowing("#101418"),
  saucer: rgb("#8e97ad"),
  saucerDark: rgb("#5d667e"),
  cockpit: glowing("#ff7ad9"),
  crate: [rgb("#6a5a86"), rgb("#4f6a86")],
  crystal: [glowing("#ff5ad8"), glowing("#7dff8a")],
} as const;

/** Les triangles d'un maillage : positions (monde : x, -y, z) et couleurs */
export interface ShipMesh {
  position: number[];
  color: number[];
}

type Vec3 = readonly [number, number, number];

export class ShipBuilder {
  readonly mesh: ShipMesh = { position: [], color: [] };

  /** Un point de carte (x, y, z) dans le monde */
  static at(x: number, y: number, z: number): Vec3 {
    return [x, -y, z];
  }

  tri(a: Vec3, b: Vec3, c: Vec3, color: Rgb) {
    for (const p of [a, b, c]) {
      this.mesh.position.push(p[0], p[1], p[2]);
      this.mesh.color.push(color[0], color[1], color[2]);
    }
  }

  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, color: Rgb) {
    this.tri(a, b, c, color);
    this.tri(a, c, d, color);
  }

  /**
   * Un pavé (px de carte) : son milieu au sol (x, y, z0), ses demi-côtés, sa
   * hauteur, tourné de `angle` (rad, sur la carte) ; ses cinq faces (pas de dessous)
   */
  box(
    x: number,
    y: number,
    z0: number,
    hx: number,
    hy: number,
    high: number,
    color: Rgb,
    angle = 0,
    top: Rgb = color
  ) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const corner = (i: number, j: number, z: number): Vec3 =>
      ShipBuilder.at(
        x + c * i * hx - s * j * hy,
        y + s * i * hx + c * j * hy,
        z
      );
    const ring: [number, number][] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    for (let k = 0; k < 4; k++) {
      const [i0, j0] = ring[k];
      const [i1, j1] = ring[(k + 1) % 4];
      this.quad(
        corner(i0, j0, z0),
        corner(i1, j1, z0),
        corner(i1, j1, z0 + high),
        corner(i0, j0, z0 + high),
        color
      );
    }
    this.quad(
      corner(-1, -1, z0 + high),
      corner(1, -1, z0 + high),
      corner(1, 1, z0 + high),
      corner(-1, 1, z0 + high),
      top
    );
  }

  /** Un cylindre (ses côtés ; ses couvercles si demandés) */
  cylinder(
    x: number,
    y: number,
    z0: number,
    z1: number,
    r0: number,
    r1: number,
    sides: number,
    color: Rgb,
    caps: { bottom?: Rgb; top?: Rgb } = {}
  ) {
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const p = (a: number, r: number, z: number) =>
        ShipBuilder.at(x + Math.cos(a) * r, y + Math.sin(a) * r, z);
      this.quad(
        p(a0, r0, z0),
        p(a1, r0, z0),
        p(a1, r1, z1),
        p(a0, r1, z1),
        color
      );
      if (caps.top) {
        this.tri(
          ShipBuilder.at(x, y, z1),
          p(a1, r1, z1),
          p(a0, r1, z1),
          caps.top
        );
      }
      if (caps.bottom) {
        this.tri(
          ShipBuilder.at(x, y, z0),
          p(a0, r0, z0),
          p(a1, r0, z0),
          caps.bottom
        );
      }
    }
  }
}

/** Le point du profil de la coque (rayon, hauteur au-dessus de z) au rayon r, dessous */
export function hullUnder(ship: IslandMothership, r: number): number {
  const lower = ship.profile.slice(0, 7);
  for (let k = 1; k < lower.length; k++) {
    const [r0, z0] = lower[k - 1];
    const [r1, z1] = lower[k];
    if (r <= r1) {
      return z0 + ((z1 - z0) * (r - r0)) / (r1 - r0 || 1);
    }
  }
  return lower.at(-1)?.[1] ?? 0;
}

/** Un angle de carte (degrés : 0 est, 90 sud) ramené dans (-180, 180] autour de 0 */
function turnOf(angle: number): number {
  return ((((angle + 180) % 360) + 360) % 360) - 180;
}

/** La coque tournée : ses secteurs, ses rangées ; les cases ouvertes (`open`) sautées */
function hull(
  b: ShipBuilder,
  ship: IslandMothership,
  sectors: number,
  open: (sector: number, row: number) => boolean,
  colorOf: (sector: number, row: number) => Rgb
) {
  const { x, y, z, profile } = ship;
  for (let i = 0; i < sectors; i++) {
    const a0 = (i / sectors) * Math.PI * 2;
    const a1 = ((i + 1) / sectors) * Math.PI * 2;
    for (let k = 0; k + 1 < profile.length; k++) {
      if (open(i, k)) {
        continue;
      }
      const [r0, h0] = profile[k];
      const [r1, h1] = profile[k + 1];
      const p = (a: number, r: number, h: number) =>
        ShipBuilder.at(x + Math.cos(a) * r, y + Math.sin(a) * r, z + h);
      b.quad(
        p(a0, r0, h0),
        p(a1, r0, h0),
        p(a1, r1, h1),
        p(a0, r1, h1),
        colorOf(i, k)
      );
    }
  }
}

/** Les rangées du profil : celle du bord (le bandeau des hublots), celle sous lui */
function rows(ship: IslandMothership): { band: number; under: number } {
  const band = ship.profile.findIndex(
    ([r, h], k) =>
      k + 1 < ship.profile.length &&
      r === ship.profile[k + 1][0] &&
      h < ship.profile[k + 1][1]
  );
  return { band, under: band - 1 };
}

/** Le secteur où regarde un angle de carte (degrés) */
function sectorOf(angle: number, sectors: number): number {
  return Math.floor(((((angle % 360) + 360) % 360) / 360) * sectors);
}

/** Les cases de la coque ouvertes : les hublots, la baie, le trou du rayon */
function openings(ship: IslandMothership) {
  const { band } = rows(ship);
  const [every] = ship.portholes;
  const [middle, half] = ship.window;
  const sectors = ship.sectors;
  const [ix, iy] = ship.iris;
  const beamAngle = (Math.atan2(iy - ship.y, ix - ship.x) * 180) / Math.PI;
  const beamR = Math.hypot(ix - ship.x, iy - ship.y);
  const beamRow = ship.profile.findIndex(
    ([r], k) =>
      k + 1 < ship.profile.length &&
      r <= beamR &&
      ship.profile[k + 1][0] > beamR
  );
  const beamSector = sectorOf(beamAngle, sectors);
  const reach = Math.ceil(
    (BEAM_TUBE / (2 * Math.PI * Math.max(beamR, 1))) * sectors
  );
  return {
    porthole: (i: number, k: number) => k === band && i % every === every >> 1,
    window: (i: number, k: number) => {
      const angle = ((i + 0.5) / sectors) * 360;
      return (
        Math.abs(turnOf(angle - middle)) <= half &&
        k >= band - 1 &&
        k <= band + 1
      );
    },
    beam: (i: number, k: number) => {
      const d = Math.abs(turnOf(((i - beamSector) / sectors) * 360));
      return k === beamRow && d <= (reach / sectors) * 360;
    },
  };
}

/** Le modèle proche : la coque ouverte, ses feux, tout le dedans */
export function mothershipMesh(ship: IslandMothership): ShipMesh {
  const b = new ShipBuilder();
  const { x, y, z, sectors } = ship;
  const open = openings(ship);
  const { band, under } = rows(ship);
  hull(
    b,
    ship,
    sectors,
    (i, k) => open.porthole(i, k) || open.window(i, k) || open.beam(i, k),
    (i, k) => {
      if (k < under) {
        return LOOK.belly[(i >> 2) % 2];
      }
      if (k <= band) {
        return LOOK.rim;
      }
      return LOOK.dome[(i >> 3) % 2];
    }
  );
  const [rimR, rimH] = ship.profile[band];
  const [, bandTop] = ship.profile[band + 1];
  // Les cadres des hublots (un liseré qui luit autour de chaque ouverture, dedans)
  for (let i = 0; i < sectors; i++) {
    if (!open.porthole(i, band) || open.window(i, band)) {
      continue;
    }
    const a0 = (i / sectors) * Math.PI * 2;
    const a1 = ((i + 1) / sectors) * Math.PI * 2;
    const r = rimR - 1.5;
    const p = (a: number, h: number) =>
      ShipBuilder.at(x + Math.cos(a) * r, y + Math.sin(a) * r, z + h);
    b.quad(
      p(a0, rimH - 3),
      p(a1, rimH - 3),
      p(a1, rimH),
      p(a0, rimH),
      LOOK.window
    );
    b.quad(
      p(a0, bandTop),
      p(a1, bandTop),
      p(a1, bandTop + 3),
      p(a0, bandTop + 3),
      LOOK.window
    );
  }
  // Les feux du bord (dehors, tout autour : vus du désert la nuit)
  for (let i = 0; i < sectors; i += 3) {
    const a = ((i + 0.5) / sectors) * Math.PI * 2;
    const r = rimR + 2;
    b.box(
      x + Math.cos(a) * r,
      y + Math.sin(a) * r,
      z + rimH - 6,
      3,
      3,
      5,
      LOOK.lights,
      a
    );
  }
  // L'anneau lumineux et le dôme du ventre
  const belly = ship.profile[1];
  b.cylinder(
    x,
    y,
    z + belly[1] - 0.5,
    z + belly[1] - 0.5,
    belly[0] - 18,
    belly[0],
    48,
    LOOK.belt
  );
  b.cylinder(
    x,
    y,
    z + belly[1] - 24,
    z + belly[1],
    70,
    120,
    24,
    LOOK.belly[0],
    {
      bottom: LOOK.belt,
    }
  );
  // L'antenne du sommet
  const top = ship.profile.at(-1)?.[1] ?? 300;
  b.cylinder(x, y, z + top, z + top + 60, 6, 2, 8, LOOK.rim, {
    top: LOOK.lights,
  });

  inside(b, ship);
  return b.mesh;
}

/** Le dedans : le sol, le puits et le générateur, le hangar, le plafond, le décor */
function inside(b: ShipBuilder, ship: IslandMothership) {
  const { x, y, z } = ship;
  const floorZ = z - ship.drop;
  const [gx, gy, wellR] = ship.generator;
  const [ix, iy] = ship.iris;
  const [hx0, hy0, hx1, hy1] = ship.hangar;
  // Le sol : des dalles de 64 px dans le disque, hors du puits, du tube du rayon et
  // du hangar (posé dessus)
  const cell = 64;
  const n = Math.ceil(ship.floor / cell);
  for (let j = -n; j < n; j++) {
    for (let i = -n; i < n; i++) {
      const cx = x + (i + 0.5) * cell;
      const cy = y + (j + 0.5) * cell;
      if (
        Math.hypot(cx - x, cy - y) > ship.floor - cell * 0.4 ||
        Math.hypot(cx - gx, cy - gy) < wellR + cell * 0.3 ||
        Math.hypot(cx - ix, cy - iy) < BEAM_TUBE + cell * 0.4
      ) {
        continue;
      }
      const x0 = x + i * cell;
      const y0 = y + j * cell;
      b.quad(
        ShipBuilder.at(x0, y0, floorZ),
        ShipBuilder.at(x0 + cell, y0, floorZ),
        ShipBuilder.at(x0 + cell, y0 + cell, floorZ),
        ShipBuilder.at(x0, y0 + cell, floorZ),
        LOOK.floor[(i + j) & 1]
      );
    }
  }
  // Des bandes lumineuses au sol, en rayons depuis le milieu
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const r0 = 120;
    const r1 = ship.floor - 50;
    const w = 2.5;
    b.quad(
      ShipBuilder.at(x + c * r0 - s * w, y + s * r0 + c * w, floorZ + 0.4),
      ShipBuilder.at(x + c * r1 - s * w, y + s * r1 + c * w, floorZ + 0.4),
      ShipBuilder.at(x + c * r1 + s * w, y + s * r1 - c * w, floorZ + 0.4),
      ShipBuilder.at(x + c * r0 + s * w, y + s * r0 - c * w, floorZ + 0.4),
      LOOK.stripe
    );
  }
  // Le puits : sa paroi (dedans), ses anneaux, son fond qui luit
  const wellBottom = z - WELL_DEPTH;
  b.cylinder(gx, gy, wellBottom, floorZ, wellR, wellR, 40, LOOK.well);
  for (const t of [0.3, 0.65]) {
    const h = wellBottom + (floorZ - wellBottom) * t;
    b.cylinder(gx, gy, h, h + 3, wellR - 1, wellR - 1, 40, LOOK.stripe);
  }
  b.cylinder(gx, gy, wellBottom, wellBottom, 0, wellR, 40, LOOK.core);
  b.cylinder(gx, gy, floorZ, floorZ + 4, wellR + 6, wellR, 40, LOOK.rib);
  // Le générateur : sa colonne du fond du puits au plafond, son cœur qui luit, ses
  // anneaux
  b.cylinder(
    gx,
    gy,
    wellBottom,
    z + CORE.top,
    CORE.radius,
    CORE.radius,
    16,
    LOOK.coreDark
  );
  for (let k = 0; k < 6; k++) {
    const h0 = wellBottom + 20 + k * 70;
    b.cylinder(
      gx,
      gy,
      h0,
      h0 + 34,
      CORE.radius + 2,
      CORE.radius + 2,
      16,
      LOOK.core
    );
  }
  for (const h of CORE.rings) {
    b.cylinder(gx, gy, z + h, z + h + 6, 90, 90, 32, LOOK.coreDark, {
      top: LOOK.core,
      bottom: LOOK.coreDark,
    });
  }
  // Le tube du rayon : de la coque sous l'iris jusqu'au sol du hangar, qui luit dedans
  const tubeLow = z + hullUnder(ship, Math.hypot(ix - x, iy - y));
  b.cylinder(ix, iy, tubeLow, z - 1, BEAM_TUBE, BEAM_TUBE, 24, LOOK.inner);
  for (let h = tubeLow + 20; h < z - 10; h += 28) {
    b.cylinder(ix, iy, h, h + 4, BEAM_TUBE - 1, BEAM_TUBE - 1, 24, LOOK.stripe);
  }
  hangar(b, ship, hx0, hy0, hx1, hy1);
  startLine(b, ship);
  ceiling(b, ship);
  decor(b, ship);
  for (const piece of ship.decor ?? []) {
    furnish(b, piece, z - ship.drop);
  }
}

/** Le hangar : son sol posé (z), ses flancs, ses murs, ses portes, son marquage */
function hangar(
  b: ShipBuilder,
  ship: IslandMothership,
  x0: number,
  y0: number,
  x1: number,
  y1: number
) {
  const { z } = ship;
  const floorZ = z - ship.drop;
  const [ix, iy] = ship.iris;
  const P = ShipBuilder.at;
  // (son sol, en dalles, autour du trou de l'iris)
  const cell = 40;
  for (let v = y0; v < y1 - 1; v += cell) {
    for (let u = x0; u < x1 - 1; u += cell) {
      const ue = Math.min(u + cell, x1);
      const ve = Math.min(v + cell, y1);
      if (Math.hypot((u + ue) / 2 - ix, (v + ve) / 2 - iy) < 24) {
        continue;
      }
      b.quad(
        P(u, v, z),
        P(ue, v, z),
        P(ue, ve, z),
        P(u, ve, z),
        LOOK.hangar[
          (Math.round((u - x0) / cell) + Math.round((v - y0) / cell)) & 1
        ]
      );
    }
  }
  // (ses flancs jusqu'au sol de l'intérieur)
  b.quad(
    P(x0, y0, floorZ),
    P(x1, y0, floorZ),
    P(x1, y0, z),
    P(x0, y0, z),
    LOOK.hangarWall
  );
  b.quad(
    P(x0, y1, floorZ),
    P(x1, y1, floorZ),
    P(x1, y1, z),
    P(x0, y1, z),
    LOOK.hangarWall
  );
  // (ses murs : les deux longs, les deux bouts autour des portes, leur bandeau qui
  // luit, un linteau au-dessus de chaque porte)
  const wall = 5;
  const stripeZ = z + 34;
  const along = (yy: number, out: number) => {
    b.box(
      (x0 + x1) / 2,
      yy + out * wall,
      z,
      (x1 - x0) / 2 + wall,
      wall,
      HANGAR_WALL,
      LOOK.hangarWall
    );
    b.box(
      (x0 + x1) / 2,
      yy - out * 0.6,
      stripeZ,
      (x1 - x0) / 2,
      0.6,
      3,
      LOOK.stripe
    );
  };
  along(y0, -1);
  along(y1, 1);
  const my = (y0 + y1) / 2;
  const door = ship.doors;
  for (const [xx, out] of [
    [x0, -1],
    [x1, 1],
  ] as const) {
    const wx = xx + out * wall;
    const side = (my - door - y0) / 2;
    b.box(wx, y0 + side, z, wall, side, HANGAR_WALL, LOOK.hangarWall);
    b.box(wx, y1 - side, z, wall, side, HANGAR_WALL, LOOK.hangarWall);
    b.box(
      wx,
      my,
      z + DOOR_TOP,
      wall,
      door,
      HANGAR_WALL - DOOR_TOP,
      LOOK.hangarWall
    );
    b.box(
      wx - out * wall * 1.1,
      my,
      z + DOOR_TOP - 3,
      0.6,
      door,
      3,
      LOOK.stripe
    );
  }
  // (le marquage : les bords de la piste qui traverse, une flèche de lumières vers
  // l'iris)
  for (const off of [-62, 62]) {
    b.quad(
      P(x0, my + off - 1.5, z + 0.3),
      P(x1, my + off - 1.5, z + 0.3),
      P(x1, my + off + 1.5, z + 0.3),
      P(x0, my + off + 1.5, z + 0.3),
      LOOK.stripe
    );
  }
  for (let k = 1; k <= 3; k++) {
    const yy = iy - 34 - k * 12;
    b.box(ix, yy, z, 6, 2, 0.6, LOOK.lights);
  }
}

/** Un carreau de la ligne de départ (px) */
const CHEQUER = 5;

/**
 * La ligne de départ (trois rangs de damier) et les places de la grille, peintes (la
 * Station orbitale aussi : hub-station.ts)
 */
export function startLine(
  b: ShipBuilder,
  ship: Pick<IslandMothership, "start" | "grid" | "z">
) {
  if (!ship.start) {
    return;
  }
  const [sx, sy, half] = ship.start;
  const z = ship.z + 0.5;
  const P = ShipBuilder.at;
  const tile = (x0: number, y0: number, x1: number, y1: number, color: Rgb) => {
    b.quad(P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z), color);
  };
  const across = Math.round((2 * half) / CHEQUER);
  for (let j = 0; j < across; j++) {
    for (let i = 0; i < 3; i++) {
      const x = sx + (i - 1.5) * CHEQUER;
      const y = sy - half + j * CHEQUER;
      const color = (i + j) & 1 ? LOOK.black : LOOK.white;
      tile(x, y, x + CHEQUER, y + CHEQUER, color);
    }
  }
  // (une place : une barre devant le kart, deux retours ; la course part plein est)
  for (const [x, y] of ship.grid ?? []) {
    tile(x + 8, y - 8, x + 10, y + 8, LOOK.white);
    tile(x - 1, y - 8, x + 8, y - 6.5, LOOK.white);
    tile(x - 1, y + 6.5, x + 8, y + 8, LOOK.white);
  }
}

/** Une pièce du décor (alien_mothership.py decor), posée sur le sol de l'intérieur */
function furnish(
  b: ShipBuilder,
  [kind, x, y, turn, size]: NonNullable<IslandMothership["decor"]>[number],
  floor: number
) {
  const a = (turn * Math.PI) / 180;
  const drum = (
    z0: number,
    z1: number,
    r0: number,
    r1: number,
    sides: number,
    color: Rgb,
    top?: Rgb,
    dx = 0,
    dy = 0
  ) =>
    b.cylinder(
      x + dx * size,
      y + dy * size,
      floor + z0 * size,
      floor + z1 * size,
      r0 * size,
      r1 * size,
      sides,
      color,
      top ? { top } : {}
    );
  switch (kind) {
    case "coil":
      // (une bobine : son pied, ses anneaux, sa boule qui luit au-dessus de la route)
      drum(0, 10, 9, 7, 8, LOOK.coil, LOOK.coil);
      drum(10, 74, 3, 2.5, 6, LOOK.coil);
      for (const h of [24, 38, 52]) {
        drum(h, h + 4, 7, 7, 8, LOOK.coilRing, LOOK.coilRing);
      }
      drum(74, 80, 3, 8, 8, LOOK.spark);
      drum(80, 86, 8, 3, 8, LOOK.spark, LOOK.spark);
      break;
    case "tank": {
      // (une cuve : son spécimen à deux yeux, visible entre ses montants)
      drum(0, 8, 13, 11, 8, LOOK.pod, LOOK.podLiquid);
      drum(12, 34, 3, 5, 6, LOOK.specimen);
      drum(34, 46, 5, 8, 6, LOOK.specimen);
      drum(46, 54, 8, 2, 6, LOOK.specimen, LOOK.specimen);
      const c = Math.cos(a);
      const s = Math.sin(a);
      for (const side of [-1, 1]) {
        b.box(
          x + (c * 7 - s * side * 3) * size,
          y + (s * 7 + c * side * 3) * size,
          floor + 42 * size,
          1 * size,
          1.6 * size,
          4 * size,
          LOOK.eye,
          a
        );
      }
      for (let k = 0; k < 4; k++) {
        const t = a + (k + 0.5) * (Math.PI / 2);
        drum(
          8,
          60,
          1.2,
          1.2,
          4,
          LOOK.podLiquid,
          undefined,
          Math.cos(t) * 11,
          Math.sin(t) * 11
        );
      }
      drum(60, 68, 13, 9, 8, LOOK.pod, LOOK.pod);
      break;
    }
    case "saucer":
      // (une petite soucoupe au repos sur ses trois pieds)
      for (let k = 0; k < 3; k++) {
        const t = a + (k / 3) * Math.PI * 2;
        drum(
          0,
          14,
          2,
          2,
          4,
          LOOK.saucerDark,
          undefined,
          Math.cos(t) * 14,
          Math.sin(t) * 14
        );
      }
      drum(12, 20, 12, 32, 14, LOOK.saucerDark);
      drum(20, 22, 32, 32, 14, LOOK.stripe);
      drum(22, 30, 32, 13, 14, LOOK.saucer);
      drum(30, 40, 13, 6, 10, LOOK.cockpit, LOOK.cockpit);
      break;
    case "crate": {
      const color = LOOK.crate[turn & 1];
      b.box(x, y, floor, 11 * size, 11 * size, 20 * size, color, a);
      b.box(
        x,
        y,
        floor + 9 * size,
        11.4 * size,
        11.4 * size,
        2 * size,
        LOOK.lights,
        a
      );
      if (turn % 3 === 0) {
        b.box(
          x,
          y,
          floor + 20 * size,
          7 * size,
          7 * size,
          13 * size,
          LOOK.crate[(turn + 1) & 1],
          a + 0.4
        );
      }
      break;
    }
    case "crystal": {
      const color = LOOK.crystal[turn & 1];
      drum(0, 6, 13, 10, 8, LOOK.pod, LOOK.pod);
      for (const [dx, dy, h] of [
        [0, 0, 46],
        [6, 2, 28],
        [-4, 5, 24],
      ]) {
        drum(6, h * 0.7, 2.5, 4, 5, color, undefined, dx, dy);
        drum(h * 0.7, h, 4, 0, 5, color, undefined, dx, dy);
      }
      break;
    }
  }
}

/** Le plafond : des nervures sous le dôme, un anneau de lumières */
function ceiling(b: ShipBuilder, ship: IslandMothership) {
  const { x, y, z, profile } = ship;
  const { band } = rows(ship);
  const upper = profile.slice(band + 1);
  for (let k = 0; k < RIBS; k++) {
    const a = (k / RIBS) * Math.PI * 2 + 0.1;
    const c = Math.cos(a);
    const s = Math.sin(a);
    for (let j = 0; j + 1 < upper.length; j++) {
      const [r0, h0] = upper[j];
      const [r1, h1] = upper[j + 1];
      if (r1 < 60) {
        continue;
      }
      const inset = 8;
      const p0 = ShipBuilder.at(
        x + c * (r0 - 4),
        y + s * (r0 - 4),
        z + h0 - inset
      );
      const p1 = ShipBuilder.at(x + c * r1, y + s * r1, z + h1 - inset);
      const w = 5;
      const nx = -s * w;
      const ny = c * w;
      const q = (p: Vec3, dx: number, dy: number, dz: number): Vec3 => [
        p[0] + dx,
        p[1] - dy,
        p[2] + dz,
      ];
      b.quad(
        q(p0, nx, ny, 0),
        q(p1, nx, ny, 0),
        q(p1, -nx, -ny, 0),
        q(p0, -nx, -ny, 0),
        LOOK.rib
      );
      b.quad(
        q(p0, nx, ny, 0),
        q(p1, nx, ny, 0),
        q(p1, nx, ny, 6),
        q(p0, nx, ny, 6),
        LOOK.rib
      );
      b.quad(
        q(p0, -nx, -ny, 0),
        q(p1, -nx, -ny, 0),
        q(p1, -nx, -ny, 6),
        q(p0, -nx, -ny, 6),
        LOOK.rib
      );
      b.quad(
        q(p0, nx * 0.3, ny * 0.3, -0.3),
        q(p1, nx * 0.3, ny * 0.3, -0.3),
        q(p1, -nx * 0.3, -ny * 0.3, -0.3),
        q(p0, -nx * 0.3, -ny * 0.3, -0.3),
        LOOK.stripe
      );
    }
  }
  // (un anneau de lumières au plafond, à mi-rayon)
  const [rr, hh] = upper[1] ?? upper[0];
  for (let k = 0; k < 24; k++) {
    const a = ((k + 0.5) / 24) * Math.PI * 2;
    b.box(
      x + Math.cos(a) * (rr - 30),
      y + Math.sin(a) * (rr - 30),
      z + hh - 22,
      6,
      6,
      4,
      LOOK.lights,
      a
    );
  }
}

/** Le décor : les cuves le long du mur, les consoles du cockpit, le socle éteint */
function decor(b: ShipBuilder, ship: IslandMothership) {
  const { x, y, z } = ship;
  const floorZ = z - ship.drop;
  const [middle, half] = ship.window;
  const podR = ship.floor - 40;
  for (let k = 0; k < PODS; k++) {
    const angle = (k / PODS) * 360 + 15;
    if (Math.abs(turnOf(angle - middle)) <= half + 8) {
      continue;
    }
    const a = (angle * Math.PI) / 180;
    const px = x + Math.cos(a) * podR;
    const py = y + Math.sin(a) * podR;
    b.cylinder(
      px,
      py,
      floorZ,
      floorZ + 8,
      POD.radius + 4,
      POD.radius + 4,
      10,
      LOOK.pod,
      {
        top: LOOK.pod,
      }
    );
    b.cylinder(
      px,
      py,
      floorZ + 8,
      floorZ + POD.height,
      POD.radius,
      POD.radius,
      10,
      LOOK.podLiquid
    );
    b.cylinder(
      px,
      py,
      floorZ + POD.height,
      floorZ + POD.height + 8,
      POD.radius + 4,
      POD.radius + 2,
      10,
      LOOK.pod,
      {
        top: LOOK.pod,
      }
    );
  }
  // (les consoles devant la baie, leurs écrans qui luisent)
  for (let k = -2; k <= 2; k++) {
    const angle = middle + k * (half / 3);
    const a = (angle * Math.PI) / 180;
    const r = ship.floor - 60;
    const cx = x + Math.cos(a) * r;
    const cy = y + Math.sin(a) * r;
    b.box(cx, cy, floorZ, 8, 22, 26, LOOK.console, a, LOOK.screen);
  }
  // (le socle du téléporteur vers la Station orbitale : un hexagone sombre, son
  // disque et ses trois pylônes allumés ; son enseigne : hub-markers.ts)
  const [tx, ty, tz] = ship.teleporter;
  b.cylinder(tx, ty, tz, tz + 6, 36, 32, 6, LOOK.socle, { top: LOOK.socleOff });
  b.cylinder(tx, ty, tz + 6, tz + 6.4, 0, 18, 6, LOOK.socle);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + Math.PI / 6;
    b.box(
      tx + Math.cos(a) * 30,
      ty + Math.sin(a) * 30,
      tz + 6,
      3,
      3,
      34,
      LOOK.socle,
      a,
      LOOK.socleOff
    );
  }
}

/** Le modèle de loin : la coque seule (FAR_SECTORS), ses feux en anneau, le ventre */
export function mothershipFarMesh(ship: IslandMothership): ShipMesh {
  const b = new ShipBuilder();
  const { band, under } = rows(ship);
  hull(
    b,
    ship,
    FAR_SECTORS,
    () => false,
    (i, k) => {
      if (k < under) {
        return LOOK.belly[(i >> 1) % 2];
      }
      if (k === band) {
        return LOOK.lights;
      }
      if (k < band) {
        return LOOK.rim;
      }
      return LOOK.dome[(i >> 2) % 2];
    }
  );
  const { x, y, z } = ship;
  const belly = ship.profile[1];
  b.cylinder(
    x,
    y,
    z + belly[1] - 0.5,
    z + belly[1] - 0.5,
    belly[0] - 18,
    belly[0],
    16,
    LOOK.belt
  );
  return b.mesh;
}

function geometryOf(mesh: ShipMesh): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute(mesh.position, 3)
  );
  geometry.setAttribute("color", new Float32BufferAttribute(mesh.color, 3));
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

/** Le vaisseau mère dans la scène : le modèle proche, celui de loin dans la passe lointaine */
export class HubMothership {
  readonly near: Mesh;
  readonly far: Mesh;
  /** Les triangles des deux modèles (la mesure) */
  readonly triangles: { near: number; far: number };

  constructor(
    private readonly scene: Scene,
    private readonly farScene: Scene,
    readonly ship: IslandMothership,
    /** Le matériau des tabliers (hub-decks.ts HubDecks.look) */
    material: MeshBasicMaterial
  ) {
    const near = mothershipMesh(ship);
    const far = mothershipFarMesh(ship);
    this.near = new Mesh(geometryOf(near), material);
    this.far = new Mesh(geometryOf(far), material);
    this.near.name = "vaisseau mère";
    this.far.name = "vaisseau mère (loin)";
    this.far.visible = false;
    scene.add(this.near);
    farScene.add(this.far);
    this.triangles = {
      near: near.position.length / 9,
      far: far.position.length / 9,
    };
  }

  /**
   * Chaque image (la caméra : monde x, y, z ; `nearRange` : la portée de la passe
   * proche) : le modèle proche dès qu'une part du vaisseau est dans la passe proche
   * (en 3D : il y cache le dedans, ses tabliers, ses plots, que la passe proche dessine
   * par-dessus la passe lointaine), celui de loin tant qu'une part en sort (la part
   * coupée), jusqu'à `farRange` ; jamais celui de loin la caméra dedans ou tout près :
   * il boucherait les hublots
   */
  update(
    cameraX: number,
    cameraY: number,
    cameraZ: number,
    nearRange: number,
    farRange: number
  ) {
    const ship = this.ship;
    const distance = Math.hypot(
      ship.x - cameraX,
      ship.y + cameraY,
      ship.z - cameraZ
    );
    this.near.visible = distance - ship.hull < nearRange;
    this.far.visible =
      distance + ship.hull > nearRange && distance - ship.hull < farRange;
  }

  /** Le kart (px de carte, sa hauteur) est dans le vaisseau : pas de pluie, son nom */
  inside(x: number, y: number, h: number): boolean {
    const ship = this.ship;
    return (
      h > ship.z - ship.drop - INSIDE_LOW &&
      h < ship.z + INSIDE_HIGH &&
      Math.hypot(x - ship.x, y - ship.y) < ship.hull
    );
  }

  dispose() {
    this.scene.remove(this.near);
    this.farScene.remove(this.far);
    this.near.geometry.dispose();
    this.far.geometry.dispose();
  }
}
