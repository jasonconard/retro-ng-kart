import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Material,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  DoubleSide,
} from "three";
import type { KrakenSea } from "./kraken-sea";

/**
 * L'eau du Kraken dessinée : un carré de facettes à la place de la mer de l'île (qui
 * n'est plus dessinée là : HubWater.apart), avec sa matière à elle. Ses hauteurs sont
 * celles où roule le kart (kraken-sea.ts), refaites à chaque image : le tourbillon et
 * les vagues géantes se voient là où ils se sentent.
 */

const CELL = 18;
/** Autour de l'arène : la mer ôtée, puis le carré qui passe dessous son bord (px) */
export const APART = 34;
const OVERLAP = 96;
/** Sous la mer de l'île au bord : jamais deux surfaces l'une dans l'autre */
const UNDER = 0.9;

/** La boîte où la mer de l'île n'est pas dessinée (carte : x0, y0, x1, y1) */
export function apartBox(arena: {
  x: number;
  y: number;
  radius: number;
}): [number, number, number, number] {
  const half = arena.radius + APART;
  return [arena.x - half, arena.y - half, arena.x + half, arena.y + half];
}

export class KrakenWater {
  readonly mesh: Mesh;
  private readonly heights: Float32Array;
  private readonly spots: BufferAttribute;
  private readonly count: number;
  private readonly x0: number;
  private readonly y0: number;
  private readonly keep: number;

  constructor(
    parent: Object3D,
    private readonly sea: KrakenSea,
    /** Celle des rivières de l'île (HubWater.material) : la même eau, sans vagues */
    material: Material
  ) {
    const { x, y, radius } = sea.arena;
    this.keep = radius + APART;
    const half = this.keep + OVERLAP;
    const cells = Math.ceil((half * 2) / CELL);
    this.count = cells + 1;
    this.x0 = x - (cells * CELL) / 2;
    this.y0 = y - (cells * CELL) / 2;
    this.heights = new Float32Array(this.count * this.count);
    const spots = new Float32Array(this.count * this.count * 3);
    const index: number[] = [];
    for (let j = 0; j < this.count; j++) {
      for (let i = 0; i < this.count; i++) {
        const k = j * this.count + i;
        spots[k * 3] = this.x0 + i * CELL;
        spots[k * 3 + 1] = -(this.y0 + j * CELL);
        if (i < cells && j < cells) {
          const below = k + this.count;
          index.push(k, below, below + 1, k, below + 1, k + 1);
        }
      }
    }
    const geometry = new BufferGeometry();
    this.spots = new BufferAttribute(spots, 3);
    this.spots.setUsage(DynamicDrawUsage);
    geometry.setAttribute("position", this.spots);
    // (la même houle qu'autour, dessinée : ses creux sombres, ses crêtes claires ;
    // sans elle, l'eau unie de l'arène se découpait dans la mer au bord du dôme)
    geometry.setAttribute(
      "hubSwell",
      new BufferAttribute(new Float32Array(this.count * this.count).fill(1), 1)
    );
    geometry.setIndex(index);
    this.mesh = new Mesh(geometry, material);
    this.mesh.name = "kraken-water";
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }

  update() {
    const { sea, heights, spots, count } = this;
    const { x, y } = sea.arena;
    const array = spots.array as Float32Array;
    for (let j = 0, k = 0; j < count; j++) {
      const py = this.y0 + j * CELL;
      const offY = Math.abs(py - y) - this.keep;
      for (let i = 0; i < count; i++, k++) {
        const px = this.x0 + i * CELL;
        // (vue d'en dessous : un plafond presque calme)
        const high = sea.deep
          ? -1.5 + sea.base(px, py) * 0.25
          : sea.surface(px, py);
        heights[k] = high;
        const out = Math.max(offY, Math.abs(px - x) - this.keep);
        array[k * 3 + 2] =
          out > 0 ? high - UNDER * Math.min(1, out / CELL) : high;
      }
    }
    spots.needsUpdate = true;
  }

