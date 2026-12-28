import type { IslandGlow } from "./island";

/**
 * Les lueurs posées par le joueur sur ses îles construites (archipel/plot-light.ts),
 * ajoutées à la carte des lueurs de l'île (hub-light.ts HUB_GLOW) : ses cases sont dans
 * la même image, à la suite des autres. Un point du sol lit toujours une seule case : le
 * rendu ne coûte rien de plus, quel que soit le nombre de lampes.
 */

/** Une flaque de lumière : son milieu (px de la carte), sa couleur (sRGB 0..255) */
export interface Glow {
  x: number;
  y: number;
  color: readonly [number, number, number];
  /** 1 : une lanterne */
  power: number;
  /** Son étalement (px) : elle s'éteint à trois fois autant */
  spread: number;
}

/** Une place qui aura ses lueurs (px de la carte) */
export interface GlowArea {
  x: number;
  y: number;
  /** Sa demi-largeur */
  half: number;
}

type Tiles = NonNullable<IslandGlow["tiles"]>;

/** La lumière au plus (linéaire), son exposition : un peu plus que celles de l'île */
const STRONGEST = 0.66;
const EXPOSURE = 2.3;
const GAMMA = 2.2;
/** Un pixel de l'image, sur la carte (px) */
const cellOf = (tiles: Tiles, side: number) =>
  tiles.size / (side - 2 * tiles.gutter);
/** Le bord d'une flaque : ce qu'il en reste à trois étalements, retiré partout */
const RIM = Math.exp(-4.5);

export class PlotGlows {
  /** L'index des cases, agrandi vers le sud jusqu'à la dernière île */
  readonly rows: number;
  readonly index: number[];
  /** L'image agrandie de leurs cases (RGBA) */
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8Array;
  private readonly base: Uint8Array;
  private readonly side: number;
  /** Les cases de chaque place */
  private readonly areas: number[][];
  private readonly glows: (readonly Glow[])[];

  /** `image` : les pixels de l'image de l'île (RGBA) */
  constructor(
    private readonly tiles: Tiles,
    image: { width: number; height: number; data: ArrayLike<number> },
    areas: readonly GlowArea[]
  ) {
    const { size, columns, across } = tiles;
    this.side = image.width / across;
    const span = (from: number, half: number, most: number) =>
      [
        Math.max(0, Math.floor((from - half) / size)),
        Math.min(most, Math.floor((from + half) / size)),
      ] as const;
    this.rows = Math.max(
      tiles.rows,
      ...areas.map(({ y, half }) => Math.floor((y + half) / size) + 1)
    );
    this.index = [...tiles.index];
    while (this.index.length < this.rows * columns) {
      this.index.push(0);
    }
    const before = Math.round(image.height / this.side) * across;
    let slot = before;
    // (une case déjà éclairée garde la sienne : ses lueurs s'y ajoutent)
    this.areas = areas.map(({ x, y, half }) => {
      const mine: number[] = [];
      const [u0, u1] = span(x, half, columns - 1);
      const [v0, v1] = span(y, half, this.rows - 1);
      for (let v = v0; v <= v1; v++) {
        for (let u = u0; u <= u1; u++) {
          const at = v * columns + u;
          this.index[at] ||= slot++;
          mine.push(at);
        }
      }
      return mine;
    });
    this.glows = areas.map(() => []);
    this.width = image.width;
    this.height =
      image.height + Math.ceil((slot - before) / across) * this.side;
    this.base = new Uint8Array(this.width * this.height * 4);
    this.base.set(image.data);
    for (let k = 3; k < this.base.length; k += 4) {
      this.base[k] = 255;
    }
    this.pixels = new Uint8Array(this.base);
  }

  /** Les lueurs d'une place refaites ; false : les mêmes qu'avant */
  lay(area: number, glows: readonly Glow[]): boolean {
    if (JSON.stringify(glows) === JSON.stringify(this.glows[area])) {
      return false;
    }
    this.glows[area] = glows;
    // (deux îles voisines partagent des cases : les lueurs des deux)
    const all = this.glows.flat();
    for (const at of this.areas[area]) {
      this.paint(at, all);
    }
    return true;
  }

  private paint(at: number, glows: readonly Glow[]) {
    const { tiles, side, width, base, pixels } = this;
    const { columns, across, gutter, size } = tiles;
    const cell = cellOf(tiles, side);
    const slot = this.index[at];
    const [px, py] = [(slot % across) * side, Math.floor(slot / across) * side];
    const x0 = (at % columns) * size + (0.5 - gutter) * cell;
    const y0 = Math.floor(at / columns) * size + (0.5 - gutter) * cell;
    const last = (side - 1) * cell;
    const near = glows.filter(
      ({ x, y, spread }) =>
        x > x0 - spread * 3 &&
        x < x0 + last + spread * 3 &&
        y > y0 - spread * 3 &&
        y < y0 + last + spread * 3
    );
    const sum = [0, 0, 0];
    for (let j = 0; j < side; j++) {
      for (let i = 0; i < side; i++) {
        sum.fill(0);
        for (const { x, y, color, power, spread } of near) {
          const away =
            ((x0 + i * cell - x) ** 2 + (y0 + j * cell - y) ** 2) /
            (2 * spread * spread);
          const light = Math.max(0, Math.exp(-away) - RIM) * power;
          for (let c = 0; light > 0 && c < 3; c++) {
            sum[c] += light * (color[c] / 255) ** GAMMA;
          }
        }
        const to = ((py + j) * width + px + i) * 4;
        for (let c = 0; c < 3; c++) {
          const was = (base[to + c] / 255) ** GAMMA;
          const more = STRONGEST * (1 - Math.exp(-sum[c] * EXPOSURE));
          pixels[to + c] =
            more > 0
              ? Math.round((1 - (1 - was) * (1 - more)) ** (1 / GAMMA) * 255)
              : base[to + c];
        }
      }
    }
  }
}
