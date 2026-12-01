import {
  AdditiveBlending,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  PlaneGeometry,
  RingGeometry,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Texture,
  TextureLoader,
} from "three";
import { RacingLine } from "../ai/racing-line";
import { Racer } from "../models/racer";
import { POWERS, drawPower } from "../models/power";

const IMG = "assets/img/powers/";

/** Item boxes: rows across the racing line at these shares of a lap, boxes per row */
const BOX_ROWS = [0.12, 0.38, 0.63, 0.86];
const BOXES_PER_ROW = 4;
const BOX_SPACING = 9;
const BOX_SIZE = 6;
const BOX_PICKUP = 6;
const BOX_RESPAWN = 2500;
/** The object is drawn (the slot spins) this long (ms) */
const ROLL_TIME = 1100;

/** Hits: spin-out times (ms), the speed kept */
const SPIN_HIT = 1100;
const SPIN_SLIP = 750;
const HIT_SPEED = 0.25;

const SHOCK_RADIUS = 38;
const SHOCK_PUSH = 3.2;
const LIGHTNING_RANGE = 200;
const HAT_RANGE = 220;
const SNATCH_RANGE = 250;
const CARROT = { boost: 1.45, time: 1300 };
const BURGER = { boost: 1.3, time: 2800 };
const SHIELD_TIME = 10_000;
const OIL_TRAIL_TIME = 1600;
const OIL_DROP_TICKS = 5;
const OIL_LIFE = 20_000;
const OIL_RADIUS = 5;
const POTION_LIFE = 30_000;
const POTION_RADIUS = 5;
const CLOUD_LIFE = 4000;
const CLOUD_RADIUS = 16;
const POISON_TIME = 3000;
const SHURIKEN_SPEED = 4.5;
const SHURIKEN_LIFE = 80;
const ROCK_SPEED = 2.4;
const ROCK_FLIGHT = 40;
const ROCK_FUSE = 1200;
const ROCK_BLAST = 24;
const STAR_ZONE = { across: 80, along: 55, time: 2000 };
/** A trap dropped this far behind (map pixels), its owner safe from it a moment */
const DROP_BEHIND = 9;
const OWNER_SAFE = 1200;

/** What the game gives the objects: the world around them */
export interface PowerHost {
  heightAt(x: number, y: number): number;
  /** A wall (or out of the map): the projectiles stop */
  isWall(x: number, y: number): boolean;
  setBonus(racer: Racer, amount: number, duration: number): void;
  /** Moves a kart (not into a wall) */
  push(racer: Racer, dx: number, dy: number): void;
  /** 0: first .. 1: last */
  rankOf(racer: Racer): number;
  /** Two karts swap their places (the race's progress too) */
  swap(a: Racer, b: Racer): void;
  sound(kind: "pickup" | "use" | "hit"): void;
}

interface Box {
  x: number;
  y: number;
  takenAt: number;
  sprite: Sprite;
}

type Thing =
  | { kind: "oil"; x: number; y: number; owner: Racer; at: number; mesh: Mesh }
  | {
      kind: "potion";
      x: number;
      y: number;
      owner: Racer;
      at: number;
      sprite: Sprite;
    }
  | { kind: "cloud"; x: number; y: number; at: number; sprite: Sprite }
  | {
      kind: "shuriken";
      x: number;
      y: number;
      vx: number;
      vy: number;
      owner: Racer;
      ticks: number;
      sprite: Sprite;
    }
  | {
      kind: "rock";
      x: number;
      y: number;
      vx: number;
      vy: number;
      owner: Racer;
      ticks: number;
      landedAt: number;
      sprite: Sprite;
    }
  | {
      kind: "stars";
      x: number;
      y: number;
      angle: number;
      owner: Racer;
      at: number;
      hit: Set<Racer>;
      sprites: Sprite[];
    }
  | {
      kind: "flash";
      at: number;
      life: number;
      object: Sprite | Mesh;
      grow: number;
    };

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Forward unit vector of a kart (the karts head to (sin, cos) of their angle) */
function forward(racer: Racer) {
  return { x: Math.sin(racer.angle), y: Math.cos(racer.angle) };
}

/**
 * The nearest kart ahead of `racer` (in front of it: at most `cone` off its way,
 * cosine) closer than `range`; null: none
 */
