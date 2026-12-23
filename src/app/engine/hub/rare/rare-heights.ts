import { Camera, CatmullRomCurve3, Vector3 } from "three";
import type { Island } from "../island";
import type { RareSpot } from "./rare-animal";
import { PuppetCreature, TAU, chance, ease } from "./rare-creature";
import {
  COIL_LENGTH,
  MAMMOTH_HIP,
  TRUNK_LENGTH,
  ashHeap,
  ashPhoenix,
  axolotlGill,
  bubble,
  ember,
  ghostMammoth,
  lanternAxolotl,
  listeningMonkey,
  mammothLeg,
  mammothTrunk,
  monkeyHead,
  musicNote,
  musicianMonkey,
  phoenixWing,
  snowFlake,
  splashDrop,
  waterDragonHead,
  waterRing,
  wispLight,
} from "./rare-models-heights";
import { RARE_KINDS, RareKind } from "./rare-table";

type Make = [kind: RareKind, island: Island, spots: readonly RareSpot[]];

// ---- Le mammouth fantôme : il traverse le blizzard, sans une trace ----

const GHOSTLY = 0.62;
/** Il marche tant de px, à cette allure (px/s), et recommence */
const CROSSING = 170;
const AMBLE = 9;
const FLAKES = 30;

export class GhostMammoth extends PuppetCreature {
  private walked = 0;
  private readonly trunk = Array.from({ length: 6 }, () => new Vector3());

  constructor(...make: Make) {
    super(
      ...make,
      {
        leg: [mammothLeg(), 4],
        trunk: [mammothTrunk(), 5],
        flake: [snowFlake(), FLAKES],
      },
      GHOSTLY
    );
    this.appear = 3;
    this.piece(ghostMammoth());
  }

  protected override settle() {
    super.settle();
    // (de travers : on le voit passer)
    this.heading += Math.PI / 2;
    this.walked = CROSSING / 2;
  }

  protected live(dt: number) {
    const t = this.since;
    const away = this.state === "flash";
    if (!away) {
      this.walked = (this.walked + AMBLE * dt) % CROSSING;
      this.x = Math.cos(this.heading) * (this.walked - CROSSING / 2);
      this.y = -Math.sin(this.heading) * (this.walked - CROSSING / 2);
    }
    const ends =
      ease(this.walked / 22) * (1 - ease((this.walked - CROSSING + 22) / 22));
    this.material.opacity =
      GHOSTLY * (away ? 1 - ease(t / this.kind.leaving) : this.presence * ends);
    const body = !away || t < 1.1;
    this.root.visible = body;
    const pace = this.time * 1.5;
    this.root.rotation.x = Math.sin(pace) * 0.03;
    this.put(Math.abs(Math.sin(pace)) * 0.6, away ? 1 + 0.12 * ease(t) : 1);
    this.puppet.begin();
    if (body) {
      for (const [k, [x, y, phase]] of [
        [8, 4.8, 0],
        [8, -4.8, Math.PI],
        [-10, 4.8, Math.PI * 1.5],
        [-10, -4.8, Math.PI / 2],
      ].entries()) {
        this.limb(
          "leg",
          k,
          [x, y, MAMMOTH_HIP],
          [0, away ? 0 : Math.sin(pace + phase) * 0.28, 0]
        );
      }
      this.swing();
    }
    if (away) {
      // (la neige le traverse, puis il n'y a plus que la neige)
      for (let k = 0; k < FLAKES; k++) {
        const wind = Math.max(0, t - chance(k) * 0.6);
        this.free(
          "flake",
          k,
          [
            this.x + (chance(k + 30) - 0.5) * 34 + wind * 26,
            -this.y + (chance(k + 60) - 0.5) * 34 + wind * 8,
            this.root.position.z +
              6 +
              chance(k + 90) * 28 +
              Math.sin(t * 3 + k),
          ],
          1.7,
          [t * 2, 0, k]
        );
      }
    }
  }

  /** Sa trompe, de proche en proche */
  private swing() {
    const sway = Math.sin(this.time * 0.9);
    let bend = 0.5;
    const at = this.trunk[0].set(19.4, 0, 22.4);
    for (let k = 1; k < this.trunk.length; k++) {
      const next = this.trunk[k].copy(this.trunk[k - 1]);
      next.x += Math.cos(bend + Math.PI / 2 - 1.2) * TRUNK_LENGTH * 0.75;
      next.z -= Math.sin(bend + 0.6) * TRUNK_LENGTH * 0.85;
      next.y += sway * k * 0.5;
      bend += 0.32;
    }
    at.applyMatrix4(this.root.matrix);
    for (let k = 1; k < this.trunk.length; k++) {
      this.trunk[k].applyMatrix4(this.root.matrix);
      this.bone(
        "trunk",
        k - 1,
        this.trunk[k - 1],
        this.trunk[k],
        TRUNK_LENGTH,
        1.05 - k * 0.12
      );
    }
  }
}

