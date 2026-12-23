import type { LowPolyBuilder } from "../../world/lowpoly";

/**
 * Les luminaires des routes de l'île (`roadlight`, tools/hub/road_lights.py), en unités
 * de modèle (1,5 px de carte chacune à l'échelle 100), une variante par milieu, un
 * maillage chacune (hub-props.ts SPLIT_VARIANTS), leur devant (+y) vers la route :
 *
 * - `lantern` : un poteau de bois, sa potence, une lanterne de fer (villages, campagne,
 *   forêt, marais) ;
 * - `paper` : une canne de bambou, une lanterne de papier rouge (sakuras, bambous) ;
 * - `torch` : une vasque de fer sur trois pieds de bois, ses flammes (désert, gorges,
 *   taïga, volcan, jungle) ;
 * - `beacon` : une balise à neige, haute, rouge et blanche, son feu (neige, toundra) ;
 * - `work` : un projecteur de chantier sur son trépied jaune (forges, terres de Mars).
 *
 * Légers (une cinquantaine de triangles) : pas de modèle de loin. Leur lumière au sol
 * est dans la carte des lueurs. Un pied mince (ROAD_LIGHT_SOLIDS) : on le frôle.
 */
export const ROAD_LIGHT = {
  bits: { lantern: 1, paper: 2, torch: 4, beacon: 8, work: 16 },
  high: { lantern: 8.4, paper: 8.6, torch: 9, beacon: 16, work: 10 },
} as const;

/** Le rayon qui arrête le kart (unités du modèle), par variante */
export const ROAD_LIGHT_SOLIDS: Record<number, number> = {
  1: 0.5,
  2: 0.4,
  4: 0.8,
  8: 0.4,
  16: 0.8,
};

type PropPart = (
  mask: number,
  want: number,
  move: number,
  draw: () => void
) => void;
type Vec = [number, number, number];

const WOOD = "#6e4a2c";
const IRON = "#3a3734";
const GLASS = "#ffd27a";
const BAMBOO = "#b3a25a";
const PAPER = "#ff6a42";
const PAPER_LIGHT = "#ff9660";
const PAPER_CAP = "#4a2a24";
const FLAME = "#ff8a2a";
const FLAME_CORE = "#ffd860";
const POLE_RED = "#d8402f";
const POLE_WHITE = "#eef0ee";
const SIGNAL = "#ffc24a";
const WORK_YELLOW = "#e8b024";
const WORK_LAMP = "#fff0c8";

/** Un tronc de cône à quatre ou six pans, debout ou penché, sans ses bouts */
function tube(
  b: LowPolyBuilder,
  from: Vec,
  to: Vec,
  r0: number,
  r1: number,
  sides: number,
  color: string,
  bright = false
) {
  const ring = (o: Vec, r: number, k: number): Vec => {
    const a = ((k % sides) / sides) * Math.PI * 2 + Math.PI / sides;
    return [o[0] + Math.cos(a) * r, o[1] + Math.sin(a) * r, o[2]];
  };
  for (let k = 0; k < sides; k++) {
    const [p, q, r, s] = [
      ring(from, r0, k),
      ring(from, r0, k + 1),
      ring(to, r1, k + 1),
      ring(to, r1, k),
    ];
    b.tri(p, q, r, color, true, bright);
    if (r1 > 0.01) {
      b.tri(p, r, s, color, true, bright);
    }
  }
}

