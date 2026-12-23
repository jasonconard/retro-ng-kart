import { Vector3 } from "three";
import type { Island } from "../island";
import type { RareSpot } from "./rare-animal";
import { PuppetCreature, TAU, chance, ease } from "./rare-creature";
import {
  BEAR_HIP,
  CANE_LENGTH,
  DEER_HIP,
  bambooDragonHead,
  bearHead,
  bearJaw,
  bearLeg,
  caneLeaf,
  caneRing,
  deerLeg,
  glowMushroom,
  goldenPigeon,
  mossyBear,
  pigeonHead,
  pigeonWing,
  spore,
  sporeDeer,
} from "./rare-models-woods";
import type { RareKind } from "./rare-table";

type Make = [kind: RareKind, island: Island, spots: readonly RareSpot[]];

// ---- Le pigeon doré : un parmi les gris, le dernier à partir ----

/** Il reste au milieu de la volée (px) */
const FLOCK = 4;

export class GoldenPigeon extends PuppetCreature {
  constructor(...make: Make) {
    super(...make, { head: [pigeonHead(), 1], wing: [pigeonWing(), 2] });
    this.size = 1.25;
    this.piece(goldenPigeon());
  }

  protected live(dt: number) {
    const t = this.since;
    this.puppet.begin();
    let up = 0;
    let size = this.presence;
    let peck = 0;
    let look = 0;
    let wings = 1.35;
    if (this.state === "flash") {
      // (les autres sont partis : il regarde le kart, puis s'envole en rond)
      if (t < 0.9) {
        this.face(this.toKart().angle, dt, 7);
        look = Math.sin(t * 14) * 0.5;
      } else {
        const k = (t - 0.9) / (this.kind.leaving - 0.9);
        this.heading += 1.5 * dt;
        this.walk(34 * dt);
        up = 60 * k ** 1.4;
        size = 1 - 0.7 * ease(k * 2 - 1);
        wings = 0.75 * Math.sin(t * 38);
      }
    } else {
      const beat = this.time % 5.2;
      if (beat < 1.4) {
        if (Math.hypot(this.x, this.y) > FLOCK) {
          this.face(Math.atan2(this.y, -this.x), dt, 6);
        } else {
          this.heading += dt * 0.7;
        }
        this.walk(dt * 2.4);
        look = Math.sin(this.time * 14) * 0.12;
      } else {
        peck = Math.max(0, Math.sin(this.time * 6.5)) ** 3;
      }
    }
    this.put(up, size);
    this.limb("head", 0, [0.95, 0, 1.45], [0, peck * 1.5, look]);
    for (const [k, side] of [-1, 1].entries()) {
      this.limb(
        "wing",
        k,
        [0.1, side * 0.55, 1.5],
        [-side * wings, 0, 0],
        [1, side, 1]
      );
    }
  }
}

// ---- Le dragon de bambou : une tige qui respire ----

const RINGS = 12;
/** Il ondule dans un rond de tant de px */
const COIL = 12;

export class BambooDragon extends PuppetCreature {
  private readonly points = Array.from(
    { length: RINGS + 1 },
    () => new Vector3()
  );
  /** 0 : une tige ; 1 : un dragon */
  private coil = 0;

  constructor(...make: Make) {
    super(...make, { ring: [caneRing(), RINGS], leaf: [caneLeaf(), 4] });
    this.piece(bambooDragonHead());
  }

  protected override settle() {
    super.settle();
    this.coil = 0;
  }

  protected override get posing(): boolean {
    return this.coil > 0.95;
  }