// ---- Le phénix de cendre : il s'embrase quand on le regarde ----

/** Regardé tant de secondes, il s'embrase tant de temps ; puis il attend */
const GAZE = 2.4;
const BLAZE = 8;
const RESTS = 6;
const EMBERS = 16;

export class AshPhoenix extends PuppetCreature {
  private gaze = 0;
  private blazing = -Infinity;
  private readonly glance = new Vector3();

  constructor(...make: Make) {
    super(...make, {
      heap: [ashHeap(), 1],
      wing: [phoenixWing(), 2],
      ember: [ember(), EMBERS],
    });
    this.size = 1.25;
    this.piece(ashPhoenix());
  }

  protected override settle() {
    super.settle();
    this.gaze = 0;
    this.blazing = -Infinity;
  }

  protected override leave() {
    // (surpris debout : il retombe d'un coup)
    if (this.time - this.blazing < BLAZE - 1) {
      this.blazing = this.time - BLAZE + 1;
    }
    super.leave();
  }

  /** De 0 (un tas de cendres) à 1 (debout, ailes déployées) */
  private get fire(): number {
    const t = this.time - this.blazing;
    return ease(t / 1.1) * (1 - ease(t - BLAZE + 1));
  }

  protected override get posing(): boolean {
    return this.fire > 0.95;
  }

  protected live(dt: number, camera: Camera) {
    const t = this.time - this.blazing;
    if (this.state === "out" && t > BLAZE + RESTS) {
      this.gaze = this.watched(camera) ? this.gaze + dt : 0;
      if (this.gaze > GAZE) {
        this.gaze = 0;
        this.blazing = this.time;
        const { x, y } = this.at!;
        this.events.sound?.(this.kind.species, "call", x, y);
        this.heading = this.toKart().angle - 0.5;
      }
    }
    const fire = this.fire;
    const away =
      this.state === "flash"
        ? ease((this.since - 1.2) / (this.kind.leaving - 1.2))
        : 0;
    const flap = Math.sin(this.time * 3.4);
    this.put(fire * (3 + flap * 0.8), fire * this.presence);
    this.puppet.begin();
    this.free(
      "heap",
      0,
      [0, 0, 0],
      this.presence * (1 - 0.65 * fire) * (1 - away) * this.size
    );
    if (fire > 0.02) {
      const open = -0.35 - 0.4 * flap;
      for (const [k, side] of [-1, 1].entries()) {
        this.limb(
          "wing",
          k,
          [0.6, side * 1.8, 7.2],
          [-side * open, 0, 0],
          [1, side, 1]
        );
      }
    }
    const lit = Math.max(fire, this.gaze / GAZE / 2, away > 0 ? 1 - away : 0);
    for (let k = 0; k < EMBERS; k++) {
      const loop = (this.time * (0.35 + chance(k) * 0.3) + chance(k + 9)) % 1;
      const a = chance(k + 20) * TAU + this.time * 0.8;
      const r = 3 + chance(k + 50) * 8 * (0.4 + fire);
      this.free(
        "ember",
        k,
        [Math.cos(a) * r, Math.sin(a) * r, 2 + loop * (8 + 26 * fire)],
        lit * (1 - loop) * 1.3,
        [0, 0, a]
      );
    }
  }

  /** Assez près, à l'écran */
  private watched(camera: Camera): boolean {
    const at = this.at!;
    if (Math.hypot(this.kartX - at.x, this.kartY - at.y) > this.kind.seen) {
      return false;
    }
    const p = this.glance.set(at.x, -at.y, at.h + 6).project(camera);
    return p.z < 1 && Math.abs(p.x) < 0.8 && Math.abs(p.y) < 0.9;
  }
}

// ---- Le dragon de cascade : une partie de l'eau monte ----

const COILS = 13;
const SWIM = 46;
const DROPS = 22;
/** Son chemin : vers l'aval (px), en travers, en hauteur depuis la lèvre de la chute */
const LOOP: readonly (readonly [out: number, side: number, z: number])[] = [
  [48, 0, -96],
  [30, 4, -92],
  [22, 3, -66],
  [20, -3, -34],
  [17, 2, 0],
  [18, 0, 26],
  [32, -4, 40],
  [50, -5, 26],
  [58, -3, -8],
  [60, 0, -50],
  [58, 2, -82],
];

