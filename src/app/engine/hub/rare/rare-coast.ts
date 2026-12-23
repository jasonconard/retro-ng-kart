import type { Island } from "../island";
import type { RareSpot } from "./rare-animal";
import { PuppetCreature, TAU, chance, ease } from "./rare-creature";
import {
  crabClaw,
  crabEye,
  crabLeg,
  islandTurtle,
  kartShell,
  parrotFeather,
  parrotHead,
  parrotWing,
  phantomParrot,
  starWhale,
  turtleFlipper,
  turtleHead,
  turtleLids,
  whaleDrop,
} from "./rare-models-coast";
import { RARE_KINDS, RareKind } from "./rare-table";

type Make = [kind: RareKind, island: Island, spots: readonly RareSpot[]];

// ---- La baleine aux étoiles : elle souffle, saute au ralenti, replonge ----

/** Un tour de sa vie (s) : elle flotte, plonge, saute, nage dessous */
const ROUND = 20;
const DIVES = 8;
const LEAPS = 10;
const LEAP = 5;
const SPRAY = 24;

export class StarWhale extends PuppetCreature {
  private up = 0;

  constructor(...make: Make) {
    super(...make, { drop: [whaleDrop(), SPRAY] });
    this.appear = 2;
    this.piece(starWhale());
  }

  protected override get posing(): boolean {
    return this.up > -6;
  }

  protected live(dt: number) {
    const t = this.since;
    const away = this.state === "flash";
    const beat = away ? 0 : t % ROUND;
    this.heading += dt * 0.1;
    this.walk(dt * 11);
    let up = -2 + Math.sin(this.time * 1.1) * 1.2;
    let pitch = 0;
    if (away) {
      const k = ease(t / this.kind.leaving);
      up -= 46 * k;
      pitch = 0.5 * Math.sin(Math.PI * Math.min(1, k * 1.4));
    } else if (beat > DIVES && beat < LEAPS) {
      const k = (beat - DIVES) / (LEAPS - DIVES);
      up -= 32 * ease(k);
      pitch = 0.45 * Math.sin(Math.PI * k);
    } else if (beat >= LEAPS && beat < LEAPS + LEAP) {
      // (un grand arc, au ralenti)
      const k = (beat - LEAPS) / LEAP;
      up = -34 + 76 * Math.sin(Math.PI * k);
      pitch = -0.85 * Math.cos(Math.PI * k);
    } else if (beat >= LEAPS + LEAP) {
      const k = (beat - LEAPS - LEAP) / (ROUND - LEAPS - LEAP);
      up -= 32 * (1 - ease(k * 1.3 - 0.3));
    }
    up -= 40 * (1 - this.presence);
    this.up = up;
    this.root.rotation.y = pitch;
    this.root.rotation.x = Math.sin(this.time * 0.6) * 0.05;
    this.put(up, 1);
    this.puppet.begin();
    if (away) {
      return;
    }
    // Son souffle ; la gerbe quand elle sort et quand elle retombe
    const spout = beat > 1.6 && beat < 4.6 ? beat - 1.6 : -1;
    const splash =
      beat > LEAPS + 0.5 && beat < LEAPS + 2.4
        ? beat - LEAPS - 0.5
        : beat > LEAPS + LEAP - 0.7 && beat < LEAPS + LEAP + 1.6
          ? beat - LEAPS - LEAP + 0.7
          : -1;
    for (let k = 0; k < SPRAY; k++) {
      if (spout >= 0) {
        const s = spout - chance(k) * 1.5;
        if (s > 0) {
          const a = chance(k + 30) * TAU;
          this.limb(
            "drop",
            k,
            [
              14 + Math.cos(a) * s * 5,
              Math.sin(a) * s * 5,
              Math.max(-4, 9 + 30 * s - 21 * s * s),
            ],
            [0, 0, 0],
            1.3
          );
        }
      } else if (splash >= 0) {
        const a = chance(k + 60) * TAU;
        const r = 10 + (8 + chance(k + 90) * 16) * splash;
        const z = (22 + chance(k + 9) * 22) * splash - 24 * splash * splash;
        this.free(
          "drop",
          k,
          [this.x + Math.cos(a) * r, -this.y + Math.sin(a) * r, z],
          z > -2 ? 2.1 : 0
        );
      }
    }
  }
}

// ---- Le bernard-l'ermite au kart : il conduit de côté ----

/** Il va et vient de tant de px, de côté */
const PATROL = 20;

export class FisherHermit extends PuppetCreature {
  private side = 1;
  private gone = 0;
  private out = 1;
  private pace = 0;