  protected live(dt: number) {
    const away = this.state === "flash";
    // (une tige trois secondes, un dragon neuf)
    const wants = !away && this.since % 12 > 2.6 ? 1 : 0;
    this.coil +=
      Math.sign(wants - this.coil) *
      Math.min(Math.abs(wants - this.coil), dt * (away ? 2.6 : 0.8));
    const sunk = away
      ? ease((this.since - this.kind.leaving + 1.4) / 1.4)
      : 1 - this.presence;
    const spot = this.spot!;
    const ground = this.ground!;
    const turn = this.time * 0.75;
    for (const [k, p] of this.points.entries()) {
      const behind = RINGS - k;
      const c = ease(this.coil * 1.7 - behind * 0.055);
      const a = turn - behind * 0.27;
      const r = COIL + 2.4 * Math.sin(this.time * 1.3 - behind * 0.5);
      const x = Math.cos(a) * r * c;
      const y = Math.sin(a) * r * c;
      const floor =
        c > 0 ? this.heightAt(spot[0] + x, spot[1] - y) - ground : 0;
      const wave = floor + 6.5 + 4 * Math.sin(this.time * 2.4 - behind * 0.62);
      p.set(x, y, k * CANE_LENGTH * (1 - c) + wave * c - sunk * 52);
    }
    const [neck, tip] = [this.points[RINGS - 1], this.points[RINGS]];
    const dx = tip.x - neck.x;
    const dy = tip.y - neck.y;
    const flat = Math.hypot(dx, dy);
    if (flat > 0.3) {
      this.heading = Math.atan2(dy, dx);
    }
    this.root.position.copy(tip);
    this.root.rotation.set(0, -Math.atan2(tip.z - neck.z, flat), this.heading);
    this.root.updateMatrix();
    this.puppet.begin();
    for (let k = 0; k < RINGS; k++) {
      // (sa queue s'affine)
      const thick = 0.55 + 0.45 * Math.min(1, (k + 1) / 5);
      this.bone(
        "ring",
        k,
        this.points[k],
        this.points[k + 1],
        CANE_LENGTH,
        thick
      );
    }
    for (const [k, at] of [3, 5, 8, 10].entries()) {
      this.bone(
        "leaf",
        k,
        this.points[at],
        this.points[at + 1],
        CANE_LENGTH,
        1
      );
    }
  }

  /** Sa place : au milieu de son rond, au sol */
  protected override get at() {
    const spot = this.spot;
    return spot && this.ground !== null
      ? { x: spot[0], y: spot[1], h: this.ground }
      : null;
  }
}

// ---- Le cerf aux mille spores : sa piste s'allume sous ses pas ----

const MUSHROOMS = 16;
const SPORES = 26;
/** Son tour de clairière (px), son pas (px/s) */
const GLADE = 21;
const STEP = 7;
/** Un champignon tous les tant de s, qui vit tant de s */
const PLANT = 0.62;
const LIVES = 9;

export class SporeDeer extends PuppetCreature {
  private readonly trail: { x: number; y: number; z: number; at: number }[] =
    [];
  private planted = 0;
  private lastPlant = 0;

  constructor(...make: Make) {
    super(...make, {
      leg: [deerLeg(), 4],
      mushroom: [glowMushroom(), MUSHROOMS],
      spore: [spore(), SPORES],
    });
    this.piece(sporeDeer());
  }

  protected override settle() {
    super.settle();
    this.trail.length = 0;
    this.planted = 0;
    this.x = GLADE;
    this.y = 0;
    this.heading = Math.PI / 2;
  }

  protected live(dt: number) {
    const t = this.since;
    const away = this.state === "flash";
    const gone = away ? ease(t / 1.6) : 0;
    if (!away) {
      this.walk(STEP * dt);
      // (il reste sur son rond)
      this.heading += (STEP / GLADE) * dt;
      if (this.time - this.lastPlant > PLANT && this.state === "out") {
        this.plant();
      }
    }
    const pace = this.time * 2.3;
    this.root.rotation.x = away ? 0 : Math.sin(pace) * 0.025;
    this.put(0, away ? 1 - gone : this.presence);
    this.puppet.begin();
    for (const [k, [x, y, phase]] of [
      [4.2, 1.7, 0],
      [4.2, -1.7, Math.PI],
      [-4.2, 1.7, Math.PI],
      [-4.2, -1.7, 0],
    ].entries()) {
      this.limb(
        "leg",
        k,
        [x, y, DEER_HIP],
        [0, away ? 0 : Math.sin(pace + phase) * 0.36, 0]
      );
    }
    for (const [k, one] of this.trail.entries()) {
      const age = this.time - one.at;
      const size = ease(age / 0.5) * (1 - ease((age - LIVES + 2) / 2));
      this.free("mushroom", k, [one.x, one.y, one.z], size * 1.5);
    }
    if (away) {
      this.dissolve(t);
    }
  }

  private plant() {
    this.lastPlant = this.time;
    const side = this.planted % 2 ? 1.8 : -1.8;
    const x = this.x - Math.sin(this.heading) * side;
    const y = this.y - Math.cos(this.heading) * side;
    const spot = this.spot!;
    this.trail[this.planted % MUSHROOMS] = {
      x,
      y: -y,
      z: this.heightAt(spot[0] + x, spot[1] + y) - this.ground!,
      at: this.time,
    };
    this.planted++;
  }

