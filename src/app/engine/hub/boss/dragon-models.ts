import { BufferGeometry, Mesh, MeshBasicMaterial } from "three";
import { LowPolyBuilder, Vec } from "../../world/lowpoly";

/**
 * Le décor du combat sur rails (azure-dragon-view.ts), en formes simples, une couleur par
 * facette, éclairées par l'île (litByHub). Leur repère : +x à droite, +y devant, +z en haut.
 */
function build(draw: (b: LowPolyBuilder) => void, seed = 11): BufferGeometry {
  const b = new LowPolyBuilder(() => 0, seed);
  b.albedo = true;
  draw(b);
  const mesh: Mesh = b.mesh()!;
  (mesh.material as MeshBasicMaterial).dispose();
  return mesh.geometry;
}

const GOLD = "#f0b63c";
const GOLD_DARK = "#c98a22";
const RED = "#d8343a";
const RED_DARK = "#a3232c";

/** Un tronçon de rail (`long` px) : sa mousse de nuage, deux lisses d'or */
export const cloudRail = (long: number) =>
  build((b) => {
    for (const [x, y, r] of [
      [-2.6, -0.3, 3.1],
      [2.5, -0.22, 3.3],
      [0, 0.08, 3.7],
      [-2.4, 0.34, 3.2],
      [2.7, 0.3, 2.9],
    ]) {
      b.blob([x, y * long, -3.7], r, r * 0.86, "#ffdfe6", 0.12);
    }
    for (const x of [-2.4, 2.4]) {
      b.box([x, 0, -0.75], 0.55, long * 0.97, 0.7, 0, GOLD);
    }
    b.box([0, 0, -0.95], 5.2, 0.9, 0.5, 0, GOLD_DARK);
  });

/** Sur son dos : les lisses seules */
export const backRail = (long: number) =>
  build((b) => {
    for (const x of [-2.4, 2.4]) {
      b.box([x, 0, -0.6], 0.5, long * 0.97, 0.6, 0, GOLD);
    }
  });

/** Un pilier de grès coiffé de pins, qui sort de la mer de nuages (pied à z = 0) */
export const skyPillar = (seed: number) =>
  build((b) => {
    const stone = ["#a9806a", "#96705d", "#b98f76", "#87624f"];
    const levels: [number, number][] = [
      [0, 22],
      [48, 19],
      [92, 21],
      [138, 17],
      [176, 19],
      [196, 15],
    ];
    const sides = 8;
    const at = (ring: number, side: number): Vec => {
      const [z, r] = levels[ring];
      const a = ((side % sides) / sides) * Math.PI * 2;
      const wide =
        r * (1 + 0.16 * Math.sin((side % sides) * 2.7 + ring * 1.9 + seed));
      return [Math.cos(a) * wide, Math.sin(a) * wide, z];
    };
    for (let ring = 0; ring + 1 < levels.length; ring++) {
      for (let side = 0; side < sides; side++) {
        const color = stone[(ring * 3 + side + seed) % stone.length];
        b.tri(at(ring, side), at(ring, side + 1), at(ring + 1, side), color);
        b.tri(
          at(ring, side + 1),
          at(ring + 1, side + 1),
          at(ring + 1, side),
          color
        );
      }
    }
    for (let side = 0; side < sides; side++) {
      b.tri(at(5, side), at(5, side + 1), [0, 0, 200], "#6f9a4a");
    }
    for (const [x, y, s] of [
      [-6, 2, 1],
      [6, -4, 0.8],
      [2, 7, 0.7],
    ]) {
      b.prism(
        [x, y, 194],
        [x + 2 * s, y, 212 * s + 194 * (1 - s)],
        1.6 * s,
        0.8 * s,
        5,
        "#5b4234"
      );
      b.blob([x + 2 * s, y, 196 + 14 * s], 11 * s, 4.5 * s, "#3d7a42");
      b.blob([x + 5 * s, y + 2, 196 + 20 * s], 8 * s, 4 * s, "#4c8f4b");
    }
  }, seed);

/** Un gros nuage de la mer, posé à z = 0 */
export const seaPuff = () =>
  build((b) => {
    for (const [x, y, z, r] of [
      [0, 0, 6, 34],
      [28, 10, 2, 24],
      [-27, -6, 2, 26],
      [6, -20, 0, 22],
      [-10, 20, 4, 20],
    ]) {
      b.blob([x, y, z], r, r * 0.55, "#eef4ff", 0.14);
    }
  });

