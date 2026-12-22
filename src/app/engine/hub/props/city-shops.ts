import type { LowPolyBuilder } from "../../world/lowpoly";

/**
 * La ville vivante (tools/hub/city_life.py) : ses commerces (`shopprop`), ses immeubles
 * d'habitation, ses voitures garées (`homeprop`) et ses lieux (`cityprop`), en unités
 * de modèle (1,5 px de carte chacune à l'échelle 100, posés à 100), une variante par
 * pièce, un maillage chacune (hub-props.ts SPLIT_VARIANTS). L'échelle est celle de
 * Retro City et de la Visite Urbaine : 3,5 px le mètre, une porte 7 à 10 px, un étage 8,7 px
 * (`floor`), un rez-de-chaussée commerçant un peu plus haut (`ground`).
 *
 * Un module (`half`, 34 × 22) occupe un coin d'îlot : quatre tournent en moulinet
 * autour d'une courette. Sa façade (+y) et son pignon de gauche (-x) donnent sur les
 * deux rues du coin, les deux autres sur la cour et le voisin (presque nus).
 *
 * Ce fichier ne dépend pas de hub-props.ts : il en reçoit ses outils (`CityKit`).
 */

type Vec = [number, number, number];
type Side = "front" | "back" | "left" | "right";
type PropPart = (
  mask: number,
  want: number,
  move: number,
  draw: () => void
) => void;

/** Les outils de dessin de hub-props.ts */
export interface CityKit {
  quad(
    b: LowPolyBuilder,
    p0: Vec,
    p1: Vec,
    p2: Vec,
    p3: Vec,
    color: string,
    bright?: boolean,
    twoSided?: boolean
  ): void;
  panel(
    b: LowPolyBuilder,
    hx: number,
    hy: number,
    side: Side,
    u: number,
    w: number,
    z0: number,
    z1: number,
    color: string,
    bright?: boolean,
    out?: number
  ): void;
  lampPanel(
    b: LowPolyBuilder,
    id: number,
    hx: number,
    hy: number,
    side: Side,
    u: number,
    w: number,
    z0: number,
    z1: number,
    color: string,
    out?: number
  ): void;
  awning(
    b: LowPolyBuilder,
    x0: number,
    x1: number,
    wall: number,
    top: number,
    depth: number,
    low: number,
    stripes: number,
    color: string,
    other: string
  ): void;
  glowBox(
    b: LowPolyBuilder,
    o: Vec,
    sx: number,
    sy: number,
    sz: number,
    color: string
  ): void;
}

/**
 * Les murs des commerces : leur famille (un bit de plus à leur variante). De loin, tous
 * ceux d'une famille ont le même modèle pauvre.
 */
const WALLS = {
  cream: { bit: 1 << 16, wall: "#ecdcb8", trim: "#fbf3df", floors: 3 },
  brick: { bit: 1 << 17, wall: "#b4583f", trim: "#e9d8bc", floors: 3 },
  blue: { bit: 1 << 18, wall: "#86a9c4", trim: "#eef3f4", floors: 2 },
  mustard: { bit: 1 << 19, wall: "#dcb25a", trim: "#fbf0d2", floors: 2 },
  blush: { bit: 1 << 20, wall: "#dd9f86", trim: "#fbeadf", floors: 3 },
  night: { bit: 1 << 21, wall: "#453a63", trim: "#2c2546", floors: 2 },
} as const;
type WallName = keyof typeof WALLS;

const SHOP_BITS = {
  bakery: 1 | WALLS.cream.bit,
  cafe: 2 | WALLS.brick.bit,
  pizzeria: 4 | WALLS.cream.bit,
  grocer: 8 | WALLS.mustard.bit,
  florist: 16 | WALLS.blush.bit,
  books: 32 | WALLS.blue.bit,
  records: 64 | WALLS.brick.bit,
  arcade: 128 | WALLS.night.bit,
  barber: 256 | WALLS.blue.bit,
  pharmacy: 512 | WALLS.cream.bit,
  laundry: 1024 | WALLS.blush.bit,
  toys: 2048 | WALLS.mustard.bit,
  karts: 4096 | WALLS.blue.bit,
  cinema: 8192,
  garage: 16_384,
  station: 32_768,
} as const;

export const CITY = {
  half: [17, 11],
  ground: 8.6,
  floor: 5.8,
  shops: SHOP_BITS,
  homes: {
    walkup: 1,
    balcony: 2,
    office: 4,
    midrise: 8,
    rowhouse: 16,
    loft: 32,
    carRed: 64,
    carBlue: 128,
    carCream: 256,
    van: 512,
    bikes: 1024,
    hauss: 2048,
    /** Un autre atelier du port : ses murs gris, un chat au pignon */
    cat: 4096,
  },
  places: { school: 1, fire: 2, market: 4, court: 8, site: 16 },
  /** Les grandes pièces : leurs demi-côtés */
  cinema: [28, 12],
  school: [28, 12],
  fire: [28, 12],
  market: [24, 17],
  court: [28, 17],
  lot: 28,
} as const;

const [HX, HY] = CITY.half;
const GROUND = CITY.ground;
const FLOOR = CITY.floor;
/** Les murs descendent sous le sol (les rues en pente) */
const FOOT = -8;

const WINDOW = "#3a4756";
const VITRINE = "#ffe7a8";
const DARK = "#2a2c33";
const IRON = "#34383f";
const WHITE = "#f7f4ea";
const ROOF = "#8b8f96";
const ROOF_DARK = "#6b7078";
const WOOD = "#9a6a3c";
const WOOD_DARK = "#6c4726";
const LEAF = "#4f9a44";
const RED = "#d23b32";
const GREEN = "#2f8a4e";
const BLUE = "#2f6fc0";
const YELLOW = "#f3c22e";
const ORANGE = "#ee8432";
const PINK = "#ff5fc4";
const CYAN = "#4fe6ff";
const CONCRETE = "#b9b5ab";
const TYRE = "#24252a";

/** Les lettres des enseignes, 5 rangées de points */
const FONT: Record<string, string> = {
  A: "010 101 111 101 101",
  C: "111 100 100 100 111",
  D: "110 101 101 101 110",
  E: "111 100 110 100 111",
  F: "111 100 110 100 100",
  G: "111 100 101 101 111",
  H: "101 101 111 101 101",
  I: "1 1 1 1 1",
  J: "001 001 001 101 111",
  K: "101 101 110 101 101",
  L: "100 100 100 100 111",
  M: "10001 11011 10101 10001 10001",
  N: "1001 1101 1011 1001 1001",
  O: "111 101 101 101 111",
  P: "111 101 111 100 100",
  R: "110 101 110 101 101",
  S: "111 100 111 001 111",
  T: "111 010 010 010 010",
  U: "101 101 101 101 111",
  V: "101 101 101 101 010",
  Y: "101 101 010 010 010",
  Z: "111 001 010 100 111",
};

/** Un mot découpé en rectangles de points : [colonne, rangée du haut, large, haut] */
function wordBlocks(word: string): {
  width: number;
  blocks: [number, number, number, number][];
} {
  const blocks: [number, number, number, number][] = [];
  let at = 0;
  for (const letter of word) {
    const rows = (FONT[letter] ?? "0 0 0 0 0")
      .split(" ")
      .map((row) => [...row].map((c) => c === "1"));
    const wide = rows[0].length;
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < wide; c++) {
        if (!rows[r][c]) {
          continue;
        }
        let down = 1;
        while (r + down < 5 && rows[r + down][c]) {
          down++;
        }
        let across = 1;
        while (c + across < wide && rows[r][c + across]) {
          across++;
        }
        const [w, h] = down >= across ? [1, down] : [across, 1];
        for (let k = 0; k < h; k++) {
          rows[r + k].fill(false, c, c + w);
        }
        blocks.push([at + c, r, w, h]);
      }
    }
    at += wide + 1;
  }
  return { width: at - 1, blocks };
}

/** Un disque plat (x constant ou y constant selon `flat`) épais, vu des deux côtés */
function disc(
  b: LowPolyBuilder,
  c: Vec,
  r: number,
  thick: number,
  sides: number,
  color: string,
  face = color
) {
  b.prism(
    [c[0], c[1] - thick / 2, c[2]],
    [c[0], c[1] + thick / 2, c[2]],
    r,
    r,
    sides,
    color,
    face
  );
}

class CityModels {
  constructor(
    private readonly b: LowPolyBuilder,
    private readonly kit: CityKit
  ) {}

  /** Un mot en relief sur un plan y = constante, centré en x, son pied à z */
  private word(
    text: string,
    x: number,
    y: number,
    z: number,
    dot: number,
    color: string,
    bright = true
  ) {
    const { width, blocks } = wordBlocks(text);
    // (vu de +y, la gauche est du côté de +x)
    const left = x + (width * dot) / 2;
    for (const [c, r, w, h] of blocks) {
      const x0 = left - c * dot;
      const x1 = x0 - w * dot;
      const z1 = z + (5 - r) * dot;
      const z0 = z1 - h * dot;
      this.kit.quad(
        this.b,
        [x0, y, z0],
        [x1, y, z0],
        [x1, y, z1],
        [x0, y, z1],
        color,
        bright
      );
    }
  }

  /** Les murs d'un module, sa corniche, son toit plat et son muret */
  private walls(wall: string, trim: string, top: number, hx = HX, hy = HY) {
    const { b } = this;
    b.box([0, 0, FOOT], hx * 2, hy * 2, top - FOOT, 0, wall);
    b.box([0, 0, top], hx * 2 + 1, hy * 2 + 1, 1.4, 0, trim);
    this.kit.quad(
      b,
      [-hx + 0.6, -hy + 0.6, top + 1.45],
      [hx - 0.6, -hy + 0.6, top + 1.45],
      [hx - 0.6, hy - 0.6, top + 1.45],
      [-hx + 0.6, hy - 0.6, top + 1.45],
      ROOF
    );
  }

  /** Les fenêtres des étages : la façade et le pignon encadrés, les murs de la cour nus */
  private windows(
    trim: string,
    floors: number,
    id: number,
    style: "tall" | "wide" | "shutter" = "tall",
    accent = trim
  ) {
    const { b, kit } = this;
    const w = style === "wide" ? 5 : 3;
    for (let f = 0; f < floors; f++) {
      const z = GROUND + 1.2 + f * FLOOR;
      const columns =
        style === "wide" ? [-11, -3.7, 3.7, 11] : [-12.5, -6.2, 0, 6.2, 12.5];
      columns.forEach((u, k) => {
        kit.panel(
          b,
          HX,
          HY,
          "front",
          u,
          w + 0.9,
          z - 0.5,
          z + 4,
          trim,
          false,
          0.14
        );
        kit.lampPanel(
          b,
          id + f * 5 + k,
          HX,
          HY,
          "front",
          u,
          w,
          z,
          z + 3.6,
          WINDOW,
          0.24
        );
        if (style === "shutter") {
          for (const s of [-1, 1]) {
            kit.panel(
              b,
              HX,
              HY,
              "front",
              u + s * 2.3,
              1.2,
              z - 0.1,
              z + 3.7,
              accent,
              false,
              0.3
            );
          }
        }
      });
      [-6, 0, 6].forEach((u, k) => {
        kit.panel(b, HX, HY, "left", u, 3.7, z - 0.5, z + 4, trim, false, 0.14);
        kit.lampPanel(
          b,
          id + f * 3 + k + 7,
          HX,
          HY,
          "left",
          u,
          2.8,
          z,
          z + 3.6,
          WINDOW,
          0.24
        );
      });
      kit.panel(b, HX, HY, "back", 0, 24, z, z + 3.2, WINDOW, false, 0.14);
      kit.panel(b, HX, HY, "right", 0, 14, z, z + 3.2, WINDOW, false, 0.14);
    }
  }

  /**
   * Le rez-de-chaussée d'un commerce : sa boiserie sur ses deux rues, ses vitrines
   * éclairées, sa porte, son bandeau et son mot, son store rayé
   */
  private front(shop: {
    wood: string;
    sign: string;
    word: string;
    ink?: string;
    dot?: number;
    awning?: [string, string];
    glass?: string;
  }) {
    const { b, kit } = this;
    const glass = shop.glass ?? VITRINE;
    for (const side of ["front", "left"] as const) {
      const span = side === "front" ? HX : HY;
      kit.panel(
        b,
        HX,
        HY,
        side,
        0,
        span * 2 + 0.6,
        FOOT,
        6.4,
        shop.wood,
        false,
        0.3
      );
    }
    // (deux vitrines et la porte entre elles ; une vitrine sur le pignon)
    for (const u of [-9.8, 9.8]) {
      kit.panel(b, HX, HY, "front", u, 11.4, 1, 5.7, glass, true, 0.42);
      kit.panel(b, HX, HY, "front", u, 0.4, 1, 5.7, shop.wood, false, 0.5);
    }
    kit.panel(b, HX, HY, "front", 0, 4.4, 0, 5.7, WHITE, false, 0.4);
    kit.panel(b, HX, HY, "front", 0, 3.4, 0, 5.1, "#51606c", false, 0.5);
    kit.panel(b, HX, HY, "left", 0, 14, 1, 5.7, glass, true, 0.42);
    kit.panel(b, HX, HY, "left", 0, 0.4, 1, 5.7, shop.wood, false, 0.5);
    // (le bandeau de l'enseigne, son retour sur le pignon)
    b.box([-0.2, HY + 0.4, 6.4], HX * 2 + 1.4, 1.2, 2.9, 0, shop.sign);
    b.box([-HX - 0.4, 0, 6.4], 1.2, HY * 2, 2.9, 0, shop.sign);
    this.word(
      shop.word,
      0,
      HY + 1.1,
      6.6,
      shop.dot ?? 0.5,
      shop.ink ?? "#fff3c4"
    );
    if (shop.awning) {
      const [one, two] = shop.awning;
      kit.awning(b, -16, -3, HY + 0.4, 6.3, 3.2, 5.2, 5, one, two);
      kit.awning(b, 3, 16, HY + 0.4, 6.3, 3.2, 5.2, 5, one, two);
    }
  }

