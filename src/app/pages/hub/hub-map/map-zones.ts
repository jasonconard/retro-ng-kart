import { CARNET_REGIONS } from "../../../engine/hub/carnet/carnet-catalog";
import type { MapPen } from "./map-secrets";
import type { MapLevel } from "./map-tiles";

/**
 * Les ZONES sur la grande carte, comme sur un plan : leurs frontières en tirets, leur
 * nom en grand carte entière, effacé en s'approchant (les lieux prennent le relais) ;
 * de plus près, en pointillé, les limites des paysages d'une même zone. Calculées une
 * fois avec l'image (tools/hub/map_zones.py).
 */

export interface MapZone {
  id: string;
  /** Où écrire son nom (px de carte), la place autour */
  x: number;
  y: number;
  room: number;
}

/** map/index.json (painted_map.py) */
export interface MapIndex {
  size: number;
  levels: readonly MapLevel[];
  zones: readonly MapZone[];
  /** Des lignes à plat : x, y, x, y… (px de carte) */
  borders: readonly (readonly number[])[];
  edges: readonly (readonly number[])[];
}

/** Les noms des zones : pleins jusqu'au premier zoom, partis au second */
export const ZONE_FADE = [2.6, 4] as const;
/** Les limites des paysages : à partir de ce zoom */
export const EDGE_ZOOM = 2.2;
/** La taille des noms (px CSS), la largeur d'une lettre (part de la taille) */
const LETTERS = [12, 24] as const;
const LETTER_WIDTH = 0.78;
/** Un nom plus petit que ça : sur deux lignes */
const READABLE = 15;

const longest = (text: string) =>
  Math.max(...text.split("\n").map((line) => line.length));
const fit = (text: string, wide: number) =>
  Math.min(
    LETTERS[1],
    Math.max(LETTERS[0], wide / (longest(text) * LETTER_WIDTH))
  );

/** Un nom coupé à l'espace la plus proche de son milieu (jamais après « La ») */
function twoLines(name: string): string {
  const cuts = [...name.matchAll(/ /g)]
    .map((m) => m.index)
    .filter((at) => at > 3);
  const cut = cuts.reduce(
    (best, at) =>
      Math.abs(at - name.length / 2) < Math.abs(best - name.length / 2)
        ? at
        : best,
    -1
  );
  return cut < 0 ? name : `${name.slice(0, cut)}\n${name.slice(cut + 1)}`;
}

export interface ZoneName {
  id: string;
  name: string;
  sx: number;
  sy: number;
  size: number;
  opacity: number;
  /** Sa boîte à l'écran : gauche, haut, droite, bas */
  box: [number, number, number, number];
}

/** Les noms à écrire ; `scale` : px CSS par px de carte */
export function zoneNames(
  zones: readonly MapZone[],
  zoom: number,
  scale: number,
  project: (x: number, y: number) => [number, number]
): ZoneName[] {
  const [full, gone] = ZONE_FADE;
  const opacity = Math.min(1, (gone - zoom) / (gone - full));
  if (opacity <= 0) {
    return [];
  }
  return zones.flatMap((zone) => {
    const region = CARNET_REGIONS.find((r) => r.id === zone.id);
    if (!region) {
      return [];
    }
    // (sur une ligne s'il y tient assez grand, sinon sur deux)
    const wide = 2 * zone.room * scale;
    const lines = twoLines(region.name);
    const name =
      fit(region.name, wide) >= READABLE ||
      longest(lines) === longest(region.name)
        ? region.name
        : lines;
    const size = fit(name, wide);
    const half = (longest(name) * LETTER_WIDTH * size) / 2;
    const tall = (name.split("\n").length * size) / 2 + size * 0.2;
    const [sx, sy] = project(zone.x, zone.y);
    return [
      {
        id: zone.id,
        name,
        sx,
        sy,
        size,
        opacity,
        box: [sx - half, sy - tall, sx + half, sy + tall],
      },
    ];
  });
}

/** Les frontières, prêtes à tracer (en px de carte) */
export class ZoneLines {
  private readonly borders: Path2D;
  private readonly edges: Path2D;

  constructor(index: Pick<MapIndex, "borders" | "edges">) {
    this.borders = trace(index.borders);
    this.edges = trace(index.edges);
  }

  draw({ ctx, at, scale, ratio, zoom }: MapPen) {
    const [ox, oy] = at(0, 0);
    // (l'épaisseur et les tirets les mêmes à l'écran, quel que soit le zoom)
    const px = ratio / scale;
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    if (zoom >= EDGE_ZOOM) {
      ctx.setLineDash([1 * px, 5 * px]);
      ctx.lineWidth = 1.8 * px;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.6)";
      ctx.stroke(this.edges);
    }
    ctx.setLineDash([]);
    ctx.lineWidth = 4 * px;
    ctx.strokeStyle = "rgba(10, 18, 34, 0.4)";
    ctx.stroke(this.borders);
    ctx.setLineDash([9 * px, 6 * px]);
    ctx.lineWidth = 2 * px;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
    ctx.stroke(this.borders);
    ctx.restore();
  }
}

function trace(lines: readonly (readonly number[])[]): Path2D {
  const path = new Path2D();
  for (const line of lines) {
    path.moveTo(line[0], line[1]);
    for (let k = 2; k < line.length; k += 2) {
      path.lineTo(line[k], line[k + 1]);
    }
  }
  return path;
}