export function nearestAhead(
  racer: Racer,
  racers: Racer[],
  range: number,
  cone = 0
): Racer | null {
  const f = forward(racer);
  let best: Racer | null = null;
  let bestDist = range;
  for (const other of racers) {
    if (other === racer || other.fallStart >= 0) {
      continue;
    }
    const dx = other.x - racer.x;
    const dy = other.y - racer.y;
    const dist = Math.hypot(dx, dy);
    if (dist < bestDist && dist > 0 && (dx * f.x + dy * f.y) / dist > cone) {
      best = other;
      bestDist = dist;
    }
  }
  return best;
}

/**
 * The item boxes and their objects: drawing one, using it (the player with its key,
 * the AIs when it makes sense), what it leaves on the road, the hits.
 */
export class Powers {
  private readonly boxes: Box[] = [];
  private things: Thing[] = [];
  private readonly textures = new Map<string, Texture>();
  private readonly materials: (SpriteMaterial | MeshBasicMaterial)[] = [];
  private readonly shields = new Map<Racer, Mesh>();
  private ticks = 0;

  constructor(
    private readonly scene: Scene,
    private readonly racers: Racer[],
    private readonly host: PowerHost,
    line: RacingLine | null
  ) {
    if (line) {
      this.placeBoxes(line);
    }
  }

  // ---- Boxes ----

  private placeBoxes(line: RacingLine) {
    const points = line.points;
    const material = this.spriteMaterial(IMG + "item-box.png");
    for (const share of BOX_ROWS) {
      const index = Math.floor(points.length * share);
      const p = points[index];
      const q = points[(index + 3) % points.length];
      const length = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      // Across the line
      const ax = -(q.y - p.y) / length;
      const ay = (q.x - p.x) / length;
      const room = Math.max(0, (line.clearance[index] ?? 20) - 6);
      const spacing = Math.min(BOX_SPACING, (2 * room) / (BOXES_PER_ROW - 1));
      for (let i = 0; i < BOXES_PER_ROW; i++) {
        const offset = (i - (BOXES_PER_ROW - 1) / 2) * spacing;
        const x = p.x + ax * offset;
        const y = p.y + ay * offset;
        const sprite = new Sprite(material);
        sprite.scale.set(BOX_SIZE, BOX_SIZE, 1);
        sprite.position.set(x, -y, this.host.heightAt(x, y) + BOX_SIZE / 2 + 1);
        this.scene.add(sprite);
        this.boxes.push({ x, y, takenAt: -Infinity, sprite });
      }
    }
  }

  // ---- Each tick ----

  update(now: number) {
    this.ticks++;
    this.pickBoxes(now);
    for (const racer of this.racers) {
      // The oil trail
      if (racer.oilUntil > now && this.ticks % OIL_DROP_TICKS === 0) {
        this.dropOil(racer, now);
      }
      if (racer.shieldUntil <= now) {
        this.removeShield(racer);
      }
    }
    this.updateThings(now);
  }

  private pickBoxes(now: number) {
    for (const box of this.boxes) {
      if (now - box.takenAt < BOX_RESPAWN) {
        continue;
      }
      for (const racer of this.racers) {
        if (
          racer.fallStart < 0 &&
          Math.hypot(racer.x - box.x, racer.y - box.y) < BOX_PICKUP
        ) {
          box.takenAt = now;
          if (racer.power === null && racer.powerRollUntil < now) {
            racer.powerRollUntil = now + ROLL_TIME;
            racer.power = drawPower(this.host.rankOf(racer));
            racer.powerUses = POWERS[racer.power].uses;
            // The AIs wait a bit (and the right moment) to use it
            racer.powerUseAt = now + ROLL_TIME + 600 + Math.random() * 2500;
          }
          if (!racer.ai) {
            this.host.sound("pickup");
          }
          break;
        }
      }
    }
  }

  /** The object can be used (drawn, not spinning out) */
  ready(racer: Racer, now: number): boolean {
    return (
      racer.power !== null &&
      now >= racer.powerRollUntil &&
      racer.spinUntil < now &&
      racer.fallStart < 0
    );
  }