  /**
   * L'enseigne en volume, sur sa potence au coin des deux rues : dessinée de profil
   * (dans le plan y, z) autour d'un point, puis grossie et tournée de biais, elle se lit
   * des deux rues
   */
  private bracket(draw: (c: Vec) => void) {
    const { b } = this;
    b.prism(
      [-HX + 1, HY - 1, 18.4],
      [-HX - 3.4, HY + 3.4, 18.4],
      0.35,
      0.35,
      4,
      IRON
    );
    const c: Vec = [-HX - 2.6, HY + 2.6, 14.4];
    const from = b.vertexCount;
    draw(c);
    b.turn(from, c, -Math.PI / 4, 1.35);
  }

  /** Un module commerçant : ses murs, ses étages, son toit */
  private house(
    name: WallName,
    id: number,
    style: "tall" | "wide" | "shutter" = "tall",
    accent?: string
  ): number {
    const { wall, trim, floors } = WALLS[name];
    const top = GROUND + 0.8 + floors * FLOOR;
    this.walls(wall, trim, top);
    this.windows(trim, floors, id, style, accent);
    return top + 1.4;
  }

  /** Une table ronde et ses deux chaises */
  private table(x: number, y: number, cloth: string, chair: string) {
    const { b } = this;
    b.box([x, y, 0], 0.4, 0.4, 1.5, 0, IRON);
    b.prism([x, y, 1.5], [x, y, 1.8], 1.4, 1.4, 6, cloth);
    for (const s of [-1, 1]) {
      b.box([x + s * 2.3, y, 0], 1.1, 1.1, 1.2, 0, chair);
      b.box([x + s * 2.8, y, 1.2], 0.25, 1.1, 0.95, 0, chair);
    }
  }

  private parasol(x: number, y: number, one: string, two: string) {
    const { b } = this;
    b.box([x, y, 0], 0.3, 0.3, 6, 0, WOOD_DARK);
    for (let k = 0; k < 6; k++) {
      const a0 = (k / 6) * Math.PI * 2;
      const a1 = ((k + 1) / 6) * Math.PI * 2;
      b.tri(
        [x + Math.cos(a0) * 3, y + Math.sin(a0) * 3, 5],
        [x + Math.cos(a1) * 3, y + Math.sin(a1) * 3, 5],
        [x, y, 6.7],
        k % 2 ? two : one,
        true
      );
    }
  }

  /** Un bloc de climatisation, une souche de cheminée : la vie des toits */
  private roofBox(
    x: number,
    y: number,
    z: number,
    w = 4,
    h = 2.4,
    color = ROOF_DARK
  ) {
    this.b.box([x, y, z], w, w * 0.8, h, 0, color);
  }

  // ---- Les commerces ----

  bakery() {
    const { b } = this;
    const roof = this.house("cream", 1, "shutter", "#8fb3a0");
    this.front({
      wood: "#8a4a26",
      sign: "#6e3819",
      word: "PAIN",
      awning: ["#e8b04a", WHITE],
    });
    // (un croissant doré pendu à la potence)
    this.bracket(([x, y, z]) => {
      const ring = [-1.25, -0.75, -0.25, 0.25, 0.75, 1.25].map((a): Vec => [
        x,
        y + Math.sin(a) * 3.1,
        z - 1.6 + Math.cos(a) * 3.1,
      ]);
      const r = [0.3, 1, 1.35, 1, 0.3];
      for (let k = 0; k < 5; k++) {
        b.prism(
          ring[k],
          ring[k + 1],
          (r[k] + (r[k - 1] ?? 0.2)) / 2 + 0.3,
          r[k],
          6,
          k % 2 ? "#e9a63c" : "#d98c26"
        );
      }
    });
    // (l'étal des baguettes, un panier)
    b.box([9.5, HY + 2.8, 0], 7, 2.2, 2, 0, WOOD);
    for (let k = 0; k < 5; k++) {
      b.prism(
        [6.9 + k * 1.3, HY + 1.9, 2.2],
        [6.9 + k * 1.3, HY + 3.1, 5],
        0.45,
        0.35,
        5,
        k % 2 ? "#e2a552" : "#c98638"
      );
    }
    b.prism(
      [-6.5, HY + 2.6, 0],
      [-6.5, HY + 2.6, 2],
      1.1,
      1.5,
      7,
      WOOD,
      "#e2a552"
    );
    b.box([7, -4, roof], 3, 3, 4.4, 0, "#a5553c");
    b.box([7, -4, roof + 4.4], 3.6, 3.6, 0.7, 0, "#7f3f2b");
  }

  cafe() {
    const { b } = this;
    const roof = this.house("brick", 2);
    this.front({
      wood: "#255a43",
      sign: "#1c4634",
      word: "CAFE",
      awning: ["#2f7a56", WHITE],
    });
    // (une tasse et sa soucoupe, sa volute de vapeur)
    this.bracket(([x, y, z]) => {
      b.prism([x, y, z - 2.6], [x, y, z - 2.2], 2.6, 2.8, 8, WHITE);
      b.prism([x, y, z - 2.2], [x, y, z + 0.5], 1.3, 2, 8, WHITE, "#5a3420");
      b.box([x, y + 2.2, z - 1.4], 0.5, 1, 1.4, 0, WHITE);
      b.prism(
        [x, y - 0.4, z + 0.9],
        [x, y + 0.5, z + 2.2],
        0.35,
        0.3,
        4,
        "#dfe6ea"
      );
    });
    this.table(-9, HY + 4.6, "#efe6d2", "#c0392b");
    this.table(8, HY + 4.6, "#efe6d2", "#c0392b");
    this.parasol(-9, HY + 4.6, "#2f7a56", WHITE);
    b.box([2.8, HY + 2.4, 0], 1.6, 0.5, 2.8, 0, DARK);
    this.roofBox(-6, -3, roof);
    this.tank(8, -3, roof);
  }

  /** Une citerne de bois sur ses pieds, son chapeau */
  private tank(x: number, y: number, z: number, s = 1) {
    const { b } = this;
    for (const [dx, dy] of [
      [-1.8, -1.8],
      [1.8, -1.8],
      [1.8, 1.8],
      [-1.8, 1.8],
    ]) {
      b.box([x + dx * s, y + dy * s, z], 0.5, 0.5, 3 * s, 0, IRON);
    }
    b.prism(
      [x, y, z + 3 * s],
      [x, y, z + 7.4 * s],
      2.8 * s,
      2.8 * s,
      8,
      "#8a6344"
    );
    b.prism(
      [x, y, z + 7.4 * s],
      [x, y, z + 9.4 * s],
      3.1 * s,
      0.2,
      8,
      "#5d4a3e"
    );
  }

  pizzeria() {
    const { b } = this;
    const roof = this.house("cream", 3, "shutter", "#3f7d4f");
    this.front({
      wood: "#a52f25",
      sign: "#2c7a45",
      word: "PIZZA",
      awning: [RED, WHITE],
    });
    // (une grande part de pizza, sa croûte, ses rondelles)
    this.bracket(([x, y, z]) => {
      for (const s of [-1, 1]) {
        b.tri(
          [x + s * 0.5, y - 2.9, z + 2],
          [x + s * 0.5, y + 2.9, z + 2],
          [x + s * 0.5, y, z - 4],
          "#f4c542",
          true
        );
        for (const [dy, dz] of [
          [-1, 0.9],
          [1.1, 0.5],
          [0, -1.3],
        ]) {
          b.prism(
            [x + s * 0.5, y + dy, z + dz],
            [x + s * 0.8, y + dy, z + dz],
            0.65,
            0.65,
            6,
            "#c8321f"
          );
        }
      }
      b.prism(
        [x, y - 3.1, z + 2.2],
        [x, y + 3.1, z + 2.2],
        0.9,
        0.9,
        6,
        "#c98638"
      );
    });
    this.table(-8, HY + 4.6, RED, WOOD);
    this.table(9, HY + 4.6, RED, WOOD);
    // (le conduit du four à bois)
    b.box([-9, -5, roof], 3.4, 3.4, 5.4, 0, "#a5553c");
    b.box([-9, -5, roof + 5.4], 4.2, 4.2, 0.8, 0, DARK);
  }

  grocer() {
    const { b, kit } = this;
    const roof = this.house("mustard", 4, "wide");
    this.front({
      wood: "#2f7a45",
      sign: "#23603a",
      word: "FRAIS",
      awning: ["#4aa35c", WHITE],
    });
    // (une pomme rouge et sa feuille)
    this.bracket(([x, y, z]) => {
      b.blob([x, y, z - 0.6], 2.7, 2.5, "#d8342f", 0.04);
      b.box([x, y, z + 1.6], 0.4, 0.4, 1.5, 0, WOOD_DARK);
      b.prism([x, y + 0.2, z + 2.2], [x, y + 2.2, z + 3], 0.7, 0.1, 4, LEAF);
    });
    // (deux étals en pente, leurs rangs de fruits)
    const fruit = [
      ["#d8342f", "#f3c22e", "#6fae3c"],
      ["#ee8432", "#7a4a9a", "#b9d25a"],
    ];
    [-9.5, 9.5].forEach((x, k) => {
      b.box([x, HY + 2.4, 0], 10.5, 3.4, 1.4, 0, WOOD);
      fruit[k].forEach((color, i) => {
        const y = HY + 1.4 + i * 1.1;
        const z = 3 - i * 0.6;
        b.box([x, y, 1.4], 10, 1, z - 1.4, 0, color);
      });
      kit.quad(
        b,
        [x - 5, HY + 4.3, 0.4],
        [x + 5, HY + 4.3, 0.4],
        [x + 5, HY + 4.3, 1.2],
        [x - 5, HY + 4.3, 1.2],
        WHITE
      );
    });
    this.roofBox(4, -3, roof, 5);
    this.roofBox(-7, 2, roof, 3.4, 1.8);
  }

