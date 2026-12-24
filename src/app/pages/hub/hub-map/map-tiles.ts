import type { MapPen } from "./map-secrets";

/**
 * L'image de la grande carte en TUILES (tools/hub/painted_map.py) : la même île à
 * plusieurs finesses, chacune découpée en carrés. On ne charge que les carrés qu'on
 * voit, à la finesse de l'écran ; en attendant, la finesse d'avant, étirée. Peu de
 * carrés gardés en mémoire (KEPT) : les plus anciens rendus d'abord.
 */

/** La pleine mer, unie : ses carrés n'existent pas (painted_map.py DEEP_SEA) */
export const SEA = "rgb(32, 96, 164)";
/** Un pixel de l'image étalé sur tant de pixels d'écran au plus, avant la suivante */
const STRETCH = 1.35;
/** Les carrés gardés (1 Mo chacun une fois décodé) */
export const KEPT = 64;

export interface MapLevel {
  /** Px de carte par pixel de l'image */
  scale: number;
  /** Les carrés qui existent (« colonne-ligne ») */
  tiles: readonly string[];
}

/** La finesse à charger, `scale` : pixels d'écran par px de carte */
export function levelFor(
  levels: readonly MapLevel[],
  scale: number
): MapLevel | undefined {
  // (de la plus grossière à la plus fine)
  return levels.find((l) => l.scale * scale <= STRETCH) ?? levels.at(-1);
}

/** Les carrés d'une finesse dans un cadre (px de carte), ceux du milieu d'abord */
export function tilesIn(
  level: MapLevel,
  size: number,
  [x0, y0, x1, y1]: readonly [number, number, number, number]
): string[] {
  const side = size * level.scale;
  const cx = (x0 + x1) / 2 / side - 0.5;
  const cy = (y0 + y1) / 2 / side - 0.5;
  const out: { key: string; far: number }[] = [];
  for (const key of level.tiles) {
    const [column, row] = key.split("-").map(Number);
    if (
      column * side < x1 &&
      (column + 1) * side > x0 &&
      row * side < y1 &&
      (row + 1) * side > y0
    ) {
      out.push({ key, far: Math.hypot(column - cx, row - cy) });
    }
  }
  return out.sort((a, b) => a.far - b.far).map((t) => t.key);
}

export class MapTiles {
  /** Le plus récemment dessiné en dernier */
  private readonly images = new Map<string, HTMLImageElement>();

  constructor(
    private readonly size: number,
    private readonly levels: readonly MapLevel[],
    private readonly url: (path: string) => string,
    /** Un carré arrivé : à redessiner */
    private readonly ready: () => void
  ) {}

  draw(pen: MapPen, width: number, height: number) {
    const [ox, oy] = pen.at(0, 0);
    const box = [
      -ox / pen.scale,
      -oy / pen.scale,
      (width - ox) / pen.scale,
      (height - oy) / pen.scale,
    ] as const;
    const wanted = levelFor(this.levels, pen.scale);
    if (!wanted) {
      return;
    }
    // (la plus grossière toujours là, dessous : jamais de trou)
    const shown = this.levels.slice(0, this.levels.indexOf(wanted) + 1);
    const keys = tilesIn(wanted, this.size, box);
    const complete = keys.every((key) => loaded(this.get(wanted, key)));
    pen.ctx.imageSmoothingEnabled = true;
    pen.ctx.imageSmoothingQuality = "medium";
    for (const level of shown) {
      if (level !== wanted && complete) {
        continue;
      }
      for (const key of tilesIn(level, this.size, box)) {
        const image =
          level === wanted || level === this.levels[0]
            ? this.get(level, key)
            : this.images.get(path(level, key));
        if (image && loaded(image)) {
          this.paint(pen, level, key, image);
        }
      }
    }
    this.forget();
  }

  /** Tout lâché (la carte fermée) */
  dispose() {
    for (const image of this.images.values()) {
      image.onload = null;
      image.src = "";
    }
    this.images.clear();
  }

  private paint(
    { ctx, at }: MapPen,
    level: MapLevel,
    key: string,
    image: HTMLImageElement
  ) {
    const [column, row] = key.split("-").map(Number);
    const side = this.size * level.scale;
    const x = column * side;
    const y = row * side;
    // (au pixel près : pas de fente entre deux carrés)
    const [x0, y0] = at(x, y).map(Math.round);
    const [x1, y1] = at(
      x + image.naturalWidth * level.scale,
      y + image.naturalHeight * level.scale
    ).map(Math.round);
    ctx.drawImage(image, x0, y0, x1 - x0, y1 - y0);
  }

  private get(level: MapLevel, key: string): HTMLImageElement {
    const id = path(level, key);
    let image = this.images.get(id);
    if (image) {
      this.images.delete(id);
    } else {
      image = new Image();
      image.decoding = "async";
      image.onload = () => this.ready();
      image.src = this.url(id);
    }
    this.images.set(id, image);
    return image;
  }

  private forget() {
    for (const [id, image] of this.images) {
      if (this.images.size <= KEPT) {
        return;
      }
      image.onload = null;
      image.src = "";
      this.images.delete(id);
    }
  }
}

const path = (level: MapLevel, key: string) => `${level.scale}/${key}.webp`;
const loaded = (image: HTMLImageElement) =>
  image.complete && image.naturalWidth > 0;