export class WaterfallDragon extends PuppetCreature {
  private readonly points = Array.from(
    { length: COILS + 1 },
    () => new Vector3()
  );
  private readonly path = new CatmullRomCurve3(
    LOOP.map(([out, side, z]) => new Vector3(out, side, z)),
    true
  );
  private readonly length = this.path.getLength();
  private swum = 0;

  constructor(...make: Make) {
    super(
      ...make,
      { ring: [waterRing(), COILS], drop: [splashDrop(), DROPS] },
      0.86
    );
    this.piece(waterDragonHead());
  }

  protected override get footprint(): number {
    return 90;
  }

  /** Il monte le long de la chute, la tête à la lèvre : la photo le prend en plein saut */
  protected override get posing(): boolean {
    const tip = this.points[COILS];
    return tip.z > 0 && Math.hypot(tip.x, tip.y) < 30;
  }

  /** Le milieu de son saut, devant la chute */
  protected override bodyMiddle(out: Vector3): void {
    const a = (this.spot![2] * Math.PI) / 180 + Math.PI / 2;
    out.x += Math.cos(a) * 36;
    out.y += Math.sin(a) * 36;
    out.z -= 14;
  }

  /** À la lèvre de la chute, là où il saute */
  protected override get at() {
    const spot = this.spot;
    return spot && this.ground !== null
      ? { x: spot[0], y: spot[1], h: this.ground }
      : null;
  }

  protected live(dt: number) {
    const t = this.since;
    const away = this.state === "flash";
    const rest = away ? 1 - ease(t / 1) : this.presence;
    this.swum += SWIM * dt;
    // (l'aval : le devant de sa place, un décor tourné)
    const a = (this.spot![2] * Math.PI) / 180 + Math.PI / 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    for (const [k, p] of this.points.entries()) {
      const s = this.swum - (COILS - k) * COIL_LENGTH;
      const u = (((s / this.length) % 1) + 1) % 1;
      this.path.getPointAt(u, p);
      const sway = p.y + Math.sin(s * 0.09) * 4;
      const fall = away ? 60 * t * t : 0;
      p.set(
        cos * p.x - sin * sway,
        sin * p.x + cos * sway,
        Math.max(-100, p.z - fall)
      );
    }
    const [neck, tip] = [this.points[COILS - 1], this.points[COILS]];
    const dx = tip.x - neck.x;
    const dy = tip.y - neck.y;
    this.root.position.copy(tip);
    this.root.rotation.set(
      0,
      -Math.atan2(tip.z - neck.z, Math.hypot(dx, dy)),
      Math.atan2(dy, dx)
    );
    this.root.scale.setScalar(Math.max(0.001, rest * 1.15));
    this.puppet.begin();
    for (let k = 0; k < COILS; k++) {
      this.bone(
        "ring",
        k,
        this.points[k],
        this.points[k + 1],
        COIL_LENGTH,
        rest * (0.35 + 0.75 * Math.min(1, (k + 1) / 7))
      );
    }
    if (away) {
      // (il retombe en gerbe)
      for (let k = 0; k < DROPS; k++) {
        const w = chance(k) * TAU;
        const out = (8 + chance(k + 30) * 22) * t;
        const z = (24 + chance(k + 60) * 34) * t - 34 * t * t;
        this.free(
          "drop",
          k,
          [
            cos * 34 + Math.cos(w) * out,
            sin * 34 + Math.sin(w) * out,
            Math.max(-100, z),
          ],
          1.5 * (1 - ease((t - this.kind.leaving + 0.8) / 0.8))
        );
      }
    }
  }
}

// ---- Le singe d'or musicien : un air au bord du vide ----

/** Son air recommence tous les tant de s */
const TUNE = 7.5;
const TUNE_HEARD = RARE_KINDS["singe-musicien"].heard;
const NOTES = 4;

export class MusicianMonkey extends PuppetCreature {
  private played = -Infinity;
  /** Le vide, là où il saute */
  private abyss = 0;

  constructor(...make: Make) {
    super(...make, {
      head: [monkeyHead(), 1],
      listener: [listeningMonkey(), 2],
      note: [musicNote(), NOTES],
    });
    this.size = 1.15;
    this.piece(musicianMonkey());
  }

  protected override settle() {
    super.settle();
    // (de profil au bord : on voit sa flûte)
    this.abyss = this.heading;
    this.heading += 1.9;
  }

