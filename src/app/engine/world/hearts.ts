import {
  NearestFilter,
  Object3D,
  Scene,
  Sprite,
  SpriteMaterial,
  Texture,
  TextureLoader,
  Vector3,
} from "three";
import { Racer } from "../models/racer";
import { aboveObject } from "./antigravity-place";

const HEART = "assets/img/ui/heart.png";
/** A heart's size, the gap between two, their height above the kart (world units) */
const SIZE = 1.9;
const GAP = 0.35;
const ABOVE = 2.4;
/** A heart lost: it swells and fades (ms) */
const POP_TIME = 450;
const POP_GROW = 2.2;

interface Pop {
  sprite: Sprite;
  material: SpriteMaterial;
  at: number;
}

/**
 * A battle: the hearts left of each kart, in a row over it (facing the camera); a
 * heart lost pops.
 */
export class HeartBadges {
  private readonly texture: Texture;
  private readonly material: SpriteMaterial;
  private readonly rows = new Map<Racer, Sprite[]>();
  private readonly pops: Pop[] = [];
  private readonly right = new Vector3();

  constructor(
    private readonly scene: Scene,
    racers: Racer[]
  ) {
    this.texture = new TextureLoader().load(HEART);
    this.texture.magFilter = NearestFilter;
    this.texture.minFilter = NearestFilter;
    this.material = new SpriteMaterial({
      map: this.texture,
      transparent: true,
      alphaTest: 0.05,
      depthWrite: false,
    });
    for (const racer of racers) {
      const row = Array.from({ length: racer.hearts }, () => {
        const sprite = new Sprite(this.material);
        sprite.scale.set(SIZE, SIZE * (10 / 11), 1);
        sprite.renderOrder = 2;
        this.scene.add(sprite);
        return sprite;
      });
      this.rows.set(racer, row);
    }
  }

  /** The kart lost a heart: its last one pops */
  lose(racer: Racer, now: number) {
    const row = this.rows.get(racer);
    const sprite = row?.pop();
    if (!sprite) {
      return;
    }
    const material = this.material.clone();
    sprite.material = material;
    this.pops.push({ sprite, material, at: now });
  }

  /** Every frame, the karts placed: the rows over them, across the camera's view */
  render(now: number, camera: Object3D) {
    this.right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    this.right.z = 0;
    this.right.normalize();
    for (const [racer, row] of this.rows) {
      const obj = racer.design?.obj;
      const shown = !!obj?.visible && racer.outAt < 0;
      const width = row.length * SIZE + (row.length - 1) * GAP;
      for (const [i, sprite] of row.entries()) {
        sprite.visible = shown;
        if (!shown) {
          continue;
        }
        const offset = -width / 2 + SIZE / 2 + i * (SIZE + GAP);
        // (over its head: along the wall's normal on an anti-gravity section)
        aboveObject(obj, ABOVE, sprite.position);
        sprite.position.x += this.right.x * offset;
        sprite.position.y += this.right.y * offset;
      }
    }
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const pop = this.pops[i];
      const t = (now - pop.at) / POP_TIME;
      if (t >= 1) {
        this.scene.remove(pop.sprite);
        pop.material.dispose();
        this.pops.splice(i, 1);
        continue;
      }
      const grow = 1 + (POP_GROW - 1) * t;
      pop.sprite.scale.set(SIZE * grow, SIZE * (10 / 11) * grow, 1);
      pop.sprite.position.z += 0.08;
      pop.material.opacity = 1 - t * t;
    }
  }

  dispose() {
    for (const row of this.rows.values()) {
      for (const sprite of row) {
        this.scene.remove(sprite);
      }
    }
    for (const pop of this.pops) {
      this.scene.remove(pop.sprite);
      pop.material.dispose();
    }
    this.rows.clear();
    this.pops.length = 0;
    this.material.dispose();
    this.texture.dispose();
  }
}
