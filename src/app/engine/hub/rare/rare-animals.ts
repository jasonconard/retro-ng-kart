import {
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
} from "three";
import type { FaunaTrack } from "../hub-fauna-track";
import { litByHub } from "../hub-light";
import type { Island } from "../island";
import { RareAnimal, RareSpot } from "./rare-animal";
import {
  cloudSheep,
  dinoBody,
  dinoHead,
  dinoLeg,
  pirateCoin,
  piratePuffin,
  puffinWing,
  rainDrops,
  yetiArm,
  yetiBody,
} from "./rare-models";
import { RARE_KINDS, RareId, RareKind } from "./rare-table";

const TAU = Math.PI * 2;
/** Un angle ramené entre -π et π */
const turnTo = (from: number, to: number) => {
  const d = (((to - from) % TAU) + TAU) % TAU;
  return d > Math.PI ? d - TAU : d;
};

/** Un animal fait de quelques pièces d'une même matière, posé sur l'île */
abstract class RareCreature extends RareAnimal {
  protected readonly root = new Group();
  protected readonly material: MeshBasicMaterial;
  /** Où il est autour de sa place (px de carte), sa hauteur sur le sol, son cap */
  protected x = 0;
  protected y = 0;
  protected heading = 0;
  /** Sa taille (son modèle × elle) */
  protected size = 1;

  constructor(kind: RareKind, island: Island, spots: readonly RareSpot[]) {
    super(kind, island, spots);
    this.material = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    );
    this.group.add(this.root);
  }

  protected piece(geometry: BufferGeometry, parent = this.root): Mesh {
    const mesh = new Mesh(geometry, this.material);
    parent.add(mesh);
    return mesh;
  }

  protected override get at() {
    const spot = this.spot;
    if (!spot || this.ground === null) {
      return null;
    }
    const x = spot[0] + this.x;
    const y = spot[1] + this.y;
    return { x, y, h: this.ground + this.root.position.z };
  }

  protected override settle() {
    this.x = this.y = 0;
    this.heading = (this.spot![2] * Math.PI) / 180 + Math.PI / 2;
    this.root.visible = true;
  }

  /** Posé où il est, `up` px au-dessus du sol, à cette taille */
  protected put(up: number, size: number) {
    const spot = this.spot!;
    const h = this.heightAt(spot[0] + this.x, spot[1] + this.y);
    this.root.position.set(this.x, -this.y, h - this.ground! + up);
    this.root.rotation.z = this.heading;
    this.root.scale.setScalar(Math.max(0.001, size * this.size));
  }

  /** Le kart vu de lui : son cap (rad, le nord vers +y), sa distance */
  protected toKart(): { angle: number; far: number } {
    const spot = this.spot!;
    const dx = this.kartX - spot[0] - this.x;
    const dy = -(this.kartY - spot[1] - this.y);
    return { angle: Math.atan2(dy, dx), far: Math.hypot(dx, dy) };
  }

  /** Il se tourne vers `angle`, d'autant de rad par seconde au plus */
  protected face(angle: number, dt: number, speed: number) {
    const gap = turnTo(this.heading, angle);
    this.heading += Math.max(-speed * dt, Math.min(speed * dt, gap));
  }

  /** Il avance dans son cap */
  protected walk(distance: number) {
    this.x += Math.cos(this.heading) * distance;
    this.y -= Math.sin(this.heading) * distance;
  }
}

// ---- Le mouton nuage : il broute dans le vide au-dessus du troupeau ----

/** Il flotte si haut au-dessus de l'herbe (px) */
const FLOAT = RARE_KINDS["mouton-nuage"].float;

export class CloudSheep extends RareCreature {
  private readonly drops: Mesh;

  constructor(kind: RareKind, island: Island, spots: readonly RareSpot[]) {
    super(kind, island, spots);
    this.appear = 2;
    this.size = 1.2;
    this.piece(cloudSheep());
    this.drops = this.piece(rainDrops());
  }

