import {
  CanvasTexture,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  PlaneGeometry,
  Scene,
  Sprite,
  SpriteMaterial,
  Texture,
  TextureLoader,
} from "three";
import { Checkpoint } from "../models/checkpoint";
import { Point } from "../models/point";
import { ChallengeGate, gateEnds } from "../models/challenge";

const COIN_SIZE = 7;
/**
 * A coin picked up flies up this high above the kart (world units, it follows it) while
 * it fades, in this time
 */
const COIN_FLY_HEIGHT = 5;
/** Its size then (share of a coin's): next to the camera, a full coin hides the road */
const COIN_FLY_SIZE = 0.28;
const COIN_FLY_TIME = 600;
const POST_WIDTH = 2.4;
const POST_HEIGHT = 11;
/** Size of the number above a gate (world units) */
const NUMBER_SIZE = 7;
/** A coin is picked up closer than this (map pixels) */
export const COIN_PICKUP = 9;

/** A gate's number in a round badge, drawn on a canvas */
function numberTexture(text: string, color: string): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const context = canvas.getContext("2d");
  context.fillStyle = "#14101f";
  context.beginPath();
  context.arc(16, 16, 15, 0, Math.PI * 2);
  context.fill();
  context.lineWidth = 3;
  context.strokeStyle = color;
  context.stroke();
  context.fillStyle = "#ffffff";
  context.font = "bold 18px monospace";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, 16, 17);
  const texture = new CanvasTexture(canvas);
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  return texture;
}

export interface Coin extends Point {
  taken: boolean;
  /** When it was picked up (ms, performance.now): it flies up, spins and fades */
  takenAt: number;
  sprite: Sprite;
}

export interface Gate extends Checkpoint {
  passed: boolean;
  posts: Sprite[];
  /** The glowing bar between the posts' tops */
  beam: Mesh;
  /** Its number, above the bar */
  badge: Sprite;
}

const BEAM_HEIGHT = 1.4;
const BEAM_PINK = 0xff_4f_a0;
const BEAM_GREEN = 0x4b_e3_8b;

/**
 * The coins and the numbered gates of a challenge, as sprites in the scene. The gates
 * are driven through in their order: the next one glows, the later ones are faint.
 */
export class ChallengeObjects {
  readonly coins: Coin[];
  readonly gates: Gate[];
  private readonly materials: SpriteMaterial[] = [];
  private readonly beamMaterial: MeshBasicMaterial;
  private readonly beamDone: MeshBasicMaterial;
  private readonly gateDone: SpriteMaterial;
  private readonly postMaterial: SpriteMaterial;
  private readonly postFaint: SpriteMaterial;
  private readonly textures: Texture[] = [];
  /** Copies of the sprites' materials, by original: they get its texture once loaded */
  private readonly copies = new Map<SpriteMaterial, SpriteMaterial[]>();

  constructor(
    private readonly scene: Scene,
    coins: Point[],
    gates: ChallengeGate[],
    heightAt: (x: number, y: number) => number
  ) {
    const coinMaterial = this.material("assets/img/sprites/coin.png");
    const postMaterial = this.material("assets/img/sprites/gate-post.png");
    this.postMaterial = postMaterial;
    this.postFaint = this.variant(postMaterial);
    this.postFaint.opacity = 0.4;
    this.postFaint.alphaTest = 0.1;
    this.beamMaterial = new MeshBasicMaterial({
      color: BEAM_PINK,
      transparent: true,
      opacity: 0.85,
      side: DoubleSide,
    });
    this.beamDone = this.beamMaterial.clone();
    this.beamDone.color.setHex(BEAM_GREEN);
    this.gateDone = this.variant(postMaterial);
    this.gateDone.color.setRGB(0.35, 1, 0.55);

    this.coins = coins.map((point) => {
      const sprite = new Sprite(coinMaterial);
      sprite.scale.set(COIN_SIZE, COIN_SIZE, 1);
      sprite.position.set(
        point.x,
        -point.y,
        heightAt(point.x, point.y) + COIN_SIZE / 2 + 1
      );
      scene.add(sprite);
      return { ...point, taken: false, takenAt: -1, sprite };
    });

    this.gates = gates.map((placed, index) => {
      const gate = gateEnds(placed);
      const posts = [gate.a, gate.b].map((end) => {
        const sprite = new Sprite(postMaterial);
        sprite.scale.set(POST_WIDTH, POST_HEIGHT, 1);
        sprite.position.set(
          end.x,
          -end.y,
          heightAt(end.x, end.y) + POST_HEIGHT / 2
        );
        scene.add(sprite);
        return sprite;
      });
      // A bar between the tops: the plane stands up, along the gate
      const length = Math.hypot(gate.b.x - gate.a.x, gate.b.y - gate.a.y);
      const beam = new Mesh(
        new PlaneGeometry(length, BEAM_HEIGHT),
        this.beamMaterial
      );
      beam.rotation.order = "ZXY";
      beam.rotation.x = Math.PI / 2;
      beam.rotation.z = Math.atan2(-(gate.b.y - gate.a.y), gate.b.x - gate.a.x);
      const mx = (gate.a.x + gate.b.x) / 2;
      const my = (gate.a.y + gate.b.y) / 2;
      beam.position.set(mx, -my, heightAt(mx, my) + POST_HEIGHT - BEAM_HEIGHT);
      scene.add(beam);
      const badgeTexture = numberTexture(String(index + 1), "#ff4fa0");
      this.textures.push(badgeTexture);
      const badgeMaterial = new SpriteMaterial({
        map: badgeTexture,
        transparent: true,
        depthTest: false,
      });
      this.materials.push(badgeMaterial);
      const badge = new Sprite(badgeMaterial);
      badge.scale.set(NUMBER_SIZE, NUMBER_SIZE, 1);
      badge.position.set(
        placed.x,
        -placed.y,
        heightAt(placed.x, placed.y) + POST_HEIGHT + NUMBER_SIZE / 2 + 1
      );
      badge.renderOrder = 20;
      scene.add(badge);
      return { ...gate, passed: false, posts, beam, badge };
    });
    this.highlight();
  }