  /** The AIs use their objects when it makes sense (or after a while anyway) */
  updateAi(racer: Racer, now: number) {
    if (!racer.ai || !this.ready(racer, now) || now < racer.powerUseAt) {
      return;
    }
    const waited = now - racer.powerUseAt > 6000;
    const info = POWERS[racer.power];
    let use = waited;
    switch (info.kind) {
      case "boost":
      case "defense": {
        use = true;
        break;
      }
      case "attack": {
        const range =
          racer.power === "shuriken" || racer.power === "rock" ? 110 : 200;
        const cone = racer.power === "shuriken" ? 0.97 : 0.5;
        use ||= nearestAhead(racer, this.racers, range, cone) !== null;
        break;
      }
      case "trap": {
        use ||= this.racers.some((other) => {
          const f = forward(racer);
          const dx = other.x - racer.x;
          const dy = other.y - racer.y;
          return (
            other !== racer &&
            Math.hypot(dx, dy) < 70 &&
            dx * f.x + dy * f.y < 0
          );
        });
        break;
      }
      case "area": {
        const range = racer.power === "shockwave" ? SHOCK_RADIUS : 50;
        use ||= this.racers.some(
          (other) =>
            other !== racer &&
            Math.hypot(other.x - racer.x, other.y - racer.y) < range
        );
        break;
      }
    }
    if (use) {
      this.use(racer, now);
      racer.powerUseAt = now + 700;
    }
  }

  /** Uses the kart's object (one use) */
  use(racer: Racer, now: number) {
    if (!this.ready(racer, now)) {
      return;
    }
    const power = racer.power;
    racer.powerUses--;
    if (racer.powerUses <= 0) {
      racer.power = null;
    }
    if (!racer.ai) {
      this.host.sound("use");
    }
    const f = forward(racer);
    switch (power) {
      case "shockwave": {
        this.shockwave(racer, now);
        break;
      }
      case "lightning": {
        const target = nearestAhead(racer, this.racers, LIGHTNING_RANGE);
        if (target) {
          this.flash(
            now,
            IMG + "lightning-bolt.png",
            target.x,
            target.y,
            8,
            24,
            350
          );
          this.hit(target, now, SPIN_HIT);
        }
        break;
      }
      case "carrot": {
        this.host.setBonus(racer, CARROT.boost, CARROT.time);
        break;
      }
      case "burger": {
        this.host.setBonus(racer, BURGER.boost, BURGER.time);
        break;
      }
      case "magicHat": {
        const target = nearestAhead(racer, this.racers, HAT_RANGE);
        if (target) {
          this.flash(now, IMG + "magic-hat.png", racer.x, racer.y, 7, 7, 500);
          this.flash(now, IMG + "magic-hat.png", target.x, target.y, 7, 7, 500);
          this.host.swap(racer, target);
        }
        break;
      }
      case "oil": {
        racer.oilUntil = now + OIL_TRAIL_TIME;
        break;
      }
      case "shield": {
        racer.shieldUntil = now + SHIELD_TIME;
        this.addShield(racer);
        break;
      }
      case "potion": {
        const x = racer.x - f.x * DROP_BEHIND;
        const y = racer.y - f.y * DROP_BEHIND;
        const sprite = this.sprite(IMG + "potion.png", 5, 5);
        this.place(sprite, x, y, 2.5);
        this.things.push({
          kind: "potion",
          x,
          y,
          owner: racer,
          at: now,
          sprite,
        });
        break;
      }
      case "rock": {
        const speed = Math.max(0, racer.speed) + ROCK_SPEED;
        const sprite = this.sprite(IMG + "rock.png", 6, 6);
        this.things.push({
          kind: "rock",
          x: racer.x + f.x * 6,
          y: racer.y + f.y * 6,
          vx: f.x * speed,
          vy: f.y * speed,
          owner: racer,
          ticks: 0,
          landedAt: -1,
          sprite,
        });
        break;
      }
      case "shuriken": {
        const speed = Math.max(0, racer.speed) + SHURIKEN_SPEED;
        const sprite = this.sprite(IMG + "shuriken.png", 5, 5);
        this.things.push({
          kind: "shuriken",
          x: racer.x + f.x * 6,
          y: racer.y + f.y * 6,
          vx: f.x * speed,
          vy: f.y * speed,
          owner: racer,
          ticks: 0,
          sprite,
        });
        break;
      }
      case "shootingStar": {
        this.starZone(racer, now);
        break;
      }
      case "snatch": {
        const target = nearestAhead(racer, this.racers, SNATCH_RANGE);
        if (target) {
          this.flash(now, IMG + "snatch.png", target.x, target.y, 7, 9, 600);
          if (target.power !== null && now >= target.powerRollUntil) {
            racer.power = target.power;
            racer.powerUses = target.powerUses;
            racer.powerRollUntil = now;
            racer.powerUseAt = now + 800;
            target.power = null;
            target.powerUses = 0;
          } else {
            target.accelerationLevel *= 0.55;
          }
        }
        break;
      }
    }
  }

  // ---- Hits ----

