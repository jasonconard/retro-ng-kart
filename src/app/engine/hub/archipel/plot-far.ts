/**
 * Une île construite vue de loin : de la côte de la grande île, d'une île voisine, du
 * ciel (l'accueil de l'archipel). Un seul maillage par île, son relief au pas de 32 px
 * et ses décors réduits à quelques facettes, dans le matériau du relief lointain
 * (hub-far.ts) : un appel de dessin, rien à compiler. Sa piste : les tabliers
 * lointains de hub-decks.ts.
 */
import { type Material, Mesh, type Scene } from "three";
import { FarFacets, farColor, farGround } from "../hub-far";
import type { IslandInfo, LocalRegion } from "../island";
import type { Decor } from "./decor";
import { type DecorFamily, decorInfo } from "./decor-catalog";
import { GRASS, type Land, heightOf } from "./land";
import type { PlotBase } from "./track-line";

/** Un point sur deux de sa grille (16 px) */
const STEP = 2;

/** Un décor vu de loin, vu du ciel : sa couleur ; null : trop petit, rien */
const COLORS: Record<DecorFamily, string | null> = {
  trees: "#3f7f3c",
  rocks: "#8b877f",
  houses: "#b4503c",
  flowers: null,
  party: "#e0ab45",
  trackside: null,
  big: "#7d6a63",
};
/** Certains arbres ont leur couleur à eux */
const OWN: Record<string, string> = {
  sakura: "#e58fb4",
  snowPine: "#8fb0a6",
  autumnTree: "#c9722f",
  ghostTree: "#a9bccb",
  deadTree: "#6d6058",
  toadstool: "#cf4436",
  giantShroom: "#7a58d8",
  dwarfBirch: "#b3622f",
};
const WALL = "#eadfc4";

export const farDecorColor = (kind: string): string | null =>
  OWN[kind] ?? COLORS[decorInfo(kind).family];

const rgb = (hex: string) =>
  farColor([1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)));

type Point = readonly [number, number, number];
type Ring = readonly Point[];

/** Un anneau à `sides` côtés autour d'un point (repères du monde : y vers le nord) */
const ringAt = (
  x: number,
  y: number,
  z: number,
  radius: number,
  sides: number,
  turn = 0
): Ring =>
  Array.from({ length: sides }, (_, k) => {
    const angle = turn + (k / sides) * 2 * Math.PI;
    return [
      x + Math.cos(angle) * radius,
      y + Math.sin(angle) * radius,
      z,
    ] as const;
  });

function wall(
  facets: FarFacets,
  low: Ring,
  high: Ring,
  color: readonly number[]
) {
  for (let k = 0; k < low.length; k++) {
    const n = (k + 1) % low.length;
    facets.add([low[k], low[n], high[n]], color);
    facets.add([low[k], high[n], high[k]], color);
  }
}

function cone(
  facets: FarFacets,
  low: Ring,
  top: Point,
  color: readonly number[]
) {
  for (let k = 0; k < low.length; k++) {
    facets.add([low[k], low[(k + 1) % low.length], top], color);
  }
}

/** Un décor en quelques facettes : une couronne, un caillou, un toit, une tour */
function farDecor(
  facets: FarFacets,
  one: Decor,
  x: number,
  y: number,
  z: number
) {
  const color = farDecorColor(one.kind);
  if (!color) {
    return;
  }
  const info = decorInfo(one.kind);
  const reach = info.reach * one.scale;
  const high = info.high * one.scale;
  const tint = rgb(color);
  const turn = (-one.dir * Math.PI) / 180;
  switch (info.family) {
    case "trees": {
      const crown = ringAt(x, y, z + high * 0.42, reach * 0.85, 6, turn);
      cone(facets, crown, [x, y, z + high], tint);
      cone(facets, crown, [x, y, z], tint);
      return;
    }
    case "houses": {
      const low = ringAt(x, y, z - 2, reach * 0.8, 4, turn + Math.PI / 4);
      const eaves = low.map(([px, py]) => [px, py, z + high * 0.5] as const);
      wall(facets, low, eaves, rgb(WALL));
      cone(facets, eaves, [x, y, z + high], tint);
      return;
    }
    case "rocks": {
      const low = ringAt(x, y, z - 2, reach * 0.9, 5, turn);
      cone(facets, low, [x, y, z + high], tint);
      return;
    }
    default: {
      const low = ringAt(x, y, z - 2, reach * 0.7, 6, turn);
      const top = ringAt(x, y, z + high * 0.7, reach * 0.5, 6, turn);
      wall(facets, low, top, tint);
      cone(facets, top, [x, y, z + high], tint);
    }
  }
}