  constructor(...make: Make) {
    super(...make, {
      leg: [crabLeg(), 6],
      claw: [crabClaw(), 2],
      eye: [crabEye(), 2],
    });
    this.size = 1.1;
    this.piece(kartShell());
  }

  protected override settle() {
    super.settle();
    this.gone = 0;
    this.out = 1;
  }

  protected live(dt: number) {
    const t = this.since;
    const away = this.state === "flash";
    this.out += ((away ? 0 : 1) - this.out) * Math.min(1, dt * 9);
    // (trois secondes de côté, une pause, demi-tour)
    const beat = this.time % 4.4;
    const moves = !away && beat < 3.2;
    if (moves) {
      const step = 8.5 * dt * this.side;
      this.gone += step;
      this.x -= Math.sin(this.heading) * step;
      this.y -= Math.cos(this.heading) * step;
      this.pace += dt * 11;
      if (Math.abs(this.gone) > PATROL) {
        this.side = -Math.sign(this.gone);
      }
    }
    const out = this.out;
    const bury = away
      ? ease((t - this.kind.leaving + 1.4) / 1.4)
      : 1 - this.presence;
    this.root.rotation.x = moves ? Math.sin(this.pace) * 0.05 : 0;
    this.root.rotation.y = -0.06 * out;
    this.put(
      2.6 * out -
        1.6 * (1 - out) -
        bury * 17 +
        (moves ? Math.abs(Math.sin(this.pace)) * 0.5 : 0),
      1
    );
    this.puppet.begin();
    if (out > 0.04) {
      for (let k = 0; k < 6; k++) {
        const side = k < 3 ? 1 : -1;
        const n = k % 3;
        const swing = moves
          ? Math.sin(this.pace + n * 2 + (side > 0 ? 0 : 1.6)) * 0.4
          : 0;
        this.limb(
          "leg",
          k,
          [6.4 - n * 1.1, side * 2.4, 2.6],
          [side * swing * 0.5, 0, side * (0.75 - n * 0.55) * -1],
          [out, side * out, out]
        );
      }
      for (const [k, side] of [-1, 1].entries()) {
        const snap = Math.sin(this.time * 2.4 + k * 2) * 0.16;
        this.limb(
          "claw",
          k,
          [7, side * 2.6, 3.4],
          [0, -0.25 + snap, side * 0.4],
          [out, side * out, out]
        );
      }
    }
    // (deux yeux, toujours : au bout de leurs tiges, ou au fond de l'épave)
    const blink = away && t % 2.6 > 2.4 ? 0.15 : 1;
    for (const [k, side] of [-1, 1].entries()) {
      this.limb(
        "eye",
        k,
        [7.4 - 0.6 * (1 - out), side * 1.5, 4.4 - 3 * (1 - out)],
        [side * 0.16, 0, Math.sin(this.time * 0.9) * 0.3],
        [0.95, 0.95, 0.95 * blink]
      );
    }
  }
}

// ---- La tortue-île : l'îlot qui manque sur la carte ----

/** Le kart si près, elle ouvre un œil ; elle nage tant de s, puis plonge */
const WAKES = 150;
const SWIMS = 16;

export class IslandTurtle extends PuppetCreature {
  private woke = -Infinity;
  private asleep = true;

  constructor(...make: Make) {
    super(...make, {
      head: [turtleHead(), 1],
      lid: [turtleLids(), 1],
      flipper: [turtleFlipper(), 4],
    });
    this.appear = 2.5;
    this.piece(islandTurtle());
  }

  protected override settle() {
    super.settle();
    this.asleep = true;
    this.woke = -Infinity;
  }

  protected override get posing(): boolean {
    return !this.asleep && this.time - this.woke > 1.2;
  }

  protected live(dt: number) {
    const away = this.state === "flash";
    const { angle, far } = this.toKart();
    if (this.asleep && this.state === "out" && far < WAKES) {
      this.asleep = false;
      this.woke = this.time;
      const { x, y } = this.at!;
      this.events.sound?.(this.kind.species, "call", x, y);
    }
    const awake = this.asleep ? 0 : this.time - this.woke;
    const open = ease((awake - 0.3) / 1);
    const swims = ease((awake - 3) / 2);
    if (swims > 0) {
      this.face(angle + Math.PI, dt, 0.35);
      this.walk(13 * swims * dt);
      if (awake > SWIMS && !away) {
        this.leave();
      }
    }
    const dive = away ? ease(this.since / this.kind.leaving) : 0;
    this.root.rotation.y = 0.3 * Math.sin(Math.PI * Math.min(1, dive * 1.3));
    this.root.rotation.x = Math.sin(this.time * 0.8) * 0.025;
    this.put(
      Math.sin(this.time * 0.9) * 0.7 - 46 * dive - 40 * (1 - this.presence),
      1
    );
    this.puppet.begin();
    // (endormie : la tête à fleur d'eau, les yeux clos)
    const lift = -3.4 + 5.2 * open;
    const look = open * (1 - swims) * 0.35;
    this.limb("head", 0, [24, 0, lift], [0, -0.1 * open, look]);
    if (open < 0.98) {
      this.limb(
        "lid",
        0,
        [24, 0, lift + open * 1.6],
        [0, -0.1 * open, look],
        [1, 1, 1 - open * 0.55]
      );
    }
    const stroke = Math.sin(this.time * 1.7);
    for (const [k, [x, side, big]] of [
      [13, 1, 1.25],
      [13, -1, 1.25],
      [-17, 1, 0.8],
      [-17, -1, 0.8],
    ].entries()) {
      const row = swims * stroke * (x > 0 ? 1 : -1);
      this.limb(
        "flipper",
        k,
        [x, side * 16, 0.4],
        [side * (0.05 + row * 0.25), 0, side * (row * 0.45 - 0.1)],
        [big, side * big, big]
      );
    }
  }
}