  /** A kart hit: spins out, slowed (a shield takes the hit instead). True: hit. */
  hit(racer: Racer, now: number, spin: number): boolean {
    if (racer.fallStart >= 0 || racer.spinUntil > now) {
      return false;
    }
    if (racer.shieldUntil > now) {
      racer.shieldUntil = -1;
      this.removeShield(racer);
      return false;
    }
    racer.spinUntil = now + spin;
    racer.accelerationLevel *= HIT_SPEED;
    if (!racer.ai) {
      this.host.sound("hit");
    }
    return true;
  }

  /** Two karts touched: a shield shocks the other one */
  contact(a: Racer, b: Racer, now: number) {
    for (const [shielded, other] of [
      [a, b],
      [b, a],
    ]) {
      if (shielded.shieldUntil > now && other.shieldUntil <= now) {
        this.hit(other, now, SPIN_HIT);
        shielded.shieldUntil = -1;
        this.removeShield(shielded);
        return;
      }
    }
  }

  private shockwave(racer: Racer, now: number) {
    const ring = new Mesh(
      new RingGeometry(0.8, 1, 40),
      this.meshMaterial(0xb0_66_ff, 0.8)
    );
    ring.position.set(
      racer.x,
      -racer.y,
      this.host.heightAt(racer.x, racer.y) + 1
    );
    this.scene.add(ring);
    this.things.push({
      kind: "flash",
      at: now,
      life: 450,
      object: ring,
      grow: SHOCK_RADIUS,
    });
    for (const other of this.racers) {
      const dx = other.x - racer.x;
      const dy = other.y - racer.y;
      const dist = Math.hypot(dx, dy);
      if (other === racer || dist > SHOCK_RADIUS || other.fallStart >= 0) {
        continue;
      }
      if (other.shieldUntil > now) {
        this.hit(other, now, 0);
        continue;
      }
      const push = SHOCK_PUSH * (1 - dist / SHOCK_RADIUS) + 1;
      other.knockX += (dx / (dist || 1)) * push;
      other.knockY += (dy / (dist || 1)) * push;
      other.accelerationLevel *= 0.5;
    }
  }

  private starZone(racer: Racer, now: number) {
    const sprites = Array.from({ length: 10 }, () =>
      this.sprite(IMG + "shooting-star.png", 4, 4)
    );
    this.things.push({
      kind: "stars",
      x: racer.x,
      y: racer.y,
      angle: racer.angle,
      owner: racer,
      at: now,
      hit: new Set(),
      sprites,
    });
  }

  /** Inside the zone of stars (a rectangle across the way it was used) */
  private inStars(zone: { x: number; y: number; angle: number }, racer: Racer) {
    const dx = racer.x - zone.x;
    const dy = racer.y - zone.y;
    const along = dx * Math.sin(zone.angle) + dy * Math.cos(zone.angle);
    const across = dx * Math.cos(zone.angle) - dy * Math.sin(zone.angle);
    return (
      Math.abs(along) < STAR_ZONE.along / 2 &&
      Math.abs(across) < STAR_ZONE.across / 2
    );
  }

  private dropOil(racer: Racer, now: number) {
    const f = forward(racer);
    const x = racer.x - f.x * DROP_BEHIND;
    const y = racer.y - f.y * DROP_BEHIND;
    const material = this.planeMaterial(IMG + "oil-slick.png");
    const mesh = new Mesh(new PlaneGeometry(11, 11), material);
    mesh.rotation.z = Math.random() * Math.PI * 2;
    mesh.position.set(x, -y, this.host.heightAt(x, y) + 0.08);
    this.scene.add(mesh);
    this.things.push({ kind: "oil", x, y, owner: racer, at: now, mesh });
  }

  private updateThings(now: number) {
    const kept: Thing[] = [];
    for (const thing of this.things) {
      if (this.updateThing(thing, now)) {
        kept.push(thing);
      } else {
        this.removeThing(thing);
      }
    }
    this.things = kept;
  }