  protected live(dt: number) {
    const t = this.since;
    if (this.state === "flash") {
      // (vexé : il tremble, trois gouttes, puis il remonte au ciel)
      const huff = Math.min(1, t / 1.3);
      const rise = Math.max(0, t - 1.3) / (this.kind.leaving - 1.3);
      this.heading += Math.sin(t * 42) * 0.02 * (1 - huff);
      this.put(FLOAT + 130 * rise * rise, 1 + 0.12 * huff - 0.9 * rise ** 3);
      this.drops.visible = t > 0.35 && t < 1.7;
      this.drops.position.z = -4 - 28 * Math.max(0, t - 0.35) ** 1.6;
      return;
    }
    this.drops.visible = false;
    // (un petit rond paresseux, le nez qui plonge pour brouter)
    this.heading += dt * 0.16;
    this.walk(dt * 1.6);
    const graze = Math.max(0, Math.sin(this.time * 0.8)) ** 3;
    this.root.rotation.y = graze * 0.32;
    this.put(
      FLOAT + Math.sin(this.time * 1.1) * 1.8 - graze * 2,
      this.presence
    );
  }

  protected override leave() {
    super.leave();
    this.root.rotation.y = 0;
  }
}

// ---- Le yéti timide : le sapin toujours entre le kart et lui ----

/** Il se tient à tant de px du tronc ; il se penche de tant pour regarder */
const HIDE = 11;
const PEEK = 9.5;

export class ShyYeti extends RareCreature {
  private readonly arms: Group[] = [];
  private round = 0;
  private lean = 0;

  constructor(kind: RareKind, island: Island, spots: readonly RareSpot[]) {
    super(kind, island, spots);
    this.piece(yetiBody());
    const arm = yetiArm();
    for (const side of [-1, 1]) {
      const at = new Group();
      at.position.set(0.6, side * 6.6, 13.4);
      at.scale.y = side;
      this.piece(arm, at as Group);
      this.root.add(at);
      this.arms.push(at);
    }
  }

  protected override settle() {
    super.settle();
    this.round = this.toKart().angle + Math.PI;
  }

  protected live(dt: number) {
    if (this.state === "flash") {
      this.flee(dt);
      return;
    }
    // Sa place : le tronc ; il tourne autour pour rester caché du kart
    this.x = this.y = 0;
    const { angle } = this.toKart();
    const gap = turnTo(this.round, angle + Math.PI);
    this.round += Math.max(-1.3 * dt, Math.min(1.3 * dt, gap));
    // (d'un côté, puis de l'autre ; il fait coucu de la main du côté où il se penche)
    const beat = this.time * 0.55;
    const side = Math.sin(beat) > 0 ? 1 : -1;
    const lean = Math.min(1, Math.max(0, Math.abs(Math.sin(beat)) * 1.9 - 0.6));
    const across = this.round + Math.PI / 2;
    this.lean = lean;
    const out = PEEK * lean * side;
    this.x = Math.cos(this.round) * HIDE + Math.cos(across) * out;
    this.y = -(Math.sin(this.round) * HIDE + Math.sin(across) * out);
    this.heading = this.round + Math.PI;
    this.root.rotation.x = 0;
    // (il regarde vers le kart : sa gauche, +y, est du côté opposé à `across`)
    for (const [k, arm] of this.arms.entries()) {
      const mine = (k === 0 ? 1 : -1) === side;
      const wave = mine ? lean : 0;
      arm.rotation.set(
        (k === 0 ? 1 : -1) *
          -(-0.75 + wave * (1.75 + 0.35 * Math.sin(this.time * 9))),
        0,
        0
      );
    }
    this.put(Math.sin(this.time * 1.7) * 0.3, this.presence);
  }

  /** Découvert quand il se penche pour faire coucou, pas derrière son sapin */
  protected override get posing(): boolean {
    return this.lean > 0.9;
  }