/** Une lanterne de fête : son papier (à part, il luit), ses montures d'or, son gland */
export const lanternPaper = () =>
  build((b) => {
    b.prism([0, 0, -2.4], [0, 0, 0], 1.7, 2.6, 8, "#ff5a45");
    b.prism([0, 0, 0], [0, 0, 2.4], 2.6, 1.7, 8, "#ff7a4e");
  });
export const lanternFrame = () =>
  build((b) => {
    b.prism([0, 0, 2.3], [0, 0, 3], 1.8, 1.5, 8, GOLD, GOLD);
    b.prism([0, 0, -3], [0, 0, -2.3], 1.5, 1.8, 8, GOLD_DARK, GOLD);
    b.prism([0, 0, -5.6], [0, 0, -3], 0.5, 0.35, 5, RED);
    b.prism([0, 0, 3], [0, 0, 5], 0.12, 0.12, 4, GOLD_DARK);
  });

/** Une fusée de fête, la pointe devant (+y) */
export const festivalRocket = () =>
  build((b) => {
    b.prism([0, -2.4, 0], [0, 1.6, 0], 0.85, 0.85, 8, RED);
    b.prism([0, 1.6, 0], [0, 3.6, 0], 1.15, 0.05, 8, GOLD);
    b.prism([0, -2.7, 0], [0, -2.3, 0], 1, 1, 8, GOLD);
    b.prism([0, 0.2, 0], [0, 0.7, 0], 0.95, 0.95, 8, GOLD);
    b.box([0.95, -3.4, 0], 0.18, 6, 0.18, 0, "#caa06a");
  });

/** La caisse : trois fusées dans leur boîte rouge */
export const rocketCrate = () =>
  build((b) => {
    b.box([0, 0, -2.2], 5.4, 3.4, 3, 0, RED_DARK);
    b.box([0, 0, 0.5], 5.8, 3.8, 0.6, 0, GOLD);
    for (const x of [-1.6, 0, 1.6]) {
      b.prism([x, 0, 0], [x, 0, 2.6], 0.62, 0.62, 7, RED);
      b.prism([x, 0, 2.6], [x, 0, 4.4], 0.85, 0.05, 7, GOLD);
    }
  });

/** Le gong dans son portique */
export const gongStand = () =>
  build((b) => {
    for (const x of [-3.4, 3.4]) {
      b.box([x, 0, -2.6], 0.7, 0.9, 8, 0, RED_DARK);
    }
    b.box([0, 0, 5.2], 8.6, 1.1, 0.9, 0, RED);
    b.prism([0, -0.35, 1.6], [0, 0.35, 1.6], 2.7, 2.7, 14, GOLD, GOLD);
    b.prism([0, -0.7, 1.6], [0, -0.3, 1.6], 0.9, 1.1, 10, GOLD_DARK, GOLD);
  });

/** Une épine de son dos (hauteur 1, pointe vers le kart) */
export const backSpike = () =>
  build((b) => {
    b.prism([0, 0.1, -0.1], [0, -0.05, 0.62], 0.34, 0.2, 6, "#ff9d2e");
    b.prism([0, -0.05, 0.6], [0, -0.3, 1.1], 0.2, 0.01, 6, "#fff0b8");
  });

/** Une écaille d'or dressée : ce qu'il faut briser (hauteur ~10) */
export const goldScale = () =>
  build((b) => {
    const edge: Vec[] = [
      [-4.6, 0, 1],
      [-4.9, 0, 6],
      [0, 0, 11.5],
      [4.9, 0, 6],
      [4.6, 0, 1],
      [0, 0, -1.5],
    ];
    const mid: Vec = [0, -1.7, 5];
    const behind: Vec = [0, 1, 5];
    for (let k = 0; k < edge.length; k++) {
      const [p, q] = [edge[k], edge[(k + 1) % edge.length]];
      b.tri(p, q, mid, k % 2 ? "#ffd25a" : "#ffbf35");
      b.tri(q, p, behind, "#b87a1c");
    }
  });

/** Un éclair : des bouts brisés, de z = 0 au ciel (blanc : sa matière le colore) */
export const lightning = () =>
  build((b) => {
    const spine: Vec[] = [
      [0, 0, -4],
      [1.6, 0.6, 16],
      [-1.8, -0.8, 30],
      [2.4, 0.4, 52],
      [-1.2, 0.9, 74],
      [2, 0, 110],
      [-2, 0, 170],
    ];
    for (let k = 0; k + 1 < spine.length; k++) {
      b.prism(spine[k], spine[k + 1], 0.75, 0.75, 4, "#ffffff");
    }
    b.prism(spine[2], [8, 3, 18], 0.5, 0.05, 4, "#ffffff");
    b.prism(spine[4], [-9, -2, 60], 0.5, 0.05, 4, "#ffffff");
  });