/** Le maillage d'une île : son terrain au format d'une région (plot.ts), ses décors */
export function farPlot(
  info: IslandInfo,
  base: PlotBase,
  region: LocalRegion,
  land: Land,
  decor: readonly Decor[]
) {
  const facets = new FarFacets();
  const points = info.region / STEP + 1;
  const side = info.region + 1;
  const count = points * points;
  const heights = new Int16Array(count);
  const attrs = new Uint16Array(count);
  for (let k = 0; k < count; k++) {
    const at = Math.floor(k / points) * STEP * side + (k % points) * STEP;
    heights[k] = region.heights[at];
    attrs[k] = region.attrs[at];
  }
  const half = (info.region * info.cell) / 2;
  const cell = STEP * info.cell;
  const grid = {
    cols: points,
    rows: points,
    heights,
    attrs,
    px: (a: number) => base.x - half + a * cell,
    py: (b: number) => base.y - half + b * cell,
  };
  farGround(info, facets, grid, true);
  const place = (one: Decor) =>
    farDecor(
      facets,
      one,
      base.x + one.x,
      -(base.y + one.y),
      base.h - GRASS + heightOf(land, one.x, one.y)
    );
  decor.forEach((one) => place(one));
  // (les palmiers de la plage)
  const palm = info.propTypes.indexOf("palm");
  for (const [type, x, y, scale, dir] of region.props) {
    if (
      type === palm &&
      !decor.some((one) => near(one, x - base.x, y - base.y))
    ) {
      place({
        id: 0,
        kind: "palm",
        variant: 0,
        x: x - base.x,
        y: y - base.y,
        dir,
        scale: scale / 100,
      });
    }
  }
  return facets.geometry();
}

const near = (one: Decor, x: number, y: number) =>
  Math.abs(one.x - x) <= 1 && Math.abs(one.y - y) <= 1;

/**
 * Une île achetée sort de l'eau : d'aussi bas (px), en autant de secondes ; passé cette
 * part du temps, ses rives sont hors de l'eau
 */
const RISE = { depth: 60, time: 1.6, out: 0.45 };

/** Les îles à soi, dessinées dans la passe lointaine */
export class PlotsFar {
  private readonly meshes: (Mesh | null)[] = [];
  /** L'île qui sort de l'eau, depuis quand (s ; -1 : pas encore), où elle en est (0..1) */
  private readonly rising = { at: -1, from: -1, share: 0 };

  constructor(
    private readonly scene: Scene,
    private readonly material: Material
  ) {}

  /** Cette île (son rang) refaite ; `drop` : enlevée */
  lay(at: number, geometry: Mesh["geometry"]) {
    this.drop(at);
    const mesh = new Mesh(geometry, this.material);
    this.meshes[at] = mesh;
    this.scene.add(mesh);
  }

  /** Cette île sort de l'eau, dès qu'elle est dessinée */
  rise(at: number) {
    this.rising.at = at;
    this.rising.from = -1;
    this.rising.share = 0;
  }

  /** Ses rives sont hors de l'eau : l'écume peut les suivre */
  emerged(at: number): boolean {
    const { rising } = this;
    return rising.at !== at || !this.meshes[at] || rising.share >= RISE.out;
  }

  /**
   * Chaque image : `x`, `y` la caméra (repères du monde), le relief proche dessiné
   * jusqu'à `hole` px d'elle, `now` en secondes
   */
  update(x: number, y: number, hole: number, range: number, now: number) {
    const { rising } = this;
    for (let k = 0; k < this.meshes.length; k++) {
      const mesh = this.meshes[k];
      if (!mesh) {
        continue;
      }
      const { center, radius } = mesh.geometry.boundingSphere;
      const distance = Math.hypot(center.x - x, center.y - y);
      mesh.visible = distance + radius > hole && distance - radius < range;
      if (rising.at === k) {
        if (rising.from < 0) {
          rising.from = now;
        }
        const t = Math.min(1, (now - rising.from) / RISE.time);
        rising.share = t;
        mesh.position.z = -RISE.depth * (1 - t) ** 3;
        if (t === 1) {
          rising.at = -1;
        }
      }
    }
  }

  drop(at: number) {
    const mesh = this.meshes[at];
    mesh?.removeFromParent();
    mesh?.geometry.dispose();
    this.meshes[at] = null;
  }

  dispose() {
    for (let k = 0; k < this.meshes.length; k++) {
      this.drop(k);
    }
  }
}
