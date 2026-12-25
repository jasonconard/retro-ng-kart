import { type BufferGeometry, Mesh, type Scene } from "three";
import type { LowPolyBuilder } from "../../world/lowpoly";
import { lowPoly, quad } from "../progression/climb-models";
import { tinyMaterial } from "../tiny/tiny-village-view";
import { DOCKS, berthOf } from "./ferry";

/** Les bateaux de la navette se voient d'aussi près (px) */
const SEEN = 1700;

const HULL = "#e8533f";
const HULL_DARK = "#a93427";
const CREAM = "#f4ead2";
const WOOD = "#c98f55";
const WOOD_DARK = "#8a5a33";
const TEAL = "#2f9fb0";
const GLASS = "#9fd8ea";
const DARK = "#3a3f4a";

/**
 * Le bac : 34 de large, 84 de long, l'avant vers +y, l'eau à 0. Un pont plat pour un
 * kart, sa rampe relevée devant, la timonerie à l'arrière, un auvent rayé, des bouées.
 */
function ferry(b: LowPolyBuilder) {
  // La coque : évasée, l'avant et l'arrière coupés
  const low = [
    [-12, -36],
    [12, -36],
    [13, 24],
    [7, 36],
    [-7, 36],
    [-13, 24],
  ] as const;
  const top = [
    [-15, -40],
    [15, -40],
    [17, 26],
    [10, 42],
    [-10, 42],
    [-17, 26],
  ] as const;
  for (let k = 0; k < low.length; k++) {
    const n = (k + 1) % low.length;
    quad(
      b,
      [
        [low[k][0], low[k][1], -5],
        [low[n][0], low[n][1], -5],
        [top[n][0], top[n][1], 5],
        [top[k][0], top[k][1], 5],
      ],
      k % 2 ? HULL : HULL_DARK
    );
    // (le plat-bord, crème)
    const [ax, ay] = top[k];
    const [bx, by] = top[n];
    quad(
      b,
      [
        [ax, ay, 5],
        [bx, by, 5],
        [bx, by, 7.6],
        [ax, ay, 7.6],
      ],
      CREAM
    );
    quad(
      b,
      [
        [ax, ay, 7.6],
        [bx, by, 7.6],
        [bx * 0.9, by * 0.95, 7.6],
        [ax * 0.9, ay * 0.95, 7.6],
      ],
      CREAM
    );
  }
  // Le pont : des planches en travers
  for (let k = 0; k < 12; k++) {
    const y = -37 + k * 6;
    const wide = y > 24 ? 25 : 30;
    b.box([0, y, 5.4], wide, 5.6, 0.8, 0, k % 2 ? WOOD : WOOD_DARK);
  }
  // La rampe d'avant, relevée
  b.box([0, 41, 10], 17, 1.4, 11, 0, WOOD);
  for (const x of [-7, 0, 7]) {
    b.box([x, 42, 10], 1.2, 1, 11, 0, WOOD_DARK);
  }
  // La timonerie, ses vitres, son toit
  b.box([0, -29, 12], 18, 13, 13, 0, CREAM);
  b.box([0, -22.3, 14.6], 14, 0.8, 5.4, 0, GLASS);
  for (const x of [-9.2, 9.2]) {
    b.box([x, -28.5, 14.6], 0.8, 8, 5.4, 0, GLASS);
  }
  b.box([0, -29, 19.4], 21, 16, 1.8, 0, TEAL);
  b.prism([4, -32, 20], [4, -33, 28], 2.4, 2, 6, HULL);
  b.prism([4, -33, 28], [4, -33.2, 30], 2.2, 2.2, 6, DARK);
  // Le mât, son fanion
  b.prism([-5, -30, 20], [-5, -30, 36], 0.6, 0.4, 5, WOOD_DARK);
  b.tri([-5, -30, 35.5], [-5, -30, 30.5], [-5, -39, 33], "#ffc83d");
  // L'auvent rayé au-dessus du pont
  for (const x of [-13, 13]) {
    for (const y of [-14, 12]) {
      b.prism([x, y, 5], [x, y, 21], 0.7, 0.6, 5, WOOD_DARK);
    }
  }
  for (let k = 0; k < 6; k++) {
    b.box([-12.5 + k * 5, -1, 21.4], 5, 30, 1, 0, k % 2 ? CREAM : HULL);
  }
  // Les bouées et les pneus d'accostage
  for (const side of [-1, 1]) {
    for (const y of [-18, 2, 20]) {
      b.prism([side * 15.6, y, 3.4], [side * 18.2, y, 3.4], 2.8, 2.8, 7, DARK);
    }
    b.prism([side * 9.8, -33, 12], [side * 11, -33, 12], 2.5, 2.5, 8, HULL);
    b.prism([side * 11, -33, 12], [side * 11.3, -33, 12], 1.1, 1.1, 8, CREAM);
  }
}

/** Les bateaux amarrés aux pontons, bercés par la mer ; présents dès le chargement */
export class FerryView {
  private readonly geometry: BufferGeometry = lowPoly(ferry, 41);
  private readonly material = tinyMaterial();
  /** Celui de la grande île, puis celui de chaque emplacement */
  readonly boats: Mesh[];
  /** Autant d'îles à soi : elles seules ont leur bateau */
  count = 1;

  constructor(scene: Scene) {
    this.boats = DOCKS.map((dock) => {
      const { x, y, turn } = berthOf(dock);
      const mesh = new Mesh(this.geometry, this.material);
      mesh.visible = false;
      mesh.position.set(x, -y, 0);
      mesh.rotation.z = turn;
      scene.add(mesh);
      return mesh;
    });
  }

  /** Chaque image : `x`, `y` la caméra (px de la carte), `time` en secondes */
  update(x: number, y: number, time: number) {
    let k = 0;
    for (const boat of this.boats) {
      boat.visible =
        k <= this.count &&
        Math.hypot(boat.position.x - x, -boat.position.y - y) < SEEN;
      const t = time + k++ * 2.1;
      boat.position.z = 0.7 * Math.sin(t * 1.1);
      boat.rotation.x = 0.018 * Math.sin(t * 0.9 + 1);
      boat.rotation.y = 0.03 * Math.sin(t * 0.7);
    }
  }

  dispose() {
    for (const boat of this.boats) {
      boat.removeFromParent();
    }
    this.geometry.dispose();
    this.material.dispose();
  }
}