  protected live(dt: number) {
    const t = this.since;
    const away = this.state === "flash";
    let bow = 0;
    let up = 0;
    let size = this.presence;
    if (away) {
      // (il finit sa phrase, salue, saute dans la brume)
      bow = Math.sin(Math.PI * Math.min(1, Math.max(0, t - 1.3) / 1));
      if (t > 2.4) {
        const k = t - 2.4;
        this.face(this.abyss, dt, 9);
        this.x += Math.cos(this.abyss) * 44 * dt;
        this.y -= Math.sin(this.abyss) * 44 * dt;
        const spot = this.spot!;
        const under =
          this.heightAt(spot[0] + this.x, spot[1] + this.y) - this.ground!;
        up = 34 * k - 46 * k * k - under;
        size = 1 - ease((t - this.kind.leaving + 0.7) / 0.7);
      }
    } else if (
      this.state === "out" &&
      this.time - this.played > TUNE &&
      this.toKart().far < TUNE_HEARD
    ) {
      this.played = this.time;
      const { x, y } = this.at!;
      this.events.sound?.(this.kind.species, "call", x, y);
    }
    const sway = Math.sin(this.time * 2.1) * 0.07;
    this.root.rotation.set(sway * (away ? 0 : 1), bow * 0.7, 0);
    this.put(up, size);
    this.puppet.begin();
    this.limb("head", 0, [0.8, 0, 8.2], [sway, bow * 0.5, sway * 2]);
    for (const [k, [along, across]] of [
      [-6, 15],
      [5, 17],
    ].entries()) {
      // (les autres, du côté de la terre, tournés vers lui)
      const x = -Math.cos(this.abyss) * across - Math.sin(this.abyss) * along;
      const y = -Math.sin(this.abyss) * across + Math.cos(this.abyss) * along;
      const spot = this.spot!;
      const z = this.heightAt(spot[0] + x, spot[1] - y) - this.ground!;
      this.free(
        "listener",
        k,
        [x, y, z],
        0.95 * (away ? 1 - ease((t - 2.6) / 0.8) : this.presence),
        [Math.sin(this.time * 2.1 + k) * 0.08, 0, Math.atan2(-y, -x)]
      );
    }
    if (!away || t < 1.3) {
      for (let k = 0; k < NOTES; k++) {
        const loop = (this.time * 0.32 + k / NOTES) % 1;
        this.free(
          "note",
          k,
          [
            Math.sin(loop * 7 + k) * 3 + loop * 5,
            Math.cos(loop * 6 + k * 2) * 3,
            15 + loop * 17,
          ],
          this.presence * Math.sin(Math.PI * loop) * 0.95,
          [0, 0, this.heading]
        );
      }
    }
  }
}

// ---- L'axolotl lanterne : les feux follets rentrent tous chez lui ----

const WISPS = 9;

export class LanternAxolotl extends PuppetCreature {
  constructor(...make: Make) {
    super(...make, {
      gill: [axolotlGill(), 6],
      wisp: [wispLight(), WISPS],
      bubble: [bubble(), 1],
    });
    this.size = 1.1;
    this.piece(lanternAxolotl());
  }

  protected live(dt: number) {
    const t = this.since;
    const away = this.state === "flash";
    const end = this.kind.leaving;
    this.face(this.toKart().angle, dt, away ? 3 : 0.6);
    const blown = away ? ease((t - 0.5) / 1.4) : 0;
    const sink = away ? ease((t - 2.1) / (end - 2.1)) : 1 - this.presence;
    this.root.rotation.y = away ? -0.12 * blown : Math.sin(this.time) * 0.04;
    this.put(Math.sin(this.time * 1.4) * 0.5 - sink * 38, 1);
    this.puppet.begin();
    for (let k = 0; k < 6; k++) {
      const side = k < 3 ? 1 : -1;
      const n = k % 3;
      const wave = Math.sin(this.time * 2.2 + k * 0.8) * 0.16;
      this.limb(
        "gill",
        k,
        [4.4 - n * 0.6, side * 5.4, 6.6 - n * 2],
        [side * (0.85 - n * 0.5 + wave), 0, 0],
        [1, side, 1]
      );
    }
    for (let k = 0; k < WISPS; k++) {
      const a = this.time * (0.5 + 0.06 * k) + (k / WISPS) * TAU;
      const r = 23 + 5 * Math.sin(this.time * 0.7 + k * 2);
      this.free(
        "wisp",
        k,
        [
          Math.cos(a) * r,
          Math.sin(a) * r,
          9 + 4 * Math.sin(this.time * 1.3 + k * 1.7) - (away ? sink * 14 : 0),
        ],
        (away ? 1 - sink : this.presence) * (1.1 + 0.25 * Math.sin(k * 5))
      );
    }
    if (blown > 0) {
      const r = 21 * blown;
      const wobble = Math.sin(t * 7) * 0.03;
      this.free("bubble", 0, [0, 0, 5 - sink * 40], r * (1 + wobble), [
        0,
        0,
        t * 0.6,
      ]);
    }
  }
}