  florist() {
    const { b } = this;
    const roof = this.house("blush", 5, "shutter", "#5d8f6a");
    this.front({
      wood: "#47705a",
      sign: "#355a47",
      word: "FLEURS",
      awning: ["#e98bb0", WHITE],
    });
    // (une marguerite : ses pétales roses, son cœur)
    this.bracket(([x, y, z]) => {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        b.blob(
          [x, y + Math.cos(a) * 1.9, z - 0.4 + Math.sin(a) * 1.9],
          1.15,
          1.15,
          "#ff7fb2",
          0.03
        );
      }
      b.blob([x, y, z - 0.4], 1.25, 1.25, YELLOW, 0.03);
    });
    // (les seaux de fleurs en gradins)
    const colors = [RED, YELLOW, "#ff7fb2", "#8a5cc4", ORANGE, WHITE];
    [-13, -9.7, -6.4, 6.4, 9.7, 13].forEach((x, k) => {
      const y = HY + (k % 2 ? 2.2 : 3.6);
      b.prism([x, y, 0], [x, y, 1.6], 0.8, 1.1, 6, "#8fa3ad", LEAF);
      b.blob([x, y, 2.5], 1.5, 1.1, colors[k], 0.12);
    });
    // (la jardinière du toit)
    b.box([0, 6, roof], 22, 2.6, 1.4, 0, WOOD);
    b.blob([-6, 6, roof + 2], 2.6, 1.7, LEAF, 0.15);
    b.blob([3, 6, roof + 2], 2.8, 1.9, "#6bb04f", 0.15);
  }

  books() {
    const { b } = this;
    const roof = this.house("blue", 6, "tall");
    this.front({
      wood: "#2c3f63",
      sign: "#1f2e4b",
      word: "LIVRES",
      awning: ["#2f5597", "#e9e2cf"],
    });
    // (un livre ouvert)
    this.bracket(([x, y, z]) => {
      for (const s of [-1, 1]) {
        this.kit.quad(
          b,
          [x + 1, y, z - 2.4],
          [x - 0.6, y + s * 3, z - 1.9],
          [x - 0.6, y + s * 3, z + 2.3],
          [x + 1, y, z + 1.8],
          RED,
          false,
          true
        );
        this.kit.quad(
          b,
          [x + 0.6, y, z - 2.1],
          [x - 1, y + s * 2.8, z - 1.6],
          [x - 1, y + s * 2.8, z + 2],
          [x + 0.6, y, z + 1.5],
          WHITE,
          false,
          true
        );
      }
    });
    // (les bacs à livres sur leurs tréteaux)
    const spines = [RED, YELLOW, GREEN, "#8a5cc4", BLUE, ORANGE];
    for (const x of [-9.5, 9.5]) {
      b.box([x, HY + 2.8, 0], 8, 0.8, 1.6, 0, WOOD_DARK);
      b.box([x, HY + 2.8, 1.6], 9.4, 2.6, 0.9, 0, WOOD);
      spines.forEach((color, k) => {
        b.box(
          [x - 3.7 + k * 1.5, HY + 2.8, 2.5],
          1.2,
          1.8,
          1.1 + (k % 3) * 0.25,
          0,
          color
        );
      });
    }
    this.roofBox(8, 1, roof, 4);
    b.box([-8, -4, roof], 2.6, 2.6, 4, 0, "#a5553c");
  }

  records() {
    const { b } = this;
    const roof = this.house("brick", 7, "wide");
    this.front({
      wood: "#2b2b33",
      sign: "#17171d",
      word: "VINYL",
      ink: "#ffcf4a",
      awning: [ORANGE, "#f3e2c0"],
    });
    // (un grand disque noir, son étiquette)
    this.bracket(([x, y, z]) => {
      const c = z - 0.6;
      b.prism(
        [x - 0.4, y, c],
        [x + 0.4, y, c],
        3.4,
        3.4,
        12,
        "#1b1b21",
        "#24242c"
      );
      for (const s of [-1, 1]) {
        b.prism([x, y, c], [x + s * 0.55, y, c], 1.4, 1.4, 8, ORANGE);
        b.prism([x, y, c], [x + s * 0.7, y, c], 0.4, 0.4, 5, WHITE);
      }
    });
    // (un bac de disques, une grosse enceinte)
    b.box([-9.5, HY + 2.8, 0], 7, 2.6, 2.2, 0, WOOD);
    [RED, YELLOW, BLUE, GREEN, WHITE].forEach((color, k) => {
      b.box([-12 + k * 1.25, HY + 2.8, 2.2], 0.6, 2, 1.1, 0, color);
    });
    b.box([10.5, HY + 2.4, 0], 3.6, 2.8, 5.6, 0, DARK);
    for (const [z, r] of [
      [1.8, 1.3],
      [4.2, 0.9],
    ]) {
      disc(b, [10.5, HY + 3.9, z], r, 0.3, 8, "#565a66", "#c9ccd6");
    }
    this.roofBox(-5, -3, roof, 5);
  }

  arcade() {
    const { b, kit } = this;
    const roof = this.house("night", 8, "wide");
    this.front({
      wood: "#241c3d",
      sign: "#181230",
      word: "ARCADE",
      ink: PINK,
      glass: "#8ff0ff",
    });
    // (ses filets de néon au rez-de-chaussée et sous la corniche)
    for (const [z, color] of [
      [9.3, CYAN],
      [roof - 1.9, PINK],
    ] as const) {
      kit.panel(
        b,
        HX,
        HY,
        "front",
        0,
        HX * 2 + 1,
        z,
        z + 0.5,
        color,
        true,
        0.7
      );
      kit.panel(b, HX, HY, "left", 0, HY * 2 + 1, z, z + 0.5, color, true, 0.7);
    }
    // (une bestiole de pixels sur le toit, au coin des deux rues)
    const bug = [
      "0100010",
      "0011100",
      "0110110",
      "1111111",
      "1011101",
      "0100010",
    ];
    b.box([-9, HY - 1, roof], 0.8, 0.8, 2.4, 0, IRON);
    bug.forEach((row, r) => {
      let c = 0;
      while (c < 7) {
        let n = 0;
        while (row[c + n] === "1") {
          n++;
        }
        if (n) {
          kit.glowBox(
            b,
            [-9 + (c + n / 2 - 3.5) * 1.2, HY - 1, roof + 2 + (5 - r) * 1.2],
            n * 1.2,
            1.2,
            1.2,
            "#7dff9a"
          );
        }
        c += n + 1;
      }
    });
    // (deux bornes devant la porte, leur écran allumé)
    [-9, 9].forEach((x, k) => {
      b.box([x, HY + 2.4, 0], 2.6, 2.6, 2.6, 0, k ? "#e0482f" : BLUE);
      b.box([x, HY + 1.9, 2.6], 2.6, 1.6, 3, 0, k ? "#e0482f" : BLUE);
      kit.quad(
        b,
        [x - 1, HY + 2.9, 3],
        [x + 1, HY + 2.9, 3],
        [x + 1, HY + 2.75, 4.8],
        [x - 1, HY + 2.75, 4.8],
        k ? "#8dff8a" : "#ffe04a",
        true
      );
    });
  }

  barber() {
    const { b } = this;
    const roof = this.house("blue", 9, "tall");
    this.front({
      wood: "#e8e3d8",
      sign: "#23252c",
      word: "COUPE",
      awning: ["#23252c", WHITE],
    });
    // (de grands ciseaux ouverts)
    this.bracket(([x, y, z]) => {
      for (const s of [-1, 1]) {
        b.prism(
          [x, y - s * 0.9, z - 1],
          [x, y + s * 1.6, z + 3],
          0.6,
          0.15,
          4,
          "#d7dde2"
        );
        b.prism(
          [x, y - s * 0.9, z - 1],
          [x, y - s * 1.5, z - 2.2],
          0.4,
          0.4,
          4,
          RED
        );
        for (let k = 0; k < 6; k++) {
          const a0 = (k / 6) * Math.PI * 2;
          const a1 = ((k + 1) / 6) * Math.PI * 2;
          const at = (a: number): Vec => [
            x,
            y - s * 1.7 + Math.cos(a) * 1.1,
            z - 3 + Math.sin(a) * 1.1,
          ];
          b.prism(at(a0), at(a1), 0.35, 0.35, 3, RED);
        }
      }
    });
    // (le poteau rayé du barbier, un banc)
    for (let k = 0; k < 6; k++) {
      const z = 0.9 + k * 0.85;
      b.prism(
        [3.6, HY + 1.6, z],
        [3.6, HY + 1.6, z + 0.85],
        0.7,
        0.7,
        6,
        [RED, WHITE, BLUE][k % 3]
      );
    }
    b.prism([3.6, HY + 1.6, 0], [3.6, HY + 1.6, 0.9], 0.95, 0.95, 6, "#c9ced4");
    b.blob([3.6, HY + 1.6, 6.5], 0.9, 0.9, "#fff0c0", 0.02, true);
    b.box([-9, HY + 3, 0.9], 7, 1.5, 0.5, 0, WOOD);
    b.box([-9, HY + 2.3, 1.4], 7, 0.3, 1.6, 0, WOOD);
    this.roofBox(5, 2, roof, 4.4);
    this.roofBox(-8, -4, roof, 3);
  }

  pharmacy() {
    const { b, kit } = this;
    const roof = this.house("cream", 10, "wide");
    this.front({
      wood: "#eef4ee",
      sign: "#178a4e",
      word: "PHARMACIE",
      dot: 0.5,
      glass: "#eafff2",
    });
    // (la croix verte lumineuse au coin, une autre sur la façade)
    this.bracket(([x, y, z]) => {
      kit.glowBox(b, [x, y, z - 3.4], 0.9, 1.9, 5.8, "#3dff8c");
      kit.glowBox(b, [x, y, z - 1.45], 1, 5.8, 1.9, "#3dff8c");
    });
    b.box([-9.5, HY + 2.8, 0], 5, 2.2, 1.8, 0, CONCRETE);
    b.blob([-9.5, HY + 2.8, 2.6], 2.1, 1.4, LEAF, 0.15);
    b.box([9, HY + 2.4, 0], 2.4, 0.5, 3.4, 0, "#178a4e");
    this.roofBox(0, -3, roof, 5);
  }

  laundry() {
    const { b, kit } = this;
    const roof = this.house("blush", 11, "wide");
    this.front({
      wood: "#e6eef2",
      sign: "#2a8fbf",
      word: "LAVERIE",
      glass: "#dff6ff",
    });
    // (les machines derrière la vitrine : leurs hublots)
    for (const x of [-13, -9.8, -6.6, 6.6, 9.8, 13]) {
      kit.panel(b, HX, HY, "front", x, 2.8, 1.2, 4.4, "#f6fafb", false, 0.55);
      disc(b, [x, HY + 0.7, 2.7], 1, 0.2, 7, "#3a6f8f", "#4fb4dc");
    }
    // (une machine pendue à la potence, ses bulles)
    this.bracket(([x, y, z]) => {
      b.box([x, y, z - 3.4], 3.2, 4.8, 5.6, 0, WHITE);
      for (const s of [-1, 1]) {
        b.prism(
          [x + s * 1.6, y, z - 0.9],
          [x + s * 1.8, y, z - 0.9],
          1.6,
          1.6,
          8,
          "#2a8fbf",
          "#7fd8f4"
        );
      }
      kit.quad(
        b,
        [x - 1.65, y - 2, z + 1.2],
        [x - 1.65, y + 2, z + 1.2],
        [x - 1.65, y + 2, z + 1.8],
        [x - 1.65, y - 2, z + 1.8],
        "#2a8fbf"
      );
      b.blob([x, y + 2.6, z + 3], 0.8, 0.8, "#dff6ff", 0.02);
      b.blob([x, y + 1.2, z + 3.6], 0.5, 0.5, "#dff6ff", 0.02);
    });
    // (un fil à linge sur le toit)
    for (const x of [-11, 11]) {
      b.box([x, 3, roof], 0.5, 0.5, 6, 0, IRON);
    }
    b.box([0, 3, roof + 5.6], 22, 0.2, 0.2, 0, IRON);
    [RED, WHITE, BLUE, YELLOW, WHITE].forEach((color, k) => {
      kit.quad(
        b,
        [-9.4 + k * 4, 3, roof + 2.6 + (k % 2)],
        [-6.4 + k * 4, 3, roof + 2.6 + (k % 2)],
        [-6.4 + k * 4, 3, roof + 5.6],
        [-9.4 + k * 4, 3, roof + 5.6],
        color,
        false,
        true
      );
    });
    b.prism(
      [9.5, HY + 2.8, 0],
      [9.5, HY + 2.8, 2],
      1.2,
      1.6,
      7,
      "#cfa86a",
      WHITE
    );
  }

  toys() {
    const { b } = this;
    const roof = this.house("mustard", 12, "shutter", "#3f7fc4");
    this.front({
      wood: "#c93d3a",
      sign: "#2f6fc0",
      word: "JOUETS",
      awning: [YELLOW, "#e04a3a"],
    });
    // (une tête d'ourson)
    this.bracket(([x, y, z]) => {
      const c = z - 0.8;
      b.blob([x, y, c], 2.6, 2.5, "#b9783f", 0.03);
      for (const s of [-1, 1]) {
        b.blob([x, y + s * 2, c + 2.1], 1, 1, "#b9783f", 0.03);
        b.blob([x + s * 2.1, y, c - 0.6], 1.1, 1, "#ecc793", 0.03);
        b.blob([x + s * 3, y, c - 0.2], 0.45, 0.45, DARK, 0.03);
      }
    });
    // (des cubes empilés, un ballon)
    const cubes: [number, number, number, string][] = [
      [-11, 3, 0, RED],
      [-8.2, 3, 0, BLUE],
      [-9.6, 3, 2.4, YELLOW],
      [-9.8, 3, 4.8, GREEN],
    ];
    for (const [x, y, z, color] of cubes) {
      b.box([x, HY + y, z], 2.4, 2.4, 2.4, z * 0.1, color);
    }
    b.blob([9, HY + 3, 1.5], 1.5, 1.5, "#ff7fb2", 0.02);
    b.blob([11.8, HY + 2.4, 1], 1, 1, CYAN, 0.02);
    // (des guirlandes de fanions sous la corniche)
    for (let k = 0; k < 9; k++) {
      const x = -14.6 + k * 3.65;
      b.tri(
        [x - 1.2, HY + 0.9, roof - 1.6],
        [x + 1.2, HY + 0.9, roof - 1.6],
        [x, HY + 0.9, roof - 3.6],
        [RED, YELLOW, BLUE, GREEN][k % 4],
        true
      );
    }
    this.roofBox(6, -3, roof, 4);
  }

  karts() {
    const { b, kit } = this;
    const roof = this.house("blue", 13, "wide");
    this.front({
      wood: "#20222a",
      sign: RED,
      word: "KARTS",
      ink: WHITE,
    });
    // (un bandeau à damier sous la corniche)
    for (let k = 0; k < 18; k++) {
      for (let r = 0; r < 2; r++) {
        if ((k + r) % 2) {
          const u = -HX + 0.95 + k * 1.89;
          kit.panel(
            b,
            HX,
            HY,
            "front",
            u,
            1.89,
            roof - 3.1 + r * 0.8,
            roof - 2.3 + r * 0.8,
            DARK,
            false,
            0.35
          );
        }
      }
    }
    // (une roue et sa jante, le drapeau à damier au-dessus)
    this.bracket(([x, y, z]) => {
      const c = z - 0.9;
      b.prism([x - 1.1, y, c], [x + 1.1, y, c], 3, 3, 10, TYRE);
      for (const s of [-1, 1]) {
        b.prism([x, y, c], [x + s * 1.25, y, c], 1.7, 1.7, 8, RED, YELLOW);
      }
    });
    // (un kart en vitrine sur le trottoir, une pile de pneus)
    const y = HY + 3.4;
    b.box([-8.5, y, 0.5], 7, 2.4, 0.7, 0, RED);
    b.box([-6, y, 1.2], 2.6, 1.8, 0.7, 0, YELLOW);
    b.box([-9.8, y, 1.2], 0.8, 2, 2, 0, DARK);
    for (const dx of [-3, 3]) {
      for (const dy of [-1.7, 1.7]) {
        b.prism(
          [-8.5 + dx, y + dy - 0.4, 0.8],
          [-8.5 + dx, y + dy + 0.4, 0.8],
          0.85,
          0.85,
          7,
          TYRE
        );
      }
    }
    for (let k = 0; k < 3; k++) {
      b.prism(
        [10.5, y - 0.4, k * 1.15],
        [10.5, y - 0.4, k * 1.15 + 1.05],
        1.7,
        1.7,
        8,
        k === 1 ? RED : TYRE,
        "#3b3d45"
      );
    }
    this.roofBox(3, -3, roof, 5);
  }

  /** Le cinéma : son hall, sa marquise bordée d'ampoules, ses affiches, son étoile */
  cinema() {
    const { b, kit } = this;
    const [hx, hy] = CITY.cinema;
    b.box([0, 0, FOOT], hx * 2, hy * 2, 24 - FOOT, 0, "#b23a48");
    b.box([0, 0, 24], hx * 2 + 1, hy * 2 + 1, 1.4, 0, "#f2d9a0");
    b.box([0, hy - 4, 25.4], 24, 8, 7, 0, "#b23a48");
    b.box([0, hy - 4, 32.4], 25, 9, 1.2, 0, "#f2d9a0");
    kit.quad(
      b,
      [-hx + 1, -hy + 1, 25.45],
      [hx - 1, -hy + 1, 25.45],
      [hx - 1, hy - 1, 25.45],
      [-hx + 1, hy - 1, 25.45],
      ROOF_DARK
    );
    // (les pilastres dorés, le hall vitré, les quatre affiches)
    for (const x of [-27, -16.5, 16.5, 27]) {
      kit.panel(b, hx, hy, "front", x, 1.4, 0, 24, "#f2d9a0", false, 0.4);
    }
    kit.panel(b, hx, hy, "front", 0, 31, 0, 8, "#5a1f2b", false, 0.3);
    for (const x of [-10, -3.4, 3.4, 10]) {
      kit.panel(b, hx, hy, "front", x, 5.4, 0, 6.6, VITRINE, true, 0.45);
    }
    const posters = [
      [BLUE, YELLOW],
      [ORANGE, DARK],
    ];
    [-21.8, 21.8].forEach((x, k) => {
      kit.panel(b, hx, hy, "front", x, 7, 1.4, 9.6, "#f2d9a0", false, 0.35);
      kit.panel(b, hx, hy, "front", x, 6, 2, 9, posters[k][0], true, 0.5);
      kit.panel(b, hx, hy, "front", x, 3, 3.4, 6.4, posters[k][1], false, 0.6);
      kit.panel(b, hx, hy, "front", x, 6, 14, 20, WINDOW, false, 0.3);
    });
    // (la marquise : son caisson blanc allumé, ses ampoules, son mot)
    b.box([0, hy + 3, 9.4], 34, 7, 1, 0, "#7f2432");
    kit.glowBox(b, [0, hy + 3, 10.4], 33, 6.4, 5.4, "#fff2c8");
    b.box([0, hy + 3, 15.8], 34, 7, 1, 0, "#7f2432");
    this.word("CINEMA", 0, hy + 6.4, 11, 0.86, "#a01f30", false);
    for (let k = 0; k < 12; k++) {
      const x = -16.5 + k * 3;
      for (const z of [9.6, 16]) {
        kit.quad(
          b,
          [x - 0.45, hy + 6.6, z],
          [x + 0.45, hy + 6.6, z],
          [x + 0.45, hy + 6.6, z + 0.7],
          [x - 0.45, hy + 6.6, z + 0.7],
          "#ffd95a",
          true
        );
      }
    }
    // (l'étoile dorée au sommet, sur ses deux faces)
    const star = Array.from({ length: 10 }, (_, k): [number, number] => {
      const a = Math.PI / 2 + (k / 10) * Math.PI * 2;
      const r = k % 2 ? 2.2 : 5;
      return [Math.cos(a) * r, 22 + 0 + Math.sin(a) * r];
    });
    star.forEach(([x, z], k) => {
      const [x1, z1] = star[(k + 1) % 10];
      for (const y of [hy + 0.6, hy + 1.6]) {
        b.tri([0, y, 22], [x, y, z], [x1, y, z1], YELLOW, true, true);
      }
    });
    for (const u of [-6, 6]) {
      kit.panel(b, hx, hy, "left", u, 5, 12, 18, WINDOW, false, 0.3);
      kit.panel(b, hx, hy, "right", u, 5, 12, 18, WINDOW, false, 0.3);
    }
    this.roofBox(-18, -4, 25.4, 6, 3);
    this.roofBox(16, -5, 25.4, 5, 2.4);
  }

  /** Le garage et sa station de lavage : l'atelier au fond, le tunnel de lavage à côté */
  garage() {
    const { b, kit } = this;
    const at = CITY.lot;
    // (l'atelier : deux portes levées, un pont, le bandeau)
    b.box([-9, -17, FOOT], 38, 22, 13 - FOOT, 0, "#e7e2d4");
    b.box([-9, -17, 13], 39, 23, 1.4, 0, "#2f6fc0");
    b.box([-9, -5.6, 9.4], 38, 1, 3.6, 0, "#2f6fc0");
    this.word("GARAGE", -9, -5, 9.9, 0.52, WHITE);
    for (const x of [-20, -6]) {
      kit.quad(
        b,
        [x - 5.4, -5.8, 0],
        [x + 5.4, -5.8, 0],
        [x + 5.4, -5.8, 8.4],
        [x - 5.4, -5.8, 8.4],
        "#3b4048"
      );
      kit.quad(
        b,
        [x - 5.4, -5.7, 6.6],
        [x + 5.4, -5.7, 6.6],
        [x + 5.4, -5.7, 8.4],
        [x - 5.4, -5.7, 8.4],
        ORANGE
      );
      kit.quad(
        b,
        [x - 4, -5.65, 1.6],
        [x + 4, -5.65, 1.6],
        [x + 4, -5.65, 5.4],
        [x - 4, -5.65, 5.4],
        "#ffd98a",
        true
      );
    }
    kit.quad(
      b,
      [2.6, -5.7, 0],
      [6.6, -5.7, 0],
      [6.6, -5.7, 5.2],
      [2.6, -5.7, 5.2],
      WINDOW
    );
    kit.quad(
      b,
      [-26, -28.2, 4],
      [8, -28.2, 4],
      [8, -28.2, 8],
      [-26, -28.2, 8],
      WINDOW
    );
    // (le tunnel de lavage : ses montants, son toit rayé, ses rouleaux bleus)
    for (const x of [13, 26]) {
      b.box([x, -12, FOOT], 1.4, 30, 10 - FOOT, 0, "#dfeaf0");
    }
    for (let k = 0; k < 5; k++) {
      b.box(
        [19.5, -24 + k * 6, 10],
        15.6,
        6,
        1.6,
        0,
        k % 2 ? WHITE : "#35b4e0"
      );
    }
    for (const y of [-20, -10, 0]) {
      for (const x of [15.6, 23.4]) {
        b.prism(
          [x, y, 0.4],
          [x, y, 9],
          1.5,
          1.5,
          7,
          y === -10 ? RED : "#2f8fe0"
        );
      }
    }
    b.box([19.5, 3.4, 11.6], 15, 1, 4, 0, "#1f7fb0");
    this.word("LAVAGE", 19.5, 4, 12.2, 0.52, WHITE);
    // (sur le terre-plein : une voiture sur le pont, des pneus, un totem à clé)
    for (const [x, y, n] of [
      [-25, 4, 3],
      [-21.4, 5, 2],
    ]) {
      for (let k = 0; k < n; k++) {
        b.prism(
          [x, y, k * 1.2],
          [x, y, k * 1.2 + 1.1],
          1.7,
          1.7,
          8,
          TYRE,
          "#3b3d45"
        );
      }
    }
    b.box([-at + 2, at - 3, 0], 1, 1, 16, 0, IRON);
    b.box([-at + 2, at - 3, 14], 1.6, 8, 6, 0, ORANGE);
    for (const s of [-1, 1]) {
      const x = -at + 2 + s * 1;
      b.prism([x, at - 5.4, 15.4], [x, at - 1.4, 18.4], 0.6, 0.6, 4, WHITE);
      b.prism(
        [x - 0.3, at - 1.2, 18.4],
        [x + 0.3, at - 1.2, 18.4],
        1.2,
        1.2,
        6,
        WHITE
      );
    }
  }

  /** La station-service : son auvent lumineux, ses pompes, sa boutique, son totem */
  station() {
    const { b, kit } = this;
    const at = CITY.lot;
    b.box([0, -20, FOOT], 44, 15, 10 - FOOT, 0, "#f1ede2");
    b.box([0, -20, 10], 45, 16, 1.4, 0, RED);
    for (const x of [-14, 0, 14]) {
      kit.quad(
        b,
        [x - 5.6, -12.3, 1],
        [x + 5.6, -12.3, 1],
        [x + 5.6, -12.3, 7],
        [x - 5.6, -12.3, 7],
        VITRINE,
        true
      );
    }
    // (l'auvent : ses deux poteaux, son bandeau rouge et jaune, son plafond allumé)
    for (const x of [-13, 13]) {
      b.box([x, 6, FOOT], 1.8, 1.8, 13 - FOOT, 0, "#d9dde0");
      b.box([x, 6, 0], 4, 12, 0.9, 0, CONCRETE);
      for (const y of [2.4, 9.6]) {
        b.box([x, y, 0.9], 2.4, 1.8, 4.6, 0, y > 5 ? RED : YELLOW);
        for (const s of [-1, 1]) {
          kit.quad(
            b,
            [x + s * 1.25, y - 0.6, 3.4],
            [x + s * 1.25, y + 0.6, 3.4],
            [x + s * 1.25, y + 0.6, 4.8],
            [x + s * 1.25, y - 0.6, 4.8],
            "#d9f6ff",
            true
          );
        }
      }
    }
    b.box([0, 6, 13], 44, 26, 3.4, 0, RED);
    b.box([0, 6, 16.4], 44.6, 26.6, 0.7, 0, WHITE);
    kit.quad(
      b,
      [-20, -5, 12.95],
      [20, -5, 12.95],
      [20, 17, 12.95],
      [-20, 17, 12.95],
      "#fff6d8",
      true
    );
    // (le totem au coin : une goutte, son mot)
    b.box([-at + 2, at - 4, 0], 1.6, 7, 19, 0, RED);
    b.box([-at + 2, at - 4, 19], 2, 7.4, 1, 0, YELLOW);
    for (const s of [-1, 1]) {
      const x = -at + 2 + s * 0.95;
      kit.quad(
        b,
        [x, at - 6.6, 2],
        [x, at - 1.4, 2],
        [x, at - 1.4, 10],
        [x, at - 6.6, 10],
        "#fff6d8",
        true
      );
      for (let k = 0; k < 3; k++) {
        kit.quad(
          b,
          [x + s * 0.1, at - 5.8, 3 + k * 2.4],
          [x + s * 0.1, at - 2.2, 3 + k * 2.4],
          [x + s * 0.1, at - 2.2, 4.2 + k * 2.4],
          [x + s * 0.1, at - 5.8, 4.2 + k * 2.4],
          DARK
        );
      }
      b.tri(
        [x, at - 5.6, 13.6],
        [x, at - 2.4, 13.6],
        [x, at - 4, 18],
        YELLOW,
        true,
        true
      );
      b.tri(
        [x, at - 5.6, 13.6],
        [x, at - 2.4, 13.6],
        [x, at - 4, 12],
        YELLOW,
        true,
        true
      );
    }
    this.word("ESSENCE", 0, 19.2, 13.5, 0.46, WHITE);
    this.roofBox(-12, -20, 11.4, 5);
  }

  // ---- Les immeubles ----

  /** Un immeuble de brique de cinq étages : son perron, son échelle de secours, sa citerne */
  walkup() {
    const { b, kit } = this;
    const floors = 5;
    const top = GROUND + 0.8 + floors * FLOOR;
    this.walls("#a24a37", "#e3cfae", top);
    this.windows("#e3cfae", floors, 3);
    this.homeFront("#8a3d2d", "#3f5f4a");
    // (l'échelle de secours sur la façade)
    for (let f = 0; f < floors; f++) {
      const z = GROUND + 0.4 + f * FLOOR;
      b.box([6.2, HY + 1.4, z], 9, 2.6, 0.35, 0, IRON);
      kit.quad(
        b,
        [1.7, HY + 2.7, z + 1.5],
        [10.7, HY + 2.7, z + 1.5],
        [10.7, HY + 2.7, z + 1.9],
        [1.7, HY + 2.7, z + 1.9],
        IRON,
        false,
        true
      );
      if (f > 0) {
        const s = f % 2 ? 1 : -1;
        b.prism(
          [6.2 - s * 3.6, HY + 1.8, z - FLOOR],
          [6.2 + s * 3.6, HY + 1.8, z],
          0.3,
          0.3,
          3,
          IRON
        );
      }
    }
    this.tank(-7, -3, top + 1.4, 1.2);
    this.roofBox(8, -4, top + 1.4, 4.4, 3.4, "#8a3d2d");
  }

  /** Le rez-de-chaussée d'un immeuble d'habitation : son soubassement, sa porte, deux fenêtres */
  private homeFront(base: string, door: string) {
    const { b, kit } = this;
    for (const side of ["front", "left"] as const) {
      const span = side === "front" ? HX : HY;
      kit.panel(
        b,
        HX,
        HY,
        side,
        0,
        span * 2 + 0.5,
        FOOT,
        8.6,
        base,
        false,
        0.26
      );
    }
    kit.panel(b, HX, HY, "front", -2, 5, 0, 6.6, WHITE, false, 0.36);
    kit.panel(b, HX, HY, "front", -2, 3.6, 0, 5.6, door, false, 0.46);
    b.box([-2, HY + 1.4, 6.6], 6.4, 2.8, 0.6, 0, WHITE);
    b.box([-2, HY + 1, 0], 5.4, 2, 0.6, 0, CONCRETE);
    [-11.5, 6, 12.5].forEach((u, k) => {
      kit.panel(b, HX, HY, "front", u, 4, 1.6, 6.6, WHITE, false, 0.36);
      kit.lampPanel(b, k + 1, HX, HY, "front", u, 3, 2, 6.2, WINDOW, 0.46);
    });
    [-5.5, 5.5].forEach((u, k) => {
      kit.panel(b, HX, HY, "left", u, 4.6, 1.6, 6.6, WHITE, false, 0.36);
      kit.lampPanel(b, k + 5, HX, HY, "left", u, 3.6, 2, 6.2, WINDOW, 0.46);
    });
  }

  /** Un immeuble pastel de quatre étages : ses balcons fleuris, sa terrasse sur le toit */
  balcony() {
    const { b, kit } = this;
    const floors = 4;
    const top = GROUND + 0.8 + floors * FLOOR;
    this.walls("#8fbfae", "#f4f1e4", top);
    this.windows("#f4f1e4", floors, 6, "wide");
    this.homeFront("#6fa392", "#c0503c");
    for (let f = 0; f < floors; f++) {
      const z = GROUND + 0.5 + f * FLOOR;
      for (const x of f % 2 ? [-11, 3.7] : [-3.7, 11]) {
        b.box([x, HY + 1.3, z], 7, 2.6, 0.5, 0, WHITE);
        kit.quad(
          b,
          [x - 3.5, HY + 2.6, z],
          [x + 3.5, HY + 2.6, z],
          [x + 3.5, HY + 2.6, z + 2],
          [x - 3.5, HY + 2.6, z + 2],
          f % 2 ? "#f0b25a" : "#e58a6a",
          false,
          true
        );
        b.box([x - 1.6, HY + 2.9, z + 1.6], 3, 0.9, 1, 0, LEAF);
      }
    }
    const roof = top + 1.4;
    // (la terrasse : une pergola, des plantes)
    for (const [x, y] of [
      [-12, -5],
      [-3, -5],
      [-12, 4],
      [-3, 4],
    ]) {
      b.box([x, y, roof], 0.6, 0.6, 5, 0, WOOD);
    }
    for (let k = 0; k < 4; k++) {
      b.box([-7.5, -5 + k * 3, roof + 5], 11, 0.7, 0.5, 0, WOOD);
    }
    b.blob([7, 5, roof + 1.4], 2.6, 2, LEAF, 0.15);
    b.blob([11, 1, roof + 1.2], 2.2, 1.7, "#6bb04f", 0.15);
    this.roofBox(8, -6, roof, 4.4, 3.2, "#d9d5c6");
  }

  /** Des bureaux de sept étages : verre et béton clair, un jardin sur le toit */
  office() {
    const { b, kit } = this;
    const floors = 7;
    const top = GROUND + 0.8 + floors * FLOOR;
    this.walls("#5f93ab", "#e6ebec", top);
    for (let f = 0; f < floors; f++) {
      const z = GROUND + 0.6 + f * FLOOR;
      for (const side of ["front", "left", "back", "right"] as const) {
        const span = side === "front" || side === "back" ? HX : HY;
        kit.panel(
          b,
          HX,
          HY,
          side,
          0,
          span * 2 + 0.4,
          z - 0.8,
          z + 0.8,
          "#e6ebec",
          false,
          0.2
        );
      }
      [-11.5, -1, 9].forEach((u, k) => {
        kit.lampPanel(
          b,
          f * 4 + k,
          HX,
          HY,
          "front",
          u + (f % 2) * 2.5,
          4.6,
          z + 1.2,
          z + 4.6,
          "#4a7d96",
          0.18
        );
      });
      kit.lampPanel(
        b,
        f * 4 + 3,
        HX,
        HY,
        "left",
        (f % 3) * 5 - 5,
        4.6,
        z + 1.2,
        z + 4.6,
        "#4a7d96",
        0.18
      );
    }
    for (const x of [-17, -8.5, 0, 8.5, 17]) {
      kit.panel(
        b,
        HX,
        HY,
        "front",
        x,
        0.9,
        GROUND,
        top,
        "#e6ebec",
        false,
        0.35
      );
    }
    // (le hall vitré, son auvent)
    kit.panel(b, HX, HY, "front", 0, 32, 0, 7.6, "#3a4650", false, 0.26);
    kit.panel(b, HX, HY, "front", 0, 20, 0, 6.6, VITRINE, true, 0.4);
    kit.panel(b, HX, HY, "left", 0, 20, 0, 7.6, "#3a4650", false, 0.26);
    b.box([0, HY + 2, 7.6], 16, 4, 0.7, 0, WHITE);
    const roof = top + 1.4;
    b.box([-5, 0, roof], 20, 16, 0.8, 0, "#6fae4a");
    b.blob([-10, 3, roof + 2.4], 3, 2.4, LEAF, 0.15);
    b.blob([-2, -3, roof + 2.2], 2.6, 2.2, "#7fc05a", 0.15);
    b.box([11, -4, roof], 7, 9, 3.6, 0, "#c3cace");
    b.box([11, 5, roof], 0.5, 0.5, 9, 0, IRON);
    kit.glowBox(b, [11, 5, roof + 9], 0.9, 0.9, 0.9, "#ff5a48");
  }

  /** Une tour claire de onze étages, son retrait, ses terrasses, son antenne */
  midrise() {
    const { b, kit } = this;
    const floors = 8;
    const top = GROUND + 0.8 + floors * FLOOR;
    this.walls("#d8c7a4", "#f3e8cd", top);
    for (let f = 0; f < floors; f++) {
      const z = GROUND + 1.2 + f * FLOOR;
      for (const side of ["back", "right"] as const) {
        kit.panel(
          b,
          HX,
          HY,
          side,
          0,
          side === "back" ? 28 : 16,
          z,
          z + 3.4,
          WINDOW,
          false,
          0.14
        );
      }
      kit.panel(b, HX, HY, "front", 0, 30, z, z + 3.4, WINDOW, false, 0.14);
      kit.panel(b, HX, HY, "left", 0, 18, z, z + 3.4, WINDOW, false, 0.14);
      [-10, 0, 10].forEach((u, k) => {
        kit.lampPanel(
          b,
          f * 3 + k,
          HX,
          HY,
          "front",
          u + (f % 2) * 3 - 1.5,
          3.4,
          z,
          z + 3.4,
          WINDOW,
          0.2
        );
      });
      kit.lampPanel(
        b,
        f * 3 + 9,
        HX,
        HY,
        "left",
        (f % 3) * 5 - 5,
        3.4,
        z,
        z + 3.4,
        WINDOW,
        0.2
      );
    }
    for (const x of [-15.6, -9.4, -3.1, 3.1, 9.4, 15.6]) {
      kit.panel(
        b,
        HX,
        HY,
        "front",
        x,
        1.8,
        GROUND,
        top,
        "#e6d6b4",
        false,
        0.42
      );
    }
    for (const u of [-9.6, -3.2, 3.2, 9.6]) {
      kit.panel(b, HX, HY, "left", u, 1.8, GROUND, top, "#e6d6b4", false, 0.42);
    }
    this.homeFront("#a08d6b", "#5c3f2a");
    // (le retrait de deux étages, ses terrasses plantées)
    const up = top + 1.4;
    b.box([0, 0, up], 22, 14, FLOOR * 2, 0, "#e2d2b0");
    for (const z of [up + 1.4, up + 1.4 + FLOOR]) {
      for (const side of ["front", "left", "back", "right"] as const) {
        kit.panel(
          b,
          11,
          7,
          side,
          0,
          side === "front" || side === "back" ? 18 : 10,
          z,
          z + 3.2,
          WINDOW,
          false,
          0.14
        );
      }
      kit.lampPanel(
        b,
        Math.round(z),
        11,
        7,
        "front",
        3,
        5,
        z,
        z + 3.2,
        WINDOW,
        0.2
      );
    }
    const roof = up + FLOOR * 2;
    b.box([0, 0, roof], 23, 15, 1.2, 0, "#f3e8cd");
    b.box([-14, 6, up], 3, 6, 1.8, 0, LEAF);
    b.box([14, 6, up], 3, 6, 1.8, 0, LEAF);
    this.tank(4, 0, roof + 1.2);
    b.box([-6, 0, roof + 1.2], 0.6, 0.6, 12, 0, IRON);
    kit.glowBox(b, [-6, 0, roof + 13.2], 1, 1, 1, "#ff5a48");
  }

  /** Deux maisons de faubourg mitoyennes : pignons, jardinets, clôtures blanches */
  rowhouse() {
    const { b, kit } = this;
    const walls = ["#e9c58a", "#9fb9cf"];
    const roofs = ["#b0523c", "#5f6f80"];
    [-8.5, 8.5].forEach((x, k) => {
      const eave = 13;
      const ridge = 20.5;
      b.box([x, -2, FOOT], 16.4, 17, eave - FOOT, 0, walls[k]);
      // (le toit à deux pans, le pignon sur la rue)
      for (const y of [6.5, -10.5]) {
        b.tri(
          [x - 8.2, y, eave],
          [x + 8.2, y, eave],
          [x, y, ridge - 0.6],
          walls[k],
          true
        );
      }
      for (const s of [-1, 1]) {
        kit.quad(
          b,
          [x + s * 9, -11.4, eave - 0.9],
          [x + s * 9, 7.6, eave - 0.9],
          [x, 7.6, ridge],
          [x, -11.4, ridge],
          roofs[k],
          false,
          true
        );
      }
      b.box([x + 3.6, -5, 15], 2.2, 2.2, 6.4, 0, "#a5553c");
      // (la porte et son auvent, les fenêtres et leurs volets)
      const quad = (
        u: number,
        w: number,
        z0: number,
        z1: number,
        color: string,
        y: number
      ) =>
        kit.quad(
          b,
          [x + u - w / 2, y, z0],
          [x + u + w / 2, y, z0],
          [x + u + w / 2, y, z1],
          [x + u - w / 2, y, z1],
          color
        );
      quad(-4, 3.6, 0, 5.4, k ? "#c0503c" : "#2f6a5a", 6.75);
      b.box([x - 4, 7.8, 5.6], 5, 2.6, 0.5, 0, roofs[k]);
      for (const [u, z] of [
        [3.4, 1.6],
        [-3.8, 8.6],
        [3.8, 8.6],
      ]) {
        quad(u, 4.8, z - 0.4, z + 4, WHITE, 6.66);
        kit.lampPanel(
          b,
          k * 3 + Math.round(z + u),
          100,
          6.5,
          "front",
          x + u,
          3.4,
          z,
          z + 3.6,
          WINDOW,
          0.3
        );
      }
      quad(0, 2.6, 14.6, 17, WHITE, 6.66);
      // (la haie, la clôture et le portillon du jardinet)
      b.box([x + 3, 9.8, 0], 10, 1.4, 2, 0, LEAF);
      b.box([x - 6.4, 9.8, 0], 2.6, 0.4, 1.9, 0, WHITE);
    });
    for (const u of [-6.5, 2]) {
      kit.quad(
        b,
        [-16.9, u - 1.7, 8.6],
        [-16.9, u + 1.7, 8.6],
        [-16.9, u + 1.7, 12],
        [-16.9, u - 1.7, 12],
        WINDOW
      );
      kit.quad(
        b,
        [-16.9, u - 1.7, 2],
        [-16.9, u + 1.7, 2],
        [-16.9, u + 1.7, 6],
        [-16.9, u - 1.7, 6],
        WINDOW
      );
    }
  }

  /** Un atelier du port devenu loft : toit en dents de scie, verrières, fresque au pignon */
  loft(cat = false) {
    const { b, kit } = this;
    const top = 19;
    const wall = cat ? "#6f7f8c" : "#7d4a44";
    b.box([0, 0, FOOT], HX * 2, HY * 2, top - FOOT, 0, wall);
    b.box([0, 0, top], HX * 2 + 0.8, HY * 2 + 0.8, 1, 0, "#4a3a40");
    // (les sheds : un pan de zinc, un pan vitré allumé)
    for (let k = 0; k < 3; k++) {
      const x0 = -HX + k * 11.33;
      const x1 = x0 + 11.33;
      kit.quad(
        b,
        [x0, -HY, top + 1],
        [x0, HY, top + 1],
        [x0 + 3, HY, top + 6.4],
        [x0 + 3, -HY, top + 6.4],
        "#a9dfe8",
        true,
        true
      );
      kit.quad(
        b,
        [x0 + 3, -HY, top + 6.4],
        [x0 + 3, HY, top + 6.4],
        [x1, HY, top + 1],
        [x1, -HY, top + 1],
        "#5d6a78",
        false,
        true
      );
      for (const y of [-HY, HY]) {
        b.tri(
          [x0, y, top + 1],
          [x1, y, top + 1],
          [x0 + 3, y, top + 6.4],
          wall,
          true
        );
      }
    }
    // (les grandes verrières à croisillons)
    for (const z of [1.4, 10.6]) {
      [-11, 0, 11].forEach((u, k) => {
        if (z < 2 && k === 1) {
          return;
        }
        kit.panel(
          b,
          HX,
          HY,
          "front",
          u,
          8.6,
          z - 0.4,
          z + 6.8,
          "#2f2a30",
          false,
          0.2
        );
        for (const du of [-2.1, 2.1]) {
          kit.lampPanel(
            b,
            k * 2 + Math.round(z) + (du > 0 ? 1 : 0),
            HX,
            HY,
            "front",
            u + du,
            3.6,
            z,
            z + 6.4,
            "#4f6f80",
            0.3
          );
        }
      });
    }
    kit.panel(
      b,
      HX,
      HY,
      "front",
      0,
      7.4,
      0,
      7.4,
      cat ? "#c0503c" : "#e0a02c",
      false,
      0.3
    );
    kit.panel(
      b,
      HX,
      HY,
      "front",
      0,
      0.5,
      0,
      7.4,
      cat ? "#7f3226" : "#a87418",
      false,
      0.4
    );
    kit.panel(
      b,
      HX,
      HY,
      "front",
      0,
      HX * 2 + 1,
      9,
      9.5,
      cat ? PINK : CYAN,
      true,
      0.5
    );
    // (la fresque du pignon : un soleil, une vague, un éclair ; ou un chat)
    const x = -HX - 0.3;
    const flat = (points: [number, number][], color: string, out: number) => {
      for (let i = 1; i + 1 < points.length; i++) {
        b.tri(
          [x - out, ...points[0]],
          [x - out, ...points[i]],
          [x - out, ...points[i + 1]],
          color,
          true
        );
      }
    };
    const circle = (y: number, z: number, r: number, n: number) =>
      Array.from({ length: n }, (_, k): [number, number] => {
        const a = (k / n) * Math.PI * 2;
        return [y + Math.cos(a) * r, z + Math.sin(a) * r];
      });
    if (cat) {
      // (un grand chat orange qui guette, la lune derrière lui)
      flat(
        [
          [-10.4, 0.6],
          [10.4, 0.6],
          [10.4, 18.4],
          [-10.4, 18.4],
        ],
        "#2f7f86",
        0
      );
      flat(circle(-6, 14.4, 2.8, 10), "#fff0b8", 0.08);
      flat(
        [
          [-7.5, 0.6],
          [7.5, 0.6],
          [6.4, 7],
          [-6.4, 7],
        ],
        "#ee8432",
        0.08
      );
      flat(circle(1, 9, 5.4, 12), "#ee8432", 0.16);
      for (const s of [-1, 1]) {
        flat(
          [
            [1 + s * 5.2, 9.6],
            [1 + s * 1.2, 13.6],
            [1 + s * 5, 17],
          ],
          "#ee8432",
          0.16
        );
        flat(circle(1 + s * 2.2, 9.8, 1.3, 8), "#d9ff6a", 0.24);
        flat(
          [
            [1 + s * 2.2 - 0.35, 9.8],
            [1 + s * 2.2, 8.7],
            [1 + s * 2.2 + 0.35, 9.8],
            [1 + s * 2.2, 10.9],
          ],
          DARK,
          0.32
        );
      }
      flat(
        [
          [0.2, 7.8],
          [1.8, 7.8],
          [1, 6.8],
        ],
        "#ff9fb8",
        0.24
      );
    } else {
      flat(
        [
          [-10.4, 0.6],
          [10.4, 0.6],
          [10.4, 18.4],
          [-10.4, 18.4],
        ],
        "#24406e",
        0
      );
      flat(circle(3.4, 11.6, 5, 12), "#ff8a4a", 0.08);
      flat(
        [
          [-10.4, 0.6],
          [10.4, 0.6],
          [10.4, 6],
          [4, 8.4],
          [-3, 5.2],
          [-10.4, 9.4],
        ],
        "#ff5f9c",
        0.16
      );
      flat(
        [
          [-10.4, 0.6],
          [10.4, 0.6],
          [10.4, 3],
          [2, 5.4],
          [-5, 2.4],
          [-10.4, 5],
        ],
        "#4fd8d0",
        0.24
      );
      flat(
        [
          [-7.6, 17.4],
          [-4.4, 17.4],
          [-6, 12.6],
          [-3, 12.6],
          [-8.4, 7],
          [-7, 11.4],
          [-9.4, 11.4],
        ],
        YELLOW,
        0.32
      );
    }
    kit.panel(b, HX, HY, "back", 0, 24, 9, 14, WINDOW, false, 0.14);
    kit.panel(b, HX, HY, "right", 0, 14, 9, 14, WINDOW, false, 0.14);
  }

  /**
   * Un immeuble haussmannien d'angle (les abords de la Visite Urbaine, sa pierre, son
   * zinc) : ses hautes fenêtres à volets, deux balcons filants, sa mansarde
   */
  hauss() {
    const { b, kit } = this;
    const floors = 4;
    const top = GROUND + 0.8 + floors * FLOOR;
    b.box([0, 0, FOOT], HX * 2, HY * 2, top - FOOT, 0, "#e6d9bf");
    b.box([0, 0, top], HX * 2 + 1.4, HY * 2 + 1.4, 1, 0, "#f4ead4");
    this.windows("#f4ead4", floors, 9, "shutter", "#e9e4d8");
    this.homeFront("#d3c5a8", "#2f5a44");
    for (const f of [0, 3]) {
      const z = GROUND + 0.3 + f * FLOOR;
      b.box([0, HY + 0.9, z], HX * 2 + 1, 1.8, 0.4, 0, "#f4ead4");
      b.box([-HX - 0.9, 0, z], 1.8, HY * 2 + 1, 0.4, 0, "#f4ead4");
      kit.panel(
        b,
        HX,
        HY,
        "front",
        0,
        HX * 2 + 2,
        z + 0.7,
        z + 2.1,
        IRON,
        false,
        1.8
      );
      kit.panel(
        b,
        HX,
        HY,
        "left",
        0,
        HY * 2 + 2,
        z + 0.7,
        z + 2.1,
        IRON,
        false,
        1.8
      );
    }
    this.mansard(top + 1);
    for (const x of [-10, 0, 10]) {
      b.box([x, HY - 1.6, top + 1.4], 4, 2.6, 4.6, 0, "#f4ead4");
      kit.quad(
        b,
        [x - 1.3, HY - 0.2, top + 2],
        [x + 1.3, HY - 0.2, top + 2],
        [x + 1.3, HY - 0.2, top + 5.2],
        [x - 1.3, HY - 0.2, top + 5.2],
        WINDOW
      );
    }
    b.box([11, -5, top + 1], 2, 5, 9.4, 0, "#b0583e");
    b.box([-9, -6, top + 1], 5, 2, 9.4, 0, "#b0583e");
  }

  /** Le toit de zinc à quatre pans et son dessus plat, posé à z */
  private mansard(z: number) {
    const { b, kit } = this;
    const [x0, y0, x1, y1] = [HX + 0.4, HY + 0.4, HX - 3.4, HY - 3.4];
    const up = z + 6.4;
    for (const s of [-1, 1]) {
      kit.quad(
        b,
        [-x0, s * y0, z],
        [x0, s * y0, z],
        [x1, s * y1, up],
        [-x1, s * y1, up],
        "#7d8a96",
        false,
        true
      );
      kit.quad(
        b,
        [s * x0, -y0, z],
        [s * x0, y0, z],
        [s * x1, y1, up],
        [s * x1, -y1, up],
        "#7d8a96",
        false,
        true
      );
    }
    kit.quad(
      b,
      [-x1, -y1, up],
      [x1, -y1, up],
      [x1, y1, up],
      [-x1, y1, up],
      "#66727e"
    );
  }

  // ---- Les voitures garées, les vélos ----

  /** Une petite voiture le long de x, l'avant vers +x */
  car(paint: string, kind: "hatch" | "sedan") {
    const { b, kit } = this;
    b.box([0, 0, 0.6], 9.6, 4.2, 1.5, 0, paint);
    const [x0, x1] = kind === "hatch" ? [-4.4, 1.6] : [-3.2, 1.8];
    // (l'habitacle : une bande de vitres sous le toit)
    b.box([(x0 + x1) / 2, 0, 2.1], x1 - x0, 3.8, 1, 0, WINDOW);
    b.box([(x0 + x1) / 2 - 0.2, 0, 3.1], x1 - x0 - 0.8, 3.7, 0.3, 0, paint);
    for (const y of [-1.5, 1.5]) {
      kit.quad(
        b,
        [4.85, y - 0.45, 1.3],
        [4.85, y + 0.45, 1.3],
        [4.85, y + 0.45, 1.9],
        [4.85, y - 0.45, 1.9],
        "#fff3c8"
      );
      kit.quad(
        b,
        [-4.85, y - 0.45, 1.3],
        [-4.85, y + 0.45, 1.3],
        [-4.85, y + 0.45, 1.9],
        [-4.85, y - 0.45, 1.9],
        "#a3262a"
      );
    }
    this.wheels(3, 2, 0.85);
  }

  private wheels(x: number, y: number, r: number) {
    for (const dx of [-x, x]) {
      for (const dy of [-y, y]) {
        this.b.prism(
          [dx, dy - 0.35, r],
          [dx, dy + 0.35, r],
          r,
          r,
          6,
          TYRE,
          "#8d929a"
        );
      }
    }
  }

  /** Une camionnette de livraison le long de x, l'avant vers +x, des caisses derrière */
  van() {
    const { b, kit } = this;
    b.box([-1.4, 0, 0.8], 9.6, 4.8, 5.2, 0, "#f3efe4");
    b.box([5, 0, 0.8], 3.4, 4.6, 2.2, 0, "#e07a2c");
    b.box([4.5, 0, 3], 2.4, 4.4, 2, 0, WINDOW);
    b.box([4.2, 0, 5], 2.4, 4.4, 0.4, 0, "#e07a2c");
    for (const s of [-1, 1]) {
      const y = s * 2.46;
      kit.quad(
        b,
        [-6.2, y, 1.4],
        [3.4, y, 1.4],
        [3.4, y, 2.2],
        [-6.2, y, 2.2],
        "#e07a2c",
        false,
        true
      );
      kit.quad(
        b,
        [-3.2, y, 2.8],
        [0.4, y, 2.8],
        [0.4, y, 5.2],
        [-3.2, y, 5.2],
        "#2f8a4e",
        false,
        true
      );
    }
    for (const y of [-1.5, 1.5]) {
      kit.quad(
        b,
        [6.75, y - 0.5, 1.5],
        [6.75, y + 0.5, 1.5],
        [6.75, y + 0.5, 2.2],
        [6.75, y - 0.5, 2.2],
        "#fff3c8"
      );
    }
    this.wheels(4, 2.2, 1);
    b.box([-8, 0.6, 0], 2.2, 2.2, 2, 0.2, WOOD);
    b.box([-8.2, 0.6, 2], 1.7, 1.7, 1.5, -0.1, "#c9a068");
  }

  /** Trois vélos à leurs arceaux, le long de x */
  bikes() {
    const { b } = this;
    [RED, BLUE, YELLOW].forEach((color, k) => {
      const x = -4 + k * 4;
      b.box([x + 1.6, 0, 0], 0.25, 2.4, 2.4, 0, "#aeb6bd");
      for (const y of [-1.5, 1.5]) {
        b.prism([x - 0.12, y, 1], [x + 0.12, y, 1], 1, 1, 7, TYRE, "#9aa0a8");
      }
      b.prism([x, -1.5, 1], [x, 0.9, 2.2], 0.16, 0.16, 3, color);
      b.prism([x, 1.5, 1], [x, 1, 2.8], 0.16, 0.16, 3, color);
      b.box([x, 1, 2.8], 1.6, 0.25, 0.25, 0, IRON);
      b.box([x, -0.6, 2.3], 0.5, 1, 0.3, 0, DARK);
    });
  }

  // ---- Les lieux ----

  /** L'école : son préau vitré, son horloge, son drapeau, sa marelle de couleurs */
  school() {
    const { b, kit } = this;
    const [hx, hy] = CITY.school;
    b.box([0, -2, FOOT], hx * 2, 20, 16 - FOOT, 0, "#e7b765");
    b.box([0, -2, 16], hx * 2 + 1.2, 21.2, 1.4, 0, "#fbf0d2");
    // (le corps central, son fronton et son horloge)
    b.box([0, -1, FOOT], 14, 22, 20 - FOOT, 0, "#c9584a");
    b.box([0, -1, 20], 15.4, 23.4, 1.2, 0, "#fbf0d2");
    b.pyramid([0, -1, 21.2], 14, 7, 0, "#5f6f80");
    disc(b, [0, 10.4, 16.4], 2.6, 0.5, 10, "#fbf0d2", "#fffdf2");
    kit.quad(
      b,
      [-0.2, 10.8, 16.4],
      [0.2, 10.8, 16.4],
      [0.2, 10.8, 18.4],
      [-0.2, 10.8, 18.4],
      DARK
    );
    kit.quad(
      b,
      [-1.6, 10.8, 16.2],
      [0.2, 10.8, 16.2],
      [0.2, 10.8, 16.6],
      [-1.6, 10.8, 16.6],
      DARK
    );
    b.box([0, 10.4, 9], 13, 0.8, 2.8, 0, "#2f5f8f");
    this.word("ECOLE", 0, 10.9, 9.4, 0.42, WHITE);
    kit.quad(
      b,
      [-3.4, 10.2, 0],
      [3.4, 10.2, 0],
      [3.4, 10.2, 6.6],
      [-3.4, 10.2, 6.6],
      "#2f6a5a"
    );
    kit.quad(
      b,
      [-0.2, 10.3, 0],
      [0.2, 10.3, 0],
      [0.2, 10.3, 6.6],
      [-0.2, 10.3, 6.6],
      WHITE
    );
    let id = 0;
    for (const x of [-24, -17.6, -11.2, 11.2, 17.6, 24]) {
      for (const z of [1.6, 9.4]) {
        kit.quad(
          b,
          [x - 2.6, 8.1, z - 0.4],
          [x + 2.6, 8.1, z - 0.4],
          [x + 2.6, 8.1, z + 4.4],
          [x - 2.6, 8.1, z + 4.4],
          WHITE
        );
        kit.lampPanel(b, id++, 100, 8, "front", x, 4.2, z, z + 4, WINDOW, 0.2);
      }
    }
    for (const side of ["left", "right"] as const) {
      for (const z of [2, 9.6]) {
        kit.panel(b, hx, 10, side, -2, 12, z, z + 3.8, WINDOW, false, 0.2);
      }
    }
    kit.quad(
      b,
      [-26, -12.2, 9],
      [26, -12.2, 9],
      [26, -12.2, 13],
      [-26, -12.2, 13],
      WINDOW
    );
    b.box([24, hy - 0.6, 0], 0.4, 0.4, 14, 0, "#dfe3e6");
    kit.quad(
      b,
      [24, hy - 0.6, 10.6],
      [18.6, hy - 0.6, 10.9],
      [18.6, hy - 0.6, 13.6],
      [24, hy - 0.6, 13.6],
      "#4aa3df",
      false,
      true
    );
    [RED, YELLOW, BLUE, GREEN].forEach((color, k) => {
      b.box([-25 + k * 2.6, hy - 1.2, 0], 0.8, 0.8, 2.6, 0, color);
      b.pyramid([-25 + k * 2.6, hy - 1.2, 2.6], 1.1, 1.2, 0, color);
    });
  }

  /** La caserne : trois portes rouges, le nez du camion, la tour de séchage */
  fire() {
    const { b, kit } = this;
    b.box([-5, -1, FOOT], 46, 22, 17 - FOOT, 0, "#c9503f");
    b.box([-5, -1, 17], 47, 23, 1.4, 0, "#f3e6cd");
    b.box([22.5, -2, FOOT], 10, 12, 36 - FOOT, 0, "#b5402f");
    b.box([22.5, -2, 36], 11.2, 13.2, 1.4, 0, "#f3e6cd");
    b.pyramid([22.5, -2, 37.4], 11, 5, 0, "#4c5866");
    for (const z of [22, 29]) {
      kit.quad(
        b,
        [20, 4.2, z],
        [25, 4.2, z],
        [25, 4.2, z + 4.6],
        [20, 4.2, z + 4.6],
        WINDOW
      );
      kit.quad(
        b,
        [27.7, -4.5, z],
        [27.7, 0.5, z],
        [27.7, 0.5, z + 4.6],
        [27.7, -4.5, z + 4.6],
        WINDOW
      );
    }
    [-21, -6, 9].forEach((x, k) => {
      kit.quad(
        b,
        [x - 6, 10.2, 0],
        [x + 6, 10.2, 0],
        [x + 6, 10.2, 9.6],
        [x - 6, 10.2, 9.6],
        "#f3e6cd"
      );
      if (k === 1) {
        // (la porte ouverte, le camion qui sort le nez)
        kit.quad(
          b,
          [x - 5.2, 10.3, 0],
          [x + 5.2, 10.3, 0],
          [x + 5.2, 10.3, 9],
          [x - 5.2, 10.3, 9],
          "#2b2422"
        );
        b.box([x, 11.4, 1], 7, 5, 3, 0, RED);
        b.box([x, 11, 4], 6.8, 4, 2.4, 0, WINDOW);
        b.box([x, 11, 6.4], 6.8, 4.2, 0.7, 0, RED);
        kit.glowBox(b, [x, 11.4, 7.1], 3.4, 0.9, 0.7, "#59b8ff");
        kit.quad(
          b,
          [x - 3.5, 14, 1],
          [x + 3.5, 14, 1],
          [x + 3.5, 14, 1.8],
          [x - 3.5, 14, 1.8],
          WHITE
        );
      } else {
        kit.quad(
          b,
          [x - 5.2, 10.3, 0],
          [x + 5.2, 10.3, 0],
          [x + 5.2, 10.3, 9],
          [x - 5.2, 10.3, 9],
          "#a32a25"
        );
        for (const z of [2.4, 7]) {
          kit.quad(
            b,
            [x - 5.2, 10.4, z - 0.2],
            [x + 5.2, 10.4, z - 0.2],
            [x + 5.2, 10.4, z + 0.2],
            [x - 5.2, 10.4, z + 0.2],
            "#7c1d1b"
          );
        }
        kit.quad(
          b,
          [x - 4.6, 10.4, 4],
          [x + 4.6, 10.4, 4],
          [x + 4.6, 10.4, 5.8],
          [x - 4.6, 10.4, 5.8],
          VITRINE,
          true
        );
      }
      kit.lampPanel(b, k, 100, 10, "front", x, 8, 12.4, 15.4, WINDOW, 0.2);
    });
    b.box([-6, 10.5, 10], 30, 0.8, 0.4, 0, WHITE);
    kit.quad(
      b,
      [-19, 10.4, 10.2],
      [7, 10.4, 10.2],
      [7, 10.4, 12.2],
      [-19, 10.4, 12.2],
      "#7c1d1b"
    );
    this.word("POMPIERS", -6, 10.6, 10.3, 0.36, "#fff3c4");
    this.roofBox(-16, -4, 18.4, 5);
  }

  /** Le marché couvert : sa halle de fer et de verre, ses étals dessous */
  market() {
    const { b, kit } = this;
    const [hx, hy] = CITY.market;
    const eave = 12;
    for (const x of [-hx + 1, -8, 8, hx - 1]) {
      for (const y of [-hy + 1, hy - 1]) {
        b.box([x, y, FOOT], 1.2, 1.2, eave - FOOT, 0, "#2f6a5a");
      }
    }
    b.box([0, 0, eave], hx * 2 + 1, hy * 2 + 1, 1.2, 0, "#2f6a5a");
    // (deux pans rayés, un lanterneau vitré allumé, les pignons)
    for (let k = 0; k < 6; k++) {
      const x0 = -hx - 1 + (k * (hx * 2 + 2)) / 6;
      const x1 = x0 + (hx * 2 + 2) / 6;
      for (const s of [-1, 1]) {
        kit.quad(
          b,
          [x0, s * (hy + 1.4), eave + 0.8],
          [x1, s * (hy + 1.4), eave + 0.8],
          [x1, s * 4, 19.4],
          [x0, s * 4, 19.4],
          k % 2 ? "#f4ecd8" : "#c94f3f",
          false,
          true
        );
      }
    }
    kit.glowBox(b, [0, 0, 19.4], hx * 2, 8, 2.6, "#ffedb8");
    b.box([0, 0, 22], hx * 2 + 1.4, 9.4, 0.9, 0, "#2f6a5a");
    for (const x of [-hx - 0.6, hx + 0.6]) {
      kit.quad(
        b,
        [x, -hy, eave + 1],
        [x, hy, eave + 1],
        [x, 4, 19.4],
        [x, -4, 19.4],
        "#dfeee8",
        false,
        true
      );
    }
    b.box([0, hy + 1, 13], 24, 0.8, 3.4, 0, "#1f4a3f");
    this.word("MARCHE", 0, hy + 1.5, 13.5, 0.48, "#fff3c4");
    // (deux rangs d'étals et leurs marchandises)
    const goods = [RED, YELLOW, GREEN, ORANGE, "#c9d6de", "#8a5cc4"];
    let n = 0;
    for (const y of [-8, 8]) {
      for (const x of [-15, 0, 15]) {
        b.box([x, y, 0], 10, 4.4, 2.2, 0, WOOD);
        for (const dx of [-3, 0, 3]) {
          b.box(
            [x + dx, y, 2.2],
            2.6,
            3.4,
            1 + (n % 2) * 0.4,
            0,
            goods[n++ % goods.length]
          );
        }
      }
    }
  }

  /** Le terrain de basket : son sol peint, ses deux paniers, son grillage */
  court() {
    const { b, kit } = this;
    const [hx, hy] = CITY.court;
    b.box([0, 0, FOOT], hx * 2, hy * 2, 1 - FOOT, 0, "#c8643c");
    const top = 1.06;
    const strip = (
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      color: string,
      z = top
    ) => kit.quad(b, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], color);
    for (const s of [-1, 1]) {
      strip(s * 25, -5, s * 15, 5, "#2f6f8f");
      strip(-25, s * 14, 25, s * 14.6, WHITE, top + 0.05);
      strip(s * 25, -14.6, s * 24.4, 14.6, WHITE, top + 0.05);
      strip(s * 15, -5, s * 14.4, 5, WHITE, top + 0.05);
      // (le panier : son mât, son panneau, son cercle)
      b.box([s * 25.6, 0, 1], 0.8, 0.8, 9.6, 0, IRON);
      b.box([s * 24, 0, 8.4], 3, 0.5, 0.5, 0, IRON);
      b.box([s * 22.6, 0, 7.4], 0.4, 5.6, 3.8, 0, WHITE);
      b.box([s * 22.3, 0, 8], 0.3, 2.2, 1.6, 0, RED);
      b.prism([s * 21.2, 0, 8], [s * 21.2, 0, 7.9], 1.1, 1.1, 8, ORANGE);
    }
    strip(-0.3, -14, 0.3, 14, WHITE, top + 0.05);
    for (let k = 0; k < 10; k++) {
      const a0 = (k / 10) * Math.PI * 2;
      const a1 = ((k + 1) / 10) * Math.PI * 2;
      const at = (a: number, r: number): Vec => [
        Math.cos(a) * r,
        Math.sin(a) * r,
        top + 0.05,
      ];
      kit.quad(b, at(a0, 4), at(a1, 4), at(a1, 4.6), at(a0, 4.6), WHITE);
    }
    // (le grillage : ses poteaux, ses lisses)
    for (const s of [-1, 1]) {
      for (const x of [-27.6, -13.8, 0, 13.8, 27.6]) {
        b.box([x, s * 16.6, 1], 0.5, 0.5, 8, 0, "#3f6a4f");
      }
      for (const z of [2.2, 5.2, 8.6]) {
        b.box([0, s * 16.6, z], 55.6, 0.25, 0.3, 0, "#3f6a4f");
        b.box([s * 27.6, 0, z], 0.25, 33.4, 0.3, 0, "#3f6a4f");
      }
    }
    b.blob([6, 3, 1.9], 0.9, 0.9, ORANGE, 0.02);
    b.box([-10, -15.4, 1], 8, 1.4, 1.4, 0, WOOD);
  }

  /** Le chantier : la palissade, la carcasse de béton, la grue à tour */
  site() {
    const { b, kit } = this;
    const at = CITY.lot;
    // (la palissade peinte, son portail rayé)
    const boards = ["#4f8fc0", "#5f9fd0"];
    for (const s of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        const u = -at + 7 + k * 14;
        if (s < 0 || k !== 1) {
          b.box(
            [u, s * (at - 0.4), FOOT],
            14,
            0.8,
            5.4 - FOOT,
            0,
            boards[k % 2]
          );
        }
        b.box(
          [s * (at - 0.4), u, FOOT],
          0.8,
          14,
          5.4 - FOOT,
          0,
          boards[(k + 1) % 2]
        );
      }
    }
    for (let k = 0; k < 7; k++) {
      b.box([-13 + k * 2, at - 0.4, 0], 2, 0.6, 5, 0, k % 2 ? WHITE : RED);
    }
    // (trois dalles sur leurs poteaux, les fers en attente)
    for (let f = 0; f < 3; f++) {
      const z = 0.4 + f * 8;
      for (const x of [-20, -6, 8]) {
        for (const y of [-20, -4]) {
          b.box([x, y, z], 1.8, 1.8, 7.2, 0, "#c3beb2");
        }
      }
      b.box([-6, -12, z + 7.2], 34, 22, 0.8, 0, "#aeaa9f");
    }
    for (const x of [-20, -6, 8]) {
      for (const y of [-20, -4]) {
        b.box([x, y, 24.4], 0.3, 0.3, 2.6, 0, "#a0522d");
      }
    }
    kit.quad(
      b,
      [-22, -1, 17],
      [4, -1, 17],
      [4, -1, 23],
      [-22, -1, 23],
      "#4aa36a",
      false,
      true
    );
    // (la grue : son mât en treillis, sa flèche, sa contre-flèche, sa cabine)
    const [gx, gy, gz] = [17, -14, 62];
    b.box([gx, gy, FOOT], 7, 7, 1.6 - FOOT, 0, CONCRETE);
    for (const [dx, dy] of [
      [-1.4, -1.4],
      [1.4, -1.4],
      [1.4, 1.4],
      [-1.4, 1.4],
    ]) {
      b.box([gx + dx, gy + dy, 1.6], 0.6, 0.6, gz - 1.6, 0, YELLOW);
    }
    for (let k = 0; k < 10; k++) {
      const z = 2 + k * 6;
      const s = k % 2 ? 1 : -1;
      b.prism(
        [gx - 1.4 * s, gy + 1.4, z],
        [gx + 1.4 * s, gy + 1.4, z + 6],
        0.3,
        0.3,
        3,
        YELLOW
      );
      b.prism(
        [gx - 1.4, gy - 1.4 * s, z],
        [gx - 1.4, gy + 1.4 * s, z + 6],
        0.3,
        0.3,
        3,
        YELLOW
      );
    }
    b.box([gx + 2.6, gy + 1, gz - 4], 3, 3, 4, 0, "#dfeaf0");
    b.box([gx - 18, gy, gz], 44, 1.6, 0.6, 0, YELLOW);
    b.box([gx - 18, gy, gz + 2.4], 44, 0.5, 0.5, 0, YELLOW);
    for (let k = 0; k < 8; k++) {
      const x = gx + 2 - k * 5;
      b.prism(
        [x, gy, gz + 0.5],
        [x - 2.5, gy, gz + 2.5],
        0.25,
        0.25,
        3,
        YELLOW
      );
      b.prism(
        [x - 2.5, gy, gz + 2.5],
        [x - 5, gy, gz + 0.5],
        0.25,
        0.25,
        3,
        YELLOW
      );
    }
    b.box([gx, gy, gz], 1.4, 1.4, 8, 0, YELLOW);
    b.prism([gx, gy, gz + 8], [gx - 34, gy, gz + 2.8], 0.18, 0.18, 3, IRON);
    b.prism([gx, gy, gz + 8], [gx + 12, gy, gz + 0.8], 0.18, 0.18, 3, IRON);
    b.box([gx + 10, gy, gz - 3.4], 4.4, 2.6, 3.4, 0, CONCRETE);
    b.box([gx - 26, gy, gz - 20], 0.25, 0.25, 20, 0, IRON);
    b.box([gx - 26, gy, gz - 22.4], 9, 1.2, 1, 0, "#a0522d");
    kit.glowBox(b, [gx, gy, gz + 8], 1.2, 1.2, 1.2, "#ff5a48");
    // (un tas de sable, des parpaings, une benne)
    b.prism([-16, 12, 0], [-16, 12, 4], 6, 0.6, 8, "#dcb878");
    b.box([8, 14, 0], 8, 4, 3, 0.1, "#9a9ea4");
    b.box([18, 8, 0], 9, 6, 3.4, 0, ORANGE);
  }

  // ---- De loin ----

  /** Un module vu de loin : ses murs, sa corniche, une bande de fenêtres par étage */
  farHouse(
    wall: string,
    trim: string,
    top: number,
    shop: boolean,
    bands: number
  ) {
    const { b, kit } = this;
    b.box([0, 0, FOOT], HX * 2, HY * 2, top + 1.4 - FOOT, 0, wall);
    const step = (top - GROUND) / bands;
    for (let f = 0; f < bands; f++) {
      const z = GROUND + 1.2 + f * step;
      kit.lampPanel(
        b,
        f,
        HX,
        HY,
        "front",
        0,
        28,
        z,
        z + step * 0.55,
        WINDOW,
        0.3
      );
      kit.panel(
        b,
        HX,
        HY,
        "left",
        0,
        16,
        z,
        z + step * 0.55,
        WINDOW,
        false,
        0.3
      );
    }
    kit.panel(b, HX, HY, "back", 0, 24, GROUND, top - 2, WINDOW, false, 0.3);
    kit.panel(b, HX, HY, "front", 0, HX * 2, top, top + 1.4, trim, false, 0.35);
    kit.panel(
      b,
      HX,
      HY,
      "front",
      0,
      28,
      1,
      5.7,
      shop ? VITRINE : WINDOW,
      shop,
      0.35
    );
    if (shop) {
      kit.panel(b, HX, HY, "left", 0, 14, 1, 5.7, VITRINE, true, 0.35);
    }
  }

  farShops(part: PropPart) {
    const { b, kit } = this;
    for (const { bit, wall, trim, floors } of Object.values(WALLS)) {
      part(bit, 1, 0, () =>
        this.farHouse(
          wall,
          trim,
          GROUND + 0.8 + floors * FLOOR,
          true,
          Math.min(2, floors)
        )
      );
    }
    part(SHOP_BITS.cinema, 1, 0, () => {
      const [hx, hy] = CITY.cinema;
      b.box([0, 0, FOOT], hx * 2, hy * 2, 25.4 - FOOT, 0, "#b23a48");
      kit.glowBox(b, [0, hy + 3, 10], 33, 6.4, 6, "#fff2c8");
      kit.panel(b, hx, hy, "front", 0, 26, 0, 8, VITRINE, true, 0.4);
    });
    part(SHOP_BITS.garage, 1, 0, () => {
      b.box([-9, -17, FOOT], 38, 22, 14 - FOOT, 0, "#e7e2d4");
      b.box([19.5, -12, 0], 15.6, 30, 11, 0, "#7fcbe6");
      b.box([-CITY.lot + 2, CITY.lot - 3, 0], 1.6, 6, 20, 0, ORANGE);
    });
    part(SHOP_BITS.station, 1, 0, () => {
      b.box([0, -20, FOOT], 44, 15, 11 - FOOT, 0, "#f1ede2");
      b.box([0, 6, 13], 44, 26, 2.4, 0, RED);
      for (const x of [-13, 13]) {
        b.prism([x, 6, 0], [x, 6, 13], 1.2, 1.2, 3, "#d9dde0");
      }
      b.box([-CITY.lot + 2, CITY.lot - 4, 0], 1.6, 7, 20, 0, RED);
    });
  }

  farHomes(part: PropPart) {
    const { b, kit } = this;
    const { homes } = CITY;
    const top = (floors: number) => GROUND + 0.8 + floors * FLOOR;
    part(homes.walkup, 1, 0, () => {
      this.farHouse("#a24a37", "#e3cfae", top(5), false, 4);
      b.prism(
        [-7, -3, top(5) + 4],
        [-7, -3, top(5) + 12],
        3.4,
        2.6,
        5,
        "#8a6344"
      );
    });
    part(homes.balcony, 1, 0, () => {
      this.farHouse("#8fbfae", "#f4f1e4", top(4), false, 4);
      b.box([-7.5, 0, top(4) + 5.4], 11, 10, 0.8, 0, WOOD);
    });
    part(homes.office, 1, 0, () => {
      this.farHouse("#5f93ab", "#e6ebec", top(7), false, 6);
      b.box([-5, 0, top(7) + 1.4], 20, 16, 1.6, 0, "#6fae4a");
    });
    part(homes.midrise, 1, 0, () => {
      this.farHouse("#d8c7a4", "#f3e8cd", top(8), false, 6);
      b.box([0, 0, top(8) + 1.4], 22, 14, FLOOR * 2 + 1, 0, "#e2d2b0");
      kit.panel(
        b,
        11,
        7,
        "front",
        0,
        18,
        top(8) + 3,
        top(8) + 10,
        WINDOW,
        false,
        0.3
      );
      b.prism([-6, 0, top(8) + 14], [-6, 0, top(8) + 27], 0.6, 0.3, 3, IRON);
    });
    part(homes.rowhouse, 1, 0, () => {
      ["#e9c58a", "#9fb9cf"].forEach((wall, k) => {
        const x = k ? 8.5 : -8.5;
        const roof = k ? "#5f6f80" : "#b0523c";
        b.box([x, -2, FOOT], 16.4, 17, 13 - FOOT, 0, wall);
        for (const s of [-1, 1]) {
          kit.quad(
            b,
            [x + s * 9, -11.4, 12.1],
            [x + s * 9, 7.6, 12.1],
            [x, 7.6, 20.5],
            [x, -11.4, 20.5],
            roof,
            false,
            true
          );
        }
        b.tri([x - 8.2, 6.5, 13], [x + 8.2, 6.5, 13], [x, 6.5, 20], wall, true);
        kit.lampPanel(b, k, 100, 6.5, "front", x, 11, 8.6, 12, WINDOW, 0.3);
      });
    });
    part(homes.hauss, 1, 0, () => {
      this.farHouse("#e6d9bf", "#f4ead4", top(4), false, 4);
      this.mansard(top(4) + 1);
    });
    for (const [bit, wall, low, high] of [
      [homes.loft, "#7d4a44", "#ff5f9c", "#24406e"],
      [homes.cat, "#6f7f8c", "#ee8432", "#2f7f86"],
    ] as const) {
      part(bit, 1, 0, () => {
        b.box([0, 0, FOOT], HX * 2, HY * 2, 20 - FOOT, 0, wall);
        kit.lampPanel(b, 1, HX, HY, "front", 0, 30, 10.6, 17, "#4f6f80", 0.3);
        kit.panel(b, HX, HY, "front", 0, HX * 2 + 1, 9, 9.6, CYAN, true, 0.4);
        kit.panel(b, HX, HY, "left", 0, 20.8, 7, 18.4, high, false, 0.3);
        kit.panel(b, HX, HY, "left", 0, 20.8, 0.6, 7, low, false, 0.3);
        for (let k = 0; k < 3; k++) {
          const x0 = -HX + k * 11.33;
          kit.quad(
            b,
            [x0 + 3, -HY, 26.4],
            [x0 + 3, HY, 26.4],
            [x0 + 11.33, HY, 20],
            [x0 + 11.33, -HY, 20],
            "#5d6a78",
            false,
            true
          );
          kit.quad(
            b,
            [x0, -HY, 20],
            [x0, HY, 20],
            [x0 + 3, HY, 26.4],
            [x0 + 3, -HY, 26.4],
            "#a9dfe8",
            true,
            true
          );
        }
      });
    }
  }

  farPlaces(part: PropPart) {
    const { b, kit } = this;
    const { places } = CITY;
    part(places.school, 1, 0, () => {
      b.box([0, -2, FOOT], 56, 20, 17.4 - FOOT, 0, "#e7b765");
      b.box([0, -1, FOOT], 14, 22, 21 - FOOT, 0, "#c9584a");
      b.pyramid([0, -1, 21], 14, 7, 0, "#5f6f80");
      for (const x of [-17.6, 17.6]) {
        kit.panel(b, 100, 8, "front", x, 18, 9.4, 13.4, WINDOW, false, 0.3);
      }
    });
    part(places.fire, 1, 0, () => {
      b.box([-5, -1, FOOT], 46, 22, 18.4 - FOOT, 0, "#c9503f");
      b.box([22.5, -2, FOOT], 10, 12, 37 - FOOT, 0, "#b5402f");
      b.pyramid([22.5, -2, 37], 11, 5, 0, "#4c5866");
      kit.panel(b, 100, 10, "front", -6, 42, 0, 9, "#a32a25", false, 0.3);
    });
    part(places.market, 1, 0, () => {
      const [hx, hy] = CITY.market;
      for (const s of [-1, 1]) {
        kit.quad(
          b,
          [-hx, s * (hy + 1.4), 12.8],
          [hx, s * (hy + 1.4), 12.8],
          [hx, s * 4, 19.4],
          [-hx, s * 4, 19.4],
          "#d98f78",
          false,
          true
        );
        b.box([s * (hx - 1), 0, 0], 1.2, hy * 2, 12, 0, "#2f6a5a");
      }
      kit.glowBox(b, [0, 0, 19.4], hx * 2, 8, 2.6, "#ffedb8");
    });
    part(places.court, 1, 0, () => {
      b.box([0, 0, FOOT], 56, 34, 1 - FOOT, 0, "#c8643c");
      for (const s of [-1, 1]) {
        b.box([s * 22.6, 0, 7.4], 0.4, 5.6, 3.8, 0, WHITE);
        b.box([0, s * 16.6, 8.4], 55.6, 0.4, 0.5, 0, "#3f6a4f");
      }
    });
    part(places.site, 1, 0, () => {
      const at = CITY.lot;
      b.box([0, 0, FOOT], at * 2, at * 2, 5.4 - FOOT, 0, "#5f9fd0");
      for (let f = 0; f < 3; f++) {
        b.box([-6, -12, 7 + f * 8], 34, 22, 1.4, 0, "#aeaa9f");
      }
      b.prism([17, -14, 5], [17, -14, 70], 1.8, 1.4, 4, YELLOW);
      b.box([-1, -14, 62], 44, 1.6, 2.6, 0, YELLOW);
      b.box([27, -14, 58.6], 4.4, 2.6, 3.4, 0, CONCRETE);
    });
  }
}