  /** Les mains sur les yeux, à grandes enjambées, tout droit loin du kart */
  private flee(dt: number) {
    const t = this.since;
    for (const [k, arm] of this.arms.entries()) {
      const s = k === 0 ? -1 : 1;
      const up = Math.min(1, t * 6);
      arm.rotation.set(-s * -0.55 * up, 0, -s * 1.75 * up);
    }
    const { angle } = this.toKart();
    if (t < 0.5) {
      this.put(0, 1);
      return;
    }
    this.face(angle + Math.PI, dt, 7);
    this.walk(52 * dt);
    const stride = (t - 0.5) * 7.5;
    this.root.rotation.x = Math.sin(stride) * 0.2;
    const left = this.kind.leaving - t;
    this.put(Math.abs(Math.sin(stride)) * 4.5, Math.min(1, left * 2.2));
  }
}

// ---- Le macareux pirate : son trésor au bec ----

/** Sa pièce tombée attend tant de secondes ; le kart la ramasse d'aussi près (px) */
const COIN_STAYS = 40;
const COIN_REACH = 11;
const COIN_WORTH = 30;

export class PiratePuffin extends RareCreature {
  private readonly coin: Mesh;
  private readonly wings: Group[] = [];
  private dropped = -Infinity;
  private flying = 0;

  constructor(kind: RareKind, island: Island, spots: readonly RareSpot[]) {
    super(kind, island, spots);
    this.size = 1.2;
    this.piece(piratePuffin());
    const wing = puffinWing();
    for (const side of [-1, 1]) {
      const at = new Group();
      at.position.set(-0.4, side * 1.45, 3.6);
      at.scale.y = side;
      this.piece(wing, at);
      this.root.add(at);
      this.wings.push(at);
    }
    this.coin = this.piece(pirateCoin());
  }

  protected live(dt: number) {
    const fleeing = this.state === "flash";
    this.renderCoin();
    if (!fleeing) {
      this.flying = 0;
      // (trois pas, un coup d'œil à droite, un à gauche, demi-tour)
      const beat = this.time % 9;
      const walking = beat < 3.4;
      if (walking) {
        this.walk(dt * 2.6);
      } else if (beat > 8) {
        this.heading += dt * Math.PI;
      }
      const look = walking ? 0 : Math.sin((beat - 3.4) * 1.9) * 0.9;
      const turned = this.heading;
      this.heading += beat < 8 ? look : 0;
      this.root.rotation.x = walking ? Math.sin(this.time * 9) * 0.16 : 0;
      this.put(0, this.presence);
      this.heading = turned;
      this.flap(0.25);
      return;
    }
    // Il s'enfuit en se dandinant, puis s'envole
    const t = this.since;
    this.face(this.toKart().angle + Math.PI, dt, 9);
    this.walk(dt * (t < 0.7 ? 26 : 62));
    this.flying = t < 0.7 ? 0 : ((t - 0.7) / 2.3) ** 1.3 * 46;
    this.root.rotation.x = t < 0.7 ? Math.sin(t * 30) * 0.3 : 0;
    this.put(this.flying, Math.min(1, (this.kind.leaving - t) * 1.6));
    this.flap(0.2 + 0.9 * Math.sin(t * 34));
  }

  protected override leave() {
    super.leave();
    this.dropped = this.time;
    // (la pièce reste là où il était, sur le sol)
    this.group.attach(this.coin);
    this.coin.scale.setScalar(1.9);
    this.coin.position.set(this.x, -this.y, this.root.position.z + 2.4);
  }

  protected override settle() {
    super.settle();
    this.root.add(this.coin);
    this.coin.scale.setScalar(1);
    this.coin.position.set(3.1, 0, 4.4);
    this.coin.rotation.set(0, 0, 0);
    this.coin.visible = true;
    this.dropped = -Infinity;
  }

