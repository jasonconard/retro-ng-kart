import {
  BufferGeometry,
  CanvasTexture,
  ClampToEdgeWrapping,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  RepeatWrapping,
  Scene,
} from "three";
import { CircuitConveyor } from "../models/circuit";
import { MAX_SPEED_BASE, MAX_SPEED_PER_STAT } from "../services/driver.service";

/** Map px between two chevrons along a belt */
export const PERIOD = 36;
/** Map px between two points of a belt's strip (following the relief) */
const CELL = 8;
/** Over the ground (world units), drawn in front of it */
const LIFT = 0.35;
/** The arrows' speed along the belt (map px per second) */
const SPEED = 48;
/** The texture's size (pixels): across, along (one chevron) */
const TEX_W = 16;
const TEX_H = 18;
/** The arrows' paint, the slats' shadow (dimmed: under a tunnel's roof) */
const ARROW = "#e8bc30";
const SLAT = "rgba(0, 0, 0, 0.35)";

/** What a belt's push needs of a kart */
export interface BeltKart {
  x: number;
  y: number;
  difficulty: number;
  driver: { stats: { speed: number } };
}

/** The kart (on the ground) is on the belt's rectangle (map px) */
export function onBelt(belt: CircuitConveyor, x: number, y: number): boolean {
  return (
    x >= belt.x &&
    x < belt.x + belt.width &&
    y >= belt.y &&
    y < belt.y + belt.height
  );
}

/**
 * The belt's push on a kart this tick (map px), null off it: its way (dx, dy), or with
 * a `boost` that share of the kart's own top speed its way. Against it, the kart is
 * held back (a brake); with it, carried faster. The races' and the hub's.
 */
export function beltPush(
  belt: CircuitConveyor,
  racer: BeltKart
): [number, number] | null {
  if (!onBelt(belt, racer.x, racer.y)) {
    return null;
  }
  if (!belt.boost) {
    return [belt.dx, belt.dy];
  }
  const way = Math.hypot(belt.dx, belt.dy) || 1;
  const push =
    (belt.boost *
      (MAX_SPEED_BASE + MAX_SPEED_PER_STAT * racer.driver.stats.speed)) /
    racer.difficulty /
    way;
  return [belt.dx * push, belt.dy * push];
}

/**
 * The belts drawing their arrows (`arrows`): a strip over the belt following the
 * relief, chevrons pointing the way it pushes and running that way (the texture's
 * offset moved each frame: no shader). The others are painted in the map.
 */
export class Belts {
  private readonly texture: CanvasTexture;
  private readonly material: MeshBasicMaterial;
  private readonly meshes: Mesh[] = [];

  constructor(
    private readonly scene: Scene,
    belts: CircuitConveyor[],
    heightAt: (x: number, y: number) => number,
    /** The arrows' brightness (0..1: under a roof, dimmer) */
    private readonly light = 1
  ) {
    this.texture = Belts.arrowTexture();
    this.material = new MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.material.color.setScalar(light);
    for (const belt of belts) {
      const mesh = new Mesh(Belts.strip(belt, heightAt), this.material);
      this.meshes.push(mesh);
      scene.add(mesh);
    }
  }

  static wanted(belts: CircuitConveyor[] | undefined): CircuitConveyor[] {
    return (belts ?? []).filter((belt) => belt.arrows);
  }

  /** The arrows dimmed by the hour (the hub's night: a share of their brightness) */
  setLight(share: number) {
    this.material.color.setScalar(this.light * share);
  }

  /** Every frame: the arrows run the belts' way */
  render(now: number) {
    this.texture.offset.y = -((((now / 1000) * SPEED) / PERIOD) % 1);
  }

  dispose() {
    for (const mesh of this.meshes) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
    }
    this.material.dispose();
    this.texture.dispose();
  }

  /**
   * The belt's strip: a grid of CELL px over its rectangle, on the ground; its texture
   * across the belt (u) and along the way it pushes (v, one chevron per PERIOD)
   */
  static strip(
    belt: CircuitConveyor,
    heightAt: (x: number, y: number) => number
  ): BufferGeometry {
    const length = Math.hypot(belt.dx, belt.dy) || 1;
    const ax = belt.dx / length;
    const ay = belt.dy / length;
    const cx = belt.x + belt.width / 2;
    const cy = belt.y + belt.height / 2;
    // (the width across the push)
    const across = Math.abs(ax) * belt.height + Math.abs(ay) * belt.width;
    const cols = Math.max(1, Math.ceil(belt.width / CELL));
    const rows = Math.max(1, Math.ceil(belt.height / CELL));
    const positions: number[] = [];
    const uvs: number[] = [];
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const x = belt.x + (belt.width * i) / cols;
        const y = belt.y + (belt.height * j) / rows;
        positions.push(x, -y, heightAt(x, y) + LIFT);
        const along = (x - cx) * ax + (y - cy) * ay;
        const side = (x - cx) * -ay + (y - cy) * ax;
        uvs.push(side / across + 0.5, along / PERIOD);
      }
    }
    const index: number[] = [];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = j * (cols + 1) + i;
        const b = a + 1;
        const c = a + cols + 1;
        const d = c + 1;
        index.push(a, c, b, b, c, d);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
    geometry.setIndex(index);
    return geometry;
  }

  /**
   * A chevron pointing up the texture (the push's way), the slats across, pixel art;
   * over a `background` (the hub's boost pads, hub-boost.ts), else see-through
   */
  static arrowTexture(background?: string): CanvasTexture {
    const canvas = document.createElement("canvas");
    canvas.width = TEX_W;
    canvas.height = TEX_H;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      if (background) {
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, TEX_W, TEX_H);
      }
      ctx.fillStyle = SLAT;
      for (let y = 0; y < TEX_H; y += 3) {
        ctx.fillRect(0, y, TEX_W, 1);
      }
      ctx.fillStyle = ARROW;
      // (the canvas' top is the texture's far end: the apex there)
      for (let x = 2; x < TEX_W - 2; x++) {
        const y = 4 + Math.round(Math.abs(x + 0.5 - TEX_W / 2) * 0.8);
        ctx.fillRect(x, y, 1, 3);
      }
    }
    const texture = new CanvasTexture(canvas);
    texture.magFilter = NearestFilter;
    texture.minFilter = NearestFilter;
    texture.wrapS = ClampToEdgeWrapping;
    texture.wrapT = RepeatWrapping;
    return texture;
  }
}