/** Les commerces, par leur variante (`far` : leurs familles de murs) */
export function shopPropParts(
  b: LowPolyBuilder,
  part: PropPart,
  kit: CityKit,
  far = false
) {
  const m = new CityModels(b, kit);
  if (far) {
    m.farShops(part);
    return;
  }
  for (const [name, hue] of Object.entries(SHOP_BITS)) {
    part(hue & 0xff_ff, 1, 0, () => m[name as keyof typeof SHOP_BITS]());
  }
}

/** Les immeubles, les voitures garées (pas dessinées de loin), par leur variante */
export function homePropParts(
  b: LowPolyBuilder,
  part: PropPart,
  kit: CityKit,
  far = false
) {
  const m = new CityModels(b, kit);
  if (far) {
    m.farHomes(part);
    return;
  }
  const { homes } = CITY;
  part(homes.walkup, 1, 0, () => m.walkup());
  part(homes.balcony, 1, 0, () => m.balcony());
  part(homes.office, 1, 0, () => m.office());
  part(homes.midrise, 1, 0, () => m.midrise());
  part(homes.rowhouse, 1, 0, () => m.rowhouse());
  part(homes.loft, 1, 0, () => m.loft());
  part(homes.cat, 1, 0, () => m.loft(true));
  part(homes.hauss, 1, 0, () => m.hauss());
  part(homes.carRed, 1, 0, () => m.car("#cf3f34", "hatch"));
  part(homes.carBlue, 1, 0, () => m.car("#3f7fc4", "sedan"));
  part(homes.carCream, 1, 0, () => m.car("#efe3c4", "hatch"));
  part(homes.van, 1, 0, () => m.van());
  part(homes.bikes, 1, 0, () => m.bikes());
}