  /** La pièce tombée : elle tourne, le kart passe dessus */
  private renderCoin() {
    if (this.dropped === -Infinity || !this.coin.visible) {
      return;
    }
    this.coin.rotation.z = this.time * 4;
    const spot = this.spot!;
    const d = Math.hypot(
      this.kartX - spot[0] - this.coin.position.x,
      this.kartY - spot[1] + this.coin.position.y
    );
    if (d < COIN_REACH) {
      this.coin.visible = false;
      this.events.coin?.(COIN_WORTH);
    }
  }

  private flap(angle: number) {
    for (const [k, wing] of this.wings.entries()) {
      wing.rotation.x = (k === 0 ? 1 : -1) * (1.25 - angle);
    }
  }

  /** (parti, sa pièce l'attend encore un moment : son groupe reste montré) */
  override update(
    ...args: Parameters<RareAnimal["update"]>
  ): ReturnType<RareAnimal["update"]> {
    super.update(...args);
    if (this.state !== "hidden") {
      return;
    }
    const waits =
      this.coin.visible &&
      this.dropped > -Infinity &&
      this.time - this.dropped < COIN_STAYS;
    this.root.visible = false;
    this.group.visible = waits;
    if (waits) {
      this.renderCoin();
    }
  }
}

// ---- Le bébé dinosaure : il prend le kart pour sa mère ----

/** Il l'a vue d'aussi près ; il la suit tant de secondes ; puis il bâille */
const MOTHER = 105;
const FOLLOWS = 11;
const YAWN = 2.2;
/** Il trotte devant le kart et à côté (px), à cette vitesse au plus (px/s) */
const AHEAD = 26;
const ASIDE = 24;
const TROT = 105;
/** Il ne marche pas dans l'œuf (px autour) */
const EGG_CLEAR = 26;
export const EGG = { x: 15_743, y: 12_065 } as const;

export class BabyDino extends RareCreature {
  private readonly head: Group;
  private readonly legs: Group[] = [];
  private mood: "waits" | "follows" | "yawns" | "home" = "waits";
  private moodAt = 0;
  private step = 0;
  /** Où va le kart (rad, à sa dernière avancée), où il était */
  private course = 0;
  private lastX = 0;
  private lastY = 0;
  /** Le côté du kart où il trotte (1 : sa gauche) */
  private flank = 1;

  constructor(kind: RareKind, island: Island, spots: readonly RareSpot[]) {
    super(kind, island, spots);
    this.size = 1.3;
    this.piece(dinoBody());
    this.head = new Group();
    this.head.position.set(1.1, 0, 5.4);
    this.piece(dinoHead(), this.head);
    this.root.add(this.head);
    const leg = dinoLeg();
    for (const side of [-1, 1]) {
      const at = new Group();
      at.position.set(-0.2, side * 1.45, 2.4);
      this.piece(leg, at);
      this.root.add(at);
      this.legs.push(at);
    }
  }

  protected override settle() {
    super.settle();
    this.become("waits");
  }