  /** False: gone */
  private updateThing(thing: Thing, now: number): boolean {
    switch (thing.kind) {
      case "oil": {
        if (now - thing.at > OIL_LIFE) {
          return false;
        }
        for (const racer of this.touching(thing.x, thing.y, OIL_RADIUS)) {
          if (racer !== thing.owner || now - thing.at > OWNER_SAFE) {
            this.hit(racer, now, SPIN_SLIP);
          }
        }
        return true;
      }
      case "potion": {
        if (now - thing.at > POTION_LIFE) {
          return false;
        }
        const touched = this.touching(thing.x, thing.y, POTION_RADIUS).filter(
          (racer) => racer !== thing.owner || now - thing.at > OWNER_SAFE
        );
        if (touched.length > 0) {
          const sprite = this.sprite(IMG + "poison-cloud.png", 30, 24);
          this.place(sprite, thing.x, thing.y, 8);
          this.things.push({
            kind: "cloud",
            x: thing.x,
            y: thing.y,
            at: now,
            sprite,
          });
          return false;
        }
        return true;
      }
      case "cloud": {
        const age = (now - thing.at) / CLOUD_LIFE;
        if (age > 1) {
          return false;
        }
        thing.sprite.material.opacity = Math.min(1, (1 - age) * 3) * 0.85;
        for (const racer of this.touching(thing.x, thing.y, CLOUD_RADIUS)) {
          if (racer.shieldUntil <= now) {
            racer.poisonUntil = now + POISON_TIME;
          }
        }
        return true;
      }
      case "shuriken": {
        thing.ticks++;
        thing.x += thing.vx;
        thing.y += thing.vy;
        thing.sprite.material.rotation += 0.6;
        this.place(thing.sprite, thing.x, thing.y, 4);
        if (thing.ticks > SHURIKEN_LIFE || this.host.isWall(thing.x, thing.y)) {
          return false;
        }
        const target = this.touching(thing.x, thing.y, 5).find(
          (racer) => racer !== thing.owner
        );
        if (target) {
          this.hit(target, now, SPIN_HIT);
          return false;
        }
        return true;
      }
      case "rock": {
        thing.ticks++;
        if (thing.landedAt < 0) {
          const nx = thing.x + thing.vx;
          const ny = thing.y + thing.vy;
          if (!this.host.isWall(nx, ny)) {
            thing.x = nx;
            thing.y = ny;
          }
          // An arc, then on the ground
          const t = thing.ticks / ROCK_FLIGHT;
          this.place(thing.sprite, thing.x, thing.y, 3 + 14 * t * (1 - t));
          if (thing.ticks >= ROCK_FLIGHT) {
            thing.landedAt = now;
          }
          return true;
        }
        this.place(thing.sprite, thing.x, thing.y, 3);
        const touched = this.touching(thing.x, thing.y, 6).length > 0;
        if (touched || now - thing.landedAt > ROCK_FUSE) {
          this.explode(thing.x, thing.y, now);
          return false;
        }
        return true;
      }
      case "stars": {
        const age = now - thing.at;
        if (age > STAR_ZONE.time) {
          return false;
        }
        // Stars falling at random places of the zone
        for (const [i, sprite] of thing.sprites.entries()) {
          const phase = (((age / 500 + i / thing.sprites.length) % 1) + 1) % 1;
          if (phase < 0.05 || sprite.userData["x"] === undefined) {
            const along = (Math.random() - 0.5) * STAR_ZONE.along;
            const across = (Math.random() - 0.5) * STAR_ZONE.across;
            sprite.userData["x"] =
              thing.x +
              Math.sin(thing.angle) * along +
              Math.cos(thing.angle) * across;
            sprite.userData["y"] =
              thing.y +
              Math.cos(thing.angle) * along -
              Math.sin(thing.angle) * across;
          }
          this.place(
            sprite,
            sprite.userData["x"],
            sprite.userData["y"],
            lerp(30, 0, phase)
          );
        }
        for (const racer of this.racers) {
          if (
            racer !== thing.owner &&
            !thing.hit.has(racer) &&
            this.inStars(thing, racer)
          ) {
            thing.hit.add(racer);
            this.hit(racer, now, SPIN_SLIP);
          }
        }
        return true;
      }
      case "flash": {
        const age = (now - thing.at) / thing.life;
        if (age > 1) {
          return false;
        }
        const material = thing.object.material as
          SpriteMaterial | MeshBasicMaterial;
        material.opacity = 1 - age * age;
        if (thing.grow) {
          const size = thing.grow * (0.2 + 0.8 * age);
          thing.object.scale.set(size, size, 1);
        }
        return true;
      }
    }
  }

  private explode(x: number, y: number, now: number) {
    this.flash(now, IMG + "explosion.png", x, y, 26, 26, 500);
    for (const racer of this.touching(x, y, ROCK_BLAST)) {
      if (this.hit(racer, now, SPIN_HIT)) {
        const dx = racer.x - x;
        const dy = racer.y - y;
        const dist = Math.hypot(dx, dy) || 1;
        racer.knockX += (dx / dist) * 2;
        racer.knockY += (dy / dist) * 2;
      }
    }
  }