  /** La surface telle que dessinée en (x, y) : ce qu'on pose dessus la suit */
  at(x: number, y: number): number {
    const last = this.count - 1.001;
    const u = Math.min(last, Math.max(0, (x - this.x0) / CELL));
    const v = Math.min(last, Math.max(0, (y - this.y0) / CELL));
    const i = Math.floor(u);
    const j = Math.floor(v);
    const k = j * this.count + i;
    const h = this.heights;
    const a = h[k] + (h[k + 1] - h[k]) * (u - i);
    const b =
      h[k + this.count] + (h[k + this.count + 1] - h[k + this.count]) * (u - i);
    return a + (b - a) * (v - j);
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
  }
}

/**
 * Des marques posées sur l'eau ou sur le fond (bandes, anneaux) : toutes celles d'une
 * couleur dans un seul maillage, rempli à chaque image
 */
export class Marks {
  readonly mesh: Mesh;
  private readonly spots: BufferAttribute;
  private readonly array: Float32Array;
  private used = 0;

  constructor(
    parent: Object3D,
    color: string,
    opacity: number,
    order: number,
    private readonly heightAt: (x: number, y: number) => number,
    private readonly lift: number,
    /** Ses facettes, au plus */
    private readonly max = 420
  ) {
    this.array = new Float32Array(max * 18);
    this.spots = new BufferAttribute(this.array, 3);
    this.spots.setUsage(DynamicDrawUsage);
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", this.spots);
    this.mesh = new Mesh(
      geometry,
      new MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        side: DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      })
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    parent.add(this.mesh);
  }

  get material(): MeshBasicMaterial {
    return this.mesh.material as MeshBasicMaterial;
  }

  begin() {
    this.used = 0;
  }

  private point(k: number, x: number, y: number) {
    const { array } = this;
    array[k] = x;
    array[k + 1] = -y;
    array[k + 2] = this.heightAt(x, y) + this.lift;
  }

  /** Une facette : ses quatre coins dans l'ordre (carte, px) */
  quad(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    cx: number,
    cy: number,
    dx: number,
    dy: number
  ) {
    if (this.used >= this.max) {
      return;
    }
    const k = this.used++ * 18;
    const { array } = this;
    this.point(k, ax, ay);
    this.point(k + 3, bx, by);
    this.point(k + 6, cx, cy);
    array.copyWithin(k + 9, k, k + 3);
    array.copyWithin(k + 12, k + 6, k + 9);
    this.point(k + 15, dx, dy);
  }

  /** Une bande partie de (x, y), vers (sin, cos) de `angle`, de `from` à `to` */
  strip(
    x: number,
    y: number,
    angle: number,
    from: number,
    to: number,
    side0: number,
    side1: number,
    parts = 14
  ) {
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    for (let k = 0; k < parts; k++) {
      const a = from + ((to - from) * k) / parts;
      const b = from + ((to - from) * (k + 1)) / parts;
      this.quad(
        x + sin * a + cos * side0,
        y + cos * a - sin * side0,
        x + sin * b + cos * side0,
        y + cos * b - sin * side0,
        x + sin * b + cos * side1,
        y + cos * b - sin * side1,
        x + sin * a + cos * side1,
        y + cos * a - sin * side1
      );
    }
  }

  /** Un anneau autour de (x, y) ; `share` : son épaisseur à cet angle (0..1) */
  ring(
    x: number,
    y: number,
    inner: number,
    outer: number,
    parts = 22,
    share: ((angle: number) => number) | null = null
  ) {
    for (let k = 0; k < parts; k++) {
      const a = (k / parts) * Math.PI * 2;
      const b = ((k + 1) / parts) * Math.PI * 2;
      const wide = share ? share((a + b) / 2) : 1;
      if (wide <= 0.02) {
        continue;
      }
      const mid = (inner + outer) / 2;
      const low = mid - (mid - inner) * wide;
      const high = mid + (outer - mid) * wide;
      const sa = Math.sin(a);
      const ca = Math.cos(a);
      const sb = Math.sin(b);
      const cb = Math.cos(b);
      this.quad(
        x + sa * low,
        y + ca * low,
        x + sb * low,
        y + cb * low,
        x + sb * high,
        y + cb * high,
        x + sa * high,
        y + ca * high
      );
    }
  }

  end() {
    this.mesh.visible = this.used > 0;
    this.mesh.geometry.setDrawRange(0, this.used * 6);
    this.spots.needsUpdate = true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