  protected live(dt: number) {
    const { angle, far } = this.toKart();
    const t = this.time - this.moodAt;
    const dx = this.kartX - this.lastX;
    const dy = -(this.kartY - this.lastY);
    if (Math.hypot(dx, dy) > 0.05) {
      this.course = Math.atan2(dy, dx);
      this.lastX = this.kartX;
      this.lastY = this.kartY;
    }
    let speed = 0;
    this.head.rotation.set(0, 0, 0);
    let yawn = 0;
    if (this.state !== "flash" && this.state !== "fading") {
      switch (this.mood) {
        case "waits": {
          this.face(angle, dt, 1.2);
          this.head.rotation.x = Math.sin(this.time * 1.6) * 0.18;
          if (far < MOTHER && this.state === "out") {
            this.become("follows");
            this.flank = Math.sin(angle + Math.PI - this.course) >= 0 ? 1 : -1;
            const at = this.at!;
            this.events.sound?.(this.kind.species, "call", at.x, at.y);
          }
          break;
        }
        case "follows": {
          // (à côté du kart, un peu devant : la caméra le voit trotter)
          const spot = this.spot!;
          const cos = Math.cos(this.course);
          const sin = Math.sin(this.course);
          const toX =
            this.kartX + cos * AHEAD - sin * ASIDE * this.flank - spot[0];
          const toY =
            this.kartY - sin * AHEAD - cos * ASIDE * this.flank - spot[1];
          const left = Math.hypot(toX - this.x, toY - this.y);
          // (arrivé : il se tourne vers sa mère)
          this.face(
            left > 5 ? Math.atan2(this.y - toY, toX - this.x) : angle,
            dt,
            8
          );
          speed = left > 5 ? Math.min(TROT, left * 3) : 0;
          if (t > FOLLOWS || far > 260) {
            this.become("yawns");
          }
          break;
        }
        case "yawns": {
          yawn = Math.sin(Math.min(1, t / YAWN) * Math.PI);
          if (t > YAWN) {
            this.become("home");
          }
          break;
        }
        case "home": {
          const spot = this.spot!;
          const left = Math.hypot(
            EGG.x - spot[0] - this.x,
            EGG.y - spot[1] - this.y
          );
          const home = Math.atan2(
            -(EGG.y - spot[1] - this.y),
            EGG.x - spot[0] - this.x
          );
          this.face(home, dt, 4);
          speed = 30;
          if (left < EGG_CLEAR + 3 || t > 14) {
            this.leave();
          }
          break;
        }
      }
    }
    this.walk(speed * dt);
    this.keepOutOfEgg();
    this.step += speed * dt * 0.42;
    const swing = Math.min(1, speed / 12) * 0.75;
    for (const [k, leg] of this.legs.entries()) {
      leg.rotation.y = Math.sin(this.step * 2 + k * Math.PI) * swing;
    }
    this.root.rotation.x =
      Math.sin(this.step * 2) * 0.09 * Math.min(1, speed / 12);
    this.head.rotation.y = -0.75 * yawn;
    this.head.scale.setScalar(1 + 0.12 * yawn);
    const hop = Math.abs(Math.sin(this.step)) * Math.min(1, speed / 30) * 0.9;
    const size =
      this.state === "flash"
        ? Math.max(0, 1 - this.since / this.kind.leaving)
        : this.presence;
    this.put(hop, size);
  }

  private become(mood: BabyDino["mood"]) {
    this.mood = mood;
    this.moodAt = this.time;
  }

  private keepOutOfEgg() {
    const spot = this.spot!;
    const dx = spot[0] + this.x - EGG.x;
    const dy = spot[1] + this.y - EGG.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < EGG_CLEAR) {
      this.x += (dx / d) * (EGG_CLEAR - d);
      this.y += (dy / d) * (EGG_CLEAR - d);
    }
  }
}

const MAKERS: Record<
  RareId,
  new (kind: RareKind, island: Island, spots: readonly RareSpot[]) => RareAnimal
> = {
  "mouton-nuage": CloudSheep,
  "yeti-timide": ShyYeti,
  "macareux-pirate": PiratePuffin,
  "bebe-dinosaure": BabyDino,
};

/** Les animaux rares de l'île (le renard blanc à part : hub-rare-fox.ts) */
export function createRareAnimals(island: Island): RareAnimal[] {
  return (island.info.rareFauna ?? []).flatMap(({ species, spots }) => {
    const id = species as RareId;
    const Maker = MAKERS[id];
    return Maker && spots.length > 0
      ? [new Maker(RARE_KINDS[id], island, spots)]
      : [];
  });
}

/** Le miroir de la découverte vise le milieu de son corps (null : pas un rare) */
export function rareTrack(prop: string): FaunaTrack | null {
  const kind: RareKind | undefined = Object.values(RARE_KINDS).find(
    (one) => one.prop === prop
  );
  return kind
    ? {
        members: 1,
        radius: kind.radius,
        at: (_k, _seed, _t, _night, out) => {
          // (depuis le sol : celui qui flotte est visé en l'air)
          out.set(0, 0, kind.middle + (kind.float ?? 0));
          return true;
        },
      }
    : null;
}