/** Les lieux de la ville, par leur variante */
export function cityPropParts(
  b: LowPolyBuilder,
  part: PropPart,
  kit: CityKit,
  far = false
) {
  const m = new CityModels(b, kit);
  if (far) {
    m.farPlaces(part);
    return;
  }
  for (const name of ["school", "fire", "market", "court", "site"] as const) {
    part(CITY.places[name], 1, 0, () => m[name]());
  }
}

type Box = readonly [number, number, number, number];

/**
 * Les obstacles de chaque variante (island.ts SOLID_VARIANTS : un rectangle, ou des
 * rectangles [x, y, demi-large, demi-profond]) : les murs et ce qui encombre le
 * trottoir ; on passe entre les tables, sous l'auvent de la station, dans le tunnel de
 * lavage et sous la halle du marché, entre ses étals
 */
const MODULE: Box = [0, 0, 17, 11];
export const CITY_SOLIDS: Record<
  "shopprop" | "homeprop" | "cityprop",
  Record<number, number | readonly [number, number] | readonly Box[]>
> = {
  shopprop: {
    [SHOP_BITS.bakery]: [MODULE, [9.5, 13.8, 3.5, 1.1]],
    [SHOP_BITS.cafe]: [MODULE],
    [SHOP_BITS.pizzeria]: [MODULE],
    [SHOP_BITS.grocer]: [MODULE, [-9.5, 13.4, 5.2, 1.7], [9.5, 13.4, 5.2, 1.7]],
    [SHOP_BITS.florist]: [MODULE],
    [SHOP_BITS.books]: [MODULE, [-9.5, 13.8, 4.7, 1.3], [9.5, 13.8, 4.7, 1.3]],
    [SHOP_BITS.records]: [
      MODULE,
      [-9.5, 13.8, 3.5, 1.3],
      [10.5, 13.4, 1.8, 1.4],
    ],
    [SHOP_BITS.arcade]: [MODULE, [-9, 13.4, 1.3, 1.3], [9, 13.4, 1.3, 1.3]],
    [SHOP_BITS.barber]: [MODULE],
    [SHOP_BITS.pharmacy]: [MODULE, [-9.5, 13.8, 2.5, 1.1]],
    [SHOP_BITS.laundry]: [MODULE],
    [SHOP_BITS.toys]: [MODULE, [-9.6, 14, 2.6, 1.2]],
    [SHOP_BITS.karts]: [MODULE, [-8.5, 14.4, 3.6, 2], [10.5, 14, 1.6, 1.6]],
    [SHOP_BITS.cinema]: [[0, 0, 28, 12]],
    [SHOP_BITS.garage]: [
      [-9, -17, 19, 11],
      [13, -12, 0.7, 15],
      [26, -12, 0.7, 15],
      [-23.4, 4.4, 3.4, 1.8],
      [-26, 25, 0.8, 4],
    ],
    [SHOP_BITS.station]: [
      [0, -20, 22, 7.5],
      [-13, 6, 2, 6],
      [13, 6, 2, 6],
      [-26, 24, 0.8, 3.5],
    ],
  },
  homeprop: {
    1: [17, 11],
    2: [17, 11],
    4: [17, 11],
    8: [17, 11],
    16: [17, 10.6],
    32: [17, 11],
    64: [4.8, 2.1],
    128: [4.8, 2.1],
    256: [4.8, 2.1],
    512: [6.8, 2.4],
    1024: [5, 1.4],
    2048: [17, 11],
    4096: [17, 11],
  },
  cityprop: {
    1: [28, 12],
    2: [28, 12],
    4: [
      [-23, -16, 0.6, 0.6],
      [-8, -16, 0.6, 0.6],
      [8, -16, 0.6, 0.6],
      [23, -16, 0.6, 0.6],
      [-23, 16, 0.6, 0.6],
      [-8, 16, 0.6, 0.6],
      [8, 16, 0.6, 0.6],
      [23, 16, 0.6, 0.6],
      [-15, -8, 5, 2.2],
      [0, -8, 5, 2.2],
      [15, -8, 5, 2.2],
      [-15, 8, 5, 2.2],
      [0, 8, 5, 2.2],
      [15, 8, 5, 2.2],
    ],
    8: [28, 17],
    16: [28, 28],
  },
};