// ---- Le perroquet fantôme : il répète le moteur, en plus aigu ----

/** Le kart passe à cette vitesse (px/s), à cette distance : il l'imite, après un temps */
const PASSES = 45;
const LISTENS = 190;
const LATE = 0.9;
const AGAIN = 6;
const FEATHERS = 12;
const PALE = 0.7;
const MAST = RARE_KINDS["perroquet-fantome"].float;

export class PhantomParrot extends PuppetCreature {
  private mimics = Infinity;
  private last = -Infinity;
  private wasX = 0;
  private wasY = 0;

  constructor(...make: Make) {
    super(
      ...make,
      {
        head: [parrotHead(), 1],
        wing: [parrotWing(), 2],
        feather: [parrotFeather(), FEATHERS],
      },
      PALE
    );
    this.size = 1.35;
    this.piece(phantomParrot());
  }

  protected live(dt: number) {
    const t = this.since;
    const away = this.state === "flash";
    const { angle, far } = this.toKart();
    const speed =
      Math.hypot(this.kartX - this.wasX, this.kartY - this.wasY) /
      Math.max(dt, 1e-3);
    this.wasX = this.kartX;
    this.wasY = this.kartY;
    if (!away && this.state === "out") {
      if (
        speed > PASSES &&
        speed < 2000 &&
        far < LISTENS &&
        this.time - this.last > AGAIN
      ) {
        this.last = this.time;
        this.mimics = this.time + LATE;
      }
      if (this.time >= this.mimics) {
        this.mimics = Infinity;
        const { x, y } = this.at!;
        this.events.sound?.(this.kind.species, "call", x, y);
      }
    }
    this.face(angle + 0.4, dt, 2.5);
    const talks = Math.max(
      0,
      1 - Math.abs(this.time - this.last - LATE - 0.5) / 0.7
    );
    // (il rit, la tête renversée, et s'efface plume par plume)
    const laugh = away ? Math.abs(Math.sin(t * 13)) * (1 - ease(t - 1.4)) : 0;
    const left = away ? 1 - ease((t - 0.9) / 1.8) : this.presence;
    this.material.opacity = PALE * (away ? 1 - 0.5 * ease(t / 3) : left);
    this.root.rotation.x = Math.sin(this.time * 1.6) * 0.06;
    this.put(MAST + laugh * 0.5, left);
    this.puppet.begin();
    this.limb(
      "head",
      0,
      [0.4, 0, 6.6],
      [
        Math.sin(this.time * 0.7) * 0.25,
        -0.55 * laugh - 0.3 * talks * Math.abs(Math.sin(this.time * 22)),
        0,
      ]
    );
    const fold = 1.3 - 0.8 * laugh - 0.4 * talks;
    for (const [k, side] of [-1, 1].entries()) {
      this.limb(
        "wing",
        k,
        [-0.2, side * 1.6, 6],
        [-side * fold, 0, 0],
        [1, side, 1]
      );
    }
    if (away) {
      for (let k = 0; k < FEATHERS; k++) {
        const s = t - 0.7 - k * 0.14;
        if (s > 0) {
          const sway = Math.sin(s * 3 + k) * 3;
          this.free(
            "feather",
            k,
            [
              (chance(k) - 0.5) * 5 + sway,
              (chance(k + 20) - 0.5) * 5 + s * 3,
              this.root.position.z + 3 + chance(k + 40) * 5 - s * 4.5,
            ],
            1.5 * (1 - ease((t - this.kind.leaving + 0.8) / 0.8)),
            [sway * 0.3, 0.3, k * 2 + s]
          );
        }
      }
    }
  }
}