  /** Il n'en reste que des spores, qui montent */
  private dissolve(t: number) {
    const life = this.kind.leaving;
    const cos = Math.cos(this.heading);
    const sin = Math.sin(this.heading);
    for (let k = 0; k < SPORES; k++) {
      const along = (chance(k) - 0.5) * 17;
      const across = (chance(k + 40) - 0.5) * 6;
      const start = chance(k + 80) * 1.1;
      const up = Math.max(0, t - start);
      const sway = Math.sin(t * 2 + k) * up * 1.6;
      this.free(
        "spore",
        k,
        [
          this.x + cos * along - sin * across + sway,
          -this.y + sin * along + cos * across + sway * 0.6,
          this.root.position.z + 8 + chance(k + 120) * 16 + up * 9,
        ],
        up > 0 ? 1.4 * (1 - ease((t - life + 1.2) / 1.2)) : 0,
        [0, 0, t + k]
      );
    }
  }
}

// ---- L'ours moussu : une butte qui se lève, s'étire, bâille ----

/** Il se recouche un peu plus loin (px) */
const FURTHER = 46;
const NAP = 15;

export class MossyBear extends PuppetCreature {
  private stand = 0;
  private moved = false;

  constructor(...make: Make) {
    super(...make, {
      head: [bearHead(), 1],
      jaw: [bearJaw(), 1],
      leg: [bearLeg(), 4],
    });
    this.piece(mossyBear());
  }

  protected override settle() {
    super.settle();
    this.stand = 0;
  }

  protected override leave() {
    super.leave();
    this.moved = false;
  }

  protected override get posing(): boolean {
    return this.stand > 0.95;
  }

  protected live(dt: number) {
    const t = this.since;
    const beat = this.state === "flash" ? 0 : t % NAP;
    let stretch = 0;
    let yawn = 0;
    let hidden = 1 - this.presence;
    if (this.state === "flash") {
      this.stand = Math.max(0, this.stand - dt * 2.4);
      if (t > 1.6 && !this.moved) {
        this.move();
      }
      const end = this.kind.leaving;
      hidden =
        t < 1.6
          ? ease((t - 0.7) / 0.9)
          : Math.max(1 - ease((t - 1.6) / 1.1), ease((t - end + 1.2) / 1.2));
    } else {
      // (il dort ; il se lève, s'étire, bâille, se recouche)
      this.stand = ease((beat - 2.4) / 1.6) * (1 - ease((beat - 12) / 1.8));
      stretch = Math.sin(Math.PI * Math.min(1, Math.max(0, beat - 4.6) / 2.2));
      yawn = Math.sin(Math.PI * Math.min(1, Math.max(0, beat - 7.4) / 2.8));
    }
    const s = this.stand;
    const breath = Math.sin(this.time * 1.3) * 0.35 * (1 - s);
    this.root.rotation.y = stretch * 0.2;
    this.put(-7.4 * (1 - s) + breath - hidden * 26, 1);
    this.puppet.begin();
    this.limb(
      "head",
      0,
      [11 - (1 - s) * 2, 0, 12.4 - (1 - s) * 4.6],
      [0, (1 - s) * 0.45 - yawn * 0.6 - stretch * 0.3, 0]
    );
    this.limb(
      "jaw",
      0,
      [
        11 - (1 - s) * 2 + 4.6,
        0,
        12.4 - (1 - s) * 4.6 - 1.6 + yawn * 2.4 + stretch * 1.2,
      ],
      [0, (1 - s) * 0.45 - yawn * 0.6 - stretch * 0.3 + yawn * 0.95, 0]
    );
    for (const [k, [x, y]] of [
      [7, 5],
      [7, -5],
      [-7.4, 5],
      [-7.4, -5],
    ].entries()) {
      const front = x > 0 ? stretch : 0;
      this.limb(
        "leg",
        k,
        [x + front * 3, y, BEAR_HIP - front * 1.2],
        [0, -front * 0.6, 0],
        [1, 1, Math.max(0.2, s)]
      );
    }
  }

  /** Sous terre, il change de place : loin du kart, là où le sol est le plus égal */
  private move() {
    this.moved = true;
    const spot = this.spot!;
    const from = this.toKart().angle + Math.PI;
    let best = Infinity;
    let to = [this.x, this.y];
    for (const off of [0, 0.5, -0.5, 1, -1]) {
      const x = this.x + Math.cos(from + off) * FURTHER;
      const y = this.y - Math.sin(from + off) * FURTHER;
      let gap = 0;
      const h = this.heightAt(spot[0] + x, spot[1] + y);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU;
        const other = this.heightAt(
          spot[0] + x + Math.cos(a) * 12,
          spot[1] + y + Math.sin(a) * 12
        );
        gap = Math.max(gap, Math.abs(other - h));
      }
      if (gap < best) {
        best = gap;
        to = [x, y];
      }
    }
    [this.x, this.y] = to;
  }
}