  /** The karts (on the ground, not fallen) within `radius` */
  private touching(x: number, y: number, radius: number): Racer[] {
    return this.racers.filter(
      (racer) =>
        racer.fallStart < 0 &&
        !racer.airborne &&
        Math.hypot(racer.x - x, racer.y - y) < radius
    );
  }

  // ---- Rendering ----

  /** Every screen frame: the boxes spin, the shields follow their karts */
  render(now: number) {
    const spin = Math.cos(now / 260);
    for (const box of this.boxes) {
      const taken = now - box.takenAt < BOX_RESPAWN;
      box.sprite.visible = !taken;
      box.sprite.scale.x = BOX_SIZE * (0.75 + 0.25 * Math.abs(spin));
    }
    for (const [racer, bubble] of this.shields) {
      bubble.position.set(racer.x, -racer.y, racer.h + 3.5);
      (bubble.material as MeshBasicMaterial).opacity =
        0.25 + 0.12 * Math.sin(now / 90);
    }
  }

  private addShield(racer: Racer) {
    if (this.shields.has(racer)) {
      return;
    }
    const bubble = new Mesh(
      new SphereGeometry(5.5, 16, 12),
      this.meshMaterial(0x4f_d8_ff, 0.3)
    );
    this.scene.add(bubble);
    this.shields.set(racer, bubble);
  }

  private removeShield(racer: Racer) {
    const bubble = this.shields.get(racer);
    if (bubble) {
      this.scene.remove(bubble);
      bubble.geometry.dispose();
      this.shields.delete(racer);
    }
  }

  private flash(
    now: number,
    url: string,
    x: number,
    y: number,
    width: number,
    height: number,
    life: number
  ) {
    const sprite = this.sprite(url, width, height);
    this.place(sprite, x, y, height / 2);
    this.things.push({ kind: "flash", at: now, life, object: sprite, grow: 0 });
  }

  /** A sprite of its own (its own opacity, rotation) */
  private sprite(url: string, width: number, height: number): Sprite {
    const material = this.spriteMaterial(url).clone();
    this.materials.push(material);
    const sprite = new Sprite(material);
    sprite.scale.set(width, height, 1);
    this.scene.add(sprite);
    return sprite;
  }

  private place(sprite: Sprite, x: number, y: number, z: number) {
    sprite.position.set(x, -y, this.host.heightAt(x, y) + z);
  }

  private removeThing(thing: Thing) {
    let objects: (Sprite | Mesh)[];
    switch (thing.kind) {
      case "oil": {
        objects = [thing.mesh];
        break;
      }
      case "stars": {
        objects = thing.sprites;
        break;
      }
      case "flash": {
        objects = [thing.object];
        break;
      }
      default: {
        objects = [thing.sprite];
      }
    }
    for (const object of objects) {
      this.scene.remove(object);
      if (object instanceof Mesh) {
        object.geometry.dispose();
      }
    }
  }

  private texture(url: string): Texture {
    let texture = this.textures.get(url);
    if (!texture) {
      texture = new TextureLoader().load(url);
      texture.magFilter = NearestFilter;
      texture.minFilter = NearestFilter;
      this.textures.set(url, texture);
    }
    return texture;
  }

  private spriteMaterial(url: string): SpriteMaterial {
    const material = new SpriteMaterial({
      map: this.texture(url),
      transparent: true,
      alphaTest: 0.05,
    });
    this.materials.push(material);
    return material;
  }

  private planeMaterial(url: string): MeshBasicMaterial {
    const material = new MeshBasicMaterial({
      map: this.texture(url),
      transparent: true,
      alphaTest: 0.05,
      depthWrite: false,
      side: DoubleSide,
    });
    this.materials.push(material);
    return material;
  }

  private meshMaterial(color: number, opacity: number): MeshBasicMaterial {
    const material = new MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
    });
    this.materials.push(material);
    return material;
  }

  dispose() {
    for (const thing of this.things) {
      this.removeThing(thing);
    }
    this.things = [];
    for (const box of this.boxes) {
      this.scene.remove(box.sprite);
    }
    for (const racer of this.shields.keys()) {
      this.removeShield(racer);
    }
    for (const material of this.materials) {
      material.dispose();
    }
    for (const texture of this.textures.values()) {
      texture.dispose();
    }
  }
}
