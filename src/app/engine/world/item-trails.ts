import { Object3D, Sprite, SpriteMaterial, Texture } from "three";
import {
  SMOKE_PUFF,
  curlTexture,
  dropTexture,
  inkMaterial,
  puffTexture,
  sparkTexture,
  swell,
} from "./item-art";
import { ITEM_ORDER, ItemModel } from "./item-models";

/** What leaves a trail: the thrown items, the missile, the puddles' bubbles */
export type TrailKind = ItemModel | "foam" | "oilDrop" | "potionDrop";

/** What each leaves behind it: its drawing, its size, how high it goes up (px) */
const TRAILS: Record<
  TrailKind,
  { draw: () => Texture; size: number; rise?: number }
> = {
  star: { draw: () => sparkTexture("#ffc23d"), size: 2.6 },
  hat: { draw: () => curlTexture("#b98aff"), size: 4 },
  shuriken: { draw: () => curlTexture("#fbf8f0"), size: 3.6 },
  rock: {
    draw: () =>
      puffTexture(4, { edge: "#ff5a14", light: "#ffb02e", curl: "#a8300c" }),
    size: 4.4,
  },
  potion: {
    draw: () =>
      puffTexture(6, { edge: "#58b82c", light: "#b4f26a", curl: "#2f7d1c" }),
    size: 3.8,
  },
  missile: { draw: () => puffTexture(1, SMOKE_PUFF), size: 4.4, rise: 1 },
  ufo: { draw: () => puffTexture(1, SMOKE_PUFF), size: 4.4 },
  foam: {
    draw: () =>
      puffTexture(4, { edge: "#5fcdf0", light: "#c9f6ff", curl: "#2f8fc0" }),
    size: 4.4,
    rise: 2,
  },
  oilDrop: { draw: () => dropTexture("#7a5cb8"), size: 2, rise: 0.8 },
  potionDrop: { draw: () => dropTexture("#8fe65a"), size: 2.2, rise: 4 },
};
const KINDS = Object.keys(TRAILS) as TrailKind[];
/** How many puffs at once (the oldest gives its place), how long one lasts (ms) */
const POOL = 48;
const LIFE = 520;
/** One every so many steps of its item */
export const TRAIL_EVERY = 5;

/** The drawings: one set for every race (made with the first) */
let DRAWINGS: Record<TrailKind, Texture> | null = null;

function drawings() {
  DRAWINGS ??= Object.fromEntries(
    KINDS.map((kind) => [kind, TRAILS[kind].draw()])
  ) as Record<TrailKind, Texture>;
  return DRAWINGS;
}

/**
 * The ink puffs behind the thrown items: a few sprites kept and used again, nothing made
 * as the race goes
 */
export class ItemTrails {
  private readonly pool: {
    sprite: Sprite;
    at: number;
    size: number;
    /** Where it starts, how high it goes up */
    z: number;
    rise: number;
  }[] = [];
  private materials: Record<TrailKind, SpriteMaterial> | null = null;
  private next = 0;

  constructor(private readonly scene: Object3D) {}

  /** A puff where the item is (the world's position) */
  add(now: number, kind: TrailKind, at: { x: number; y: number; z: number }) {
    if (this.pool.length < POOL) {
      const sprite = new Sprite(this.materialsOf()[kind]);
      sprite.renderOrder = ITEM_ORDER - 1;
      this.pool.push({ sprite, at: 0, size: 0, z: 0, rise: 0 });
    }
    const puff = this.pool[this.next % this.pool.length];
    this.next = (this.next + 1) % POOL;
    puff.at = now;
    // (not all the same size)
    puff.size = TRAILS[kind].size * (0.85 + 0.15 * (this.next % 3));
    puff.z = at.z;
    puff.rise = TRAILS[kind].rise ?? 0;
    puff.sprite.material = this.materialsOf()[kind];
    puff.sprite.position.set(at.x, at.y, at.z);
    puff.sprite.scale.setScalar(0.01);
    this.scene.add(puff.sprite);
  }

  update(now: number) {
    for (const { sprite, at, size, z, rise } of this.pool) {
      if (sprite.parent) {
        const t = (now - at) / LIFE;
        if (t >= 1) {
          sprite.removeFromParent();
        } else {
          sprite.scale.setScalar(Math.max(0.01, size * swell(t)));
          sprite.position.z = z + rise * t;
        }
      }
    }
  }

  /** A pause over (`waited` ms) */
  shift(waited: number) {
    for (const puff of this.pool) {
      puff.at += waited;
    }
  }

  /** One sprite of each drawing, ready before the first thrown */
  samples(): Sprite[] {
    return Object.values(this.materialsOf()).map(
      (material) => new Sprite(material)
    );
  }

  /** (the drawings are every race's: kept) */
  dispose() {
    for (const { sprite } of this.pool) {
      sprite.removeFromParent();
    }
    this.pool.length = 0;
    this.next = 0;
    for (const material of Object.values(this.materials ?? {})) {
      material.dispose();
    }
    this.materials = null;
  }

  private materialsOf() {
    const maps = drawings();
    this.materials ??= Object.fromEntries(
      KINDS.map((kind) => [kind, inkMaterial(maps[kind])])
    ) as Record<TrailKind, SpriteMaterial>;
    return this.materials;
  }
}