export function roadLightParts(b: LowPolyBuilder, part: PropPart) {
  const { bits, high } = ROAD_LIGHT;
  part(bits.lantern, 1, 0, () => {
    const h = high.lantern;
    tube(b, [0, 0, -2], [0, 0, h], 0.55, 0.42, 4, WOOD);
    tube(b, [0, -0.7, h - 0.5], [0, 3, h - 0.3], 0.35, 0.3, 4, WOOD);
    // (la jambe de force)
    tube(b, [0, 0, h - 2.6], [0, 1.8, h - 0.6], 0.25, 0.22, 3, WOOD);
    // (la lanterne : son verre entre deux chapeaux de fer)
    tube(b, [0, 2.6, h - 1.4], [0, 2.6, h - 0.5], 1.3, 0.05, 4, IRON);
    tube(b, [0, 2.6, h - 3.4], [0, 2.6, h - 1.4], 0.75, 1, 4, GLASS, true);
    tube(b, [0, 2.6, h - 3.8], [0, 2.6, h - 3.4], 0.6, 0.9, 4, IRON);
  });
  part(bits.paper, 1, 0, () => {
    const h = high.paper;
    tube(b, [0, 0, -2], [0, 0.4, h], 0.4, 0.3, 5, BAMBOO);
    tube(b, [0, 0.3, h - 0.5], [0, 3.1, h - 0.1], 0.25, 0.2, 4, BAMBOO);
    // (la lanterne de papier : un ventre rond entre deux anneaux sombres)
    const z = h - 4.4;
    tube(b, [0, 2.8, z + 3.3], [0, 2.8, z + 3.8], 0.7, 0.5, 6, PAPER_CAP);
    tube(
      b,
      [0, 2.8, z + 2],
      [0, 2.8, z + 3.3],
      1.45,
      0.8,
      6,
      PAPER_LIGHT,
      true
    );
    tube(b, [0, 2.8, z + 0.6], [0, 2.8, z + 2], 0.8, 1.45, 6, PAPER, true);
    tube(b, [0, 2.8, z], [0, 2.8, z + 0.6], 0.45, 0.7, 6, PAPER_CAP);
  });
  part(bits.torch, 1, 0, () => {
    // (trois pieds de bois croisés sous la vasque)
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.5;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      tube(
        b,
        [c * 1.9, s * 1.9, -1.5],
        [-c * 0.7, -s * 0.7, 5.8],
        0.3,
        0.25,
        4,
        WOOD
      );
    }
    tube(b, [0, 0, 4.6], [0, 0, 6], 0.7, 1.6, 6, IRON);
    // (trois langues de feu autour d'un cœur jaune, plus haut)
    for (const [x, y, z] of [
      [0.9, 0.1, 7.9],
      [-0.4, 0.8, 8.3],
      [-0.4, -0.8, 7.5],
    ]) {
      tube(b, [x * 0.8, y * 0.8, 5.7], [x, y, z], 0.75, 0, 3, FLAME, true);
    }
    tube(b, [0, 0, 5.7], [0.15, -0.1, 9], 0.7, 0, 4, FLAME_CORE, true);
  });
  part(bits.beacon, 1, 0, () => {
    const h = high.beacon;
    const bands = 5;
    for (let k = 0; k < bands; k++) {
      tube(
        b,
        [0, 0, k === 0 ? -3 : ((h - 2) * k) / bands],
        [0, 0, ((h - 2) * (k + 1)) / bands],
        0.42,
        0.42,
        4,
        k % 2 ? POLE_WHITE : POLE_RED
      );
    }
    tube(b, [0, 0, h - 2], [0, 0, h - 0.4], 0.75, 0.75, 6, SIGNAL, true);
    tube(b, [0, 0, h - 0.4], [0, 0, h], 0.95, 0.05, 6, POLE_RED);
  });
  part(bits.work, 1, 0, () => {
    const h = high.work;
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 - Math.PI / 2;
      tube(
        b,
        [Math.cos(a) * 2, Math.sin(a) * 2, -1.5],
        [0, 0, 5],
        0.25,
        0.25,
        3,
        WORK_YELLOW
      );
    }
    tube(b, [0, 0, 4.4], [0, 0, h - 1], 0.35, 0.3, 4, IRON);
    // (deux projecteurs sur leur barre, leur face vers la route)
    for (const x of [-1.3, 1.3]) {
      b.box([x, 0.2, h - 2], 2.2, 1.3, 2, 0, WORK_YELLOW);
      const [x0, x1, y, z0, z1] = [x - 0.9, x + 0.9, 0.95, h - 1.8, h - 0.2];
      b.tri([x0, y, z0], [x1, y, z0], [x1, y, z1], WORK_LAMP, true, true);
      b.tri([x0, y, z0], [x1, y, z1], [x0, y, z1], WORK_LAMP, true, true);
    }
  });
}