  /** The gate to drive through next (null: all passed) */
  get next(): Gate | null {
    return this.gates.find((gate) => !gate.passed) ?? null;
  }

  /** The coins spin and bob; the ones taken are hidden */
  /** `kart`: where the player's kart is drawn (a coin picked up follows it) */
  update(now: number, kart?: { x: number; y: number; z: number }) {
    const spin = Math.cos(now / 220);
    const bob = Math.sin(now / 300) * 0.6;
    const next = this.next;
    if (next) {
      const pulse = NUMBER_SIZE * (1 + 0.15 * Math.sin(now / 120));
      next.badge.scale.set(pulse, pulse, 1);
    }
    for (const coin of this.coins) {
      if (coin.taken) {
        this.flyAway(coin, now, kart);
        continue;
      }
      coin.sprite.scale.x = COIN_SIZE * Math.max(0.15, Math.abs(spin));
      coin.sprite.position.z += bob - (coin.sprite.userData["bob"] ?? 0);
      coin.sprite.userData["bob"] = bob;
    }
  }

  /** Picked up: it flies away (its own material, to fade alone) */
  take(coin: Coin) {
    coin.taken = true;
    coin.takenAt = performance.now();
    const material = this.variant(coin.sprite.material);
    // (a fade: the half transparent pixels stay drawn)
    material.alphaTest = 0.01;
    coin.sprite.material = material;
    coin.sprite.userData["z"] = coin.sprite.position.z;
  }

  /** Up to the sky, spinning faster and faster, fading out; then hidden */
  private flyAway(
    coin: Coin,
    now: number,
    kart?: { x: number; y: number; z: number }
  ) {
    const sprite = coin.sprite;
    if (!sprite.visible) {
      return;
    }
    const t = Math.min(1, (now - coin.takenAt) / COIN_FLY_TIME);
    if (t >= 1) {
      sprite.visible = false;
      return;
    }
    // Eases out going up, the spin speeds up (its angle grows with t²)
    const rise = 1 - (1 - t) * (1 - t);
    if (kart) {
      sprite.position.x = kart.x;
      sprite.position.y = kart.y;
      sprite.position.z = kart.z + 2.5 + rise * COIN_FLY_HEIGHT;
    } else {
      sprite.position.z = sprite.userData["z"] + rise * COIN_FLY_HEIGHT;
    }
    const angle = (now - coin.takenAt) / 40 + t * t * 30;
    const size = COIN_SIZE * (kart ? COIN_FLY_SIZE * (1 - 0.3 * t) : 1);
    sprite.scale.set(size * Math.max(0.1, Math.abs(Math.cos(angle))), size, 1);
    sprite.material.opacity = 1 - t;
  }

  /** A gate driven through turns green, its number goes, the next one glows */
  pass(gate: Gate) {
    gate.passed = true;
    for (const post of gate.posts) {
      post.material = this.gateDone;
    }
    gate.beam.material = this.beamDone;
    gate.badge.visible = false;
    this.highlight();
  }

  /** The next gate bright, the later ones faint */
  private highlight() {
    const next = this.next;
    for (const gate of this.gates) {
      if (gate.passed) {
        continue;
      }
      const isNext = gate === next;
      gate.beam.visible = isNext;
      gate.badge.material.opacity = isNext ? 1 : 0.45;
      gate.badge.scale.set(NUMBER_SIZE, NUMBER_SIZE, 1);
      for (const post of gate.posts) {
        post.material = isNext ? this.postMaterial : this.postFaint;
      }
    }
  }

  dispose() {
    for (const coin of this.coins) {
      this.scene.remove(coin.sprite);
    }
    for (const gate of this.gates) {
      this.scene.remove(...gate.posts, gate.beam, gate.badge);
      gate.beam.geometry.dispose();
    }
    this.beamMaterial.dispose();
    this.beamDone.dispose();
    for (const material of this.materials) {
      material.dispose();
    }
    for (const texture of this.textures) {
      texture.dispose();
    }
  }

  private variants(material: SpriteMaterial): SpriteMaterial[] {
    let copies = this.copies.get(material);
    if (!copies) {
      copies = [];
      this.copies.set(material, copies);
    }
    return copies;
  }

  /** A copy of a material (its texture follows when loaded) */
  private variant(material: SpriteMaterial): SpriteMaterial {
    const copy = material.clone();
    this.variants(material).push(copy);
    this.materials.push(copy);
    return copy;
  }

  private material(url: string): SpriteMaterial {
    const material = new SpriteMaterial({
      transparent: true,
      alphaTest: 0.5,
    });
    new TextureLoader().load(url, (texture) => {
      texture.magFilter = NearestFilter;
      texture.minFilter = NearestFilter;
      // (the clones made before the texture was loaded too)
      for (const target of [material, ...this.variants(material)]) {
        target.map = texture;
        target.needsUpdate = true;
      }
      this.textures.push(texture);
    });
    this.materials.push(material);
    return material;
  }
}
