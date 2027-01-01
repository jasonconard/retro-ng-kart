import { Scene } from "three";
import { Racer } from "../../models/racer";
import { AIM_FORWARD, PowerAim, PowerId, ROLL_TIME } from "../../models/power";
import {
  ItemMessage,
  KartFx,
  UseAim,
  UseState,
} from "../../multi/multi-protocol";
import {
  HitHow,
  PowerHost,
  Powers,
  PowersOptions,
  SLOW,
  shockSpeed,
} from "../../world/powers";
import { mayKeepItem } from "../../race/talents";

/**
 * The objects of a race of the island run together (an online party), round the
 * races' own (world/powers.ts, untouched): simple and sturdy, for friends rather
 * than for a tournament.
 *
 * The HOST decides. Its Powers runs as alone, every kart in it (the guests' where
 * the network draws them): it takes the boxes, draws each kart's object by its rank
 * (the guests' too), judges what touches whom. After each of its steps it looks at
 * what changed on the guests' karts (spinning, poisoned, pushed, their object, their
 * shield) and tells it (`fx`); a shield gone, on any kart, is told too (its bubble).
 * Each object used on its side (its own, its AIs', the karts of the guests lost an
 * AI drives) is told to the guests (`used`). A guest's « use » is played where the
 * guest says it was, if the host sees it holds an object (else its object as the
 * host sees it is sent back).
 *
 * A GUEST plays everything for the eye only: the boxes go when a kart drives
 * through them, what is thrown flies, lies, bursts on its screen too, but nothing it
 * plays touches anybody nor gives anything (each kart's object, its effects, kept
 * as before every step). Its own object it uses at once (its boost, its shield, what
 * it throws) and tells the host; driving through a box turns the reel at once, the
 * host's draw fills it. What befalls its kart comes from the host.
 *
 * An object held behind a kart: the guest says when it holds its own (`hold`), the
 * host tells every guest what each kart is seen carrying (`carry`: an object held
 * behind it, the stars round it), as it changes.
 *
 * Hat Trick's talent (race/talents.ts) is the host's draw too: a guest's object that
 * stays in its hand comes back as the host's `fx` item, no more messages.
 *
 * A message lost is an object lost: nothing waits for an answer.
 */

/** The reel turns this long (ms: models/power.ts, the same as offline) */
export { ROLL_TIME };
/** After a hit, safe this long more (ms), its speed kept (world/powers.ts) */
const SAFE_AFTER_HIT = 1500;
const HIT_SPEED = 0.25;

/** What the objects need of the race together */
export interface OnlineItemsLink {
  /** This side hosts the party: it decides */
  readonly host: boolean;
  /** This player's kart */
  readonly me: Racer;
  /** A kart's id on the grid */
  idOf(racer: Racer): string | undefined;
  racerOf(id: string): Racer | undefined;
  /** Driven elsewhere (its state the network's) */
  remote(racer: Racer): boolean;
  /** To the others (the host: to the guests racing but `except`; a guest: to its host) */
  send(message: ItemMessage, except?: string): void;
  /** This player's kart put where a swap took it (the host's word) */
  place?(racer: Racer, place: readonly number[]): void;
}

/** What is kept of a kart around a step (what the objects may change) */
interface Snap {
  power: PowerId | null;
  powerUses: number;
  powerRollUntil: number;
  powerUseAt: number;
  spinUntil: number;
  flipAt: number;
  shieldUntil: number;
  poisonUntil: number;
  slowUntil: number;
  knockX: number;
  knockY: number;
  accelerationLevel: number;
}

function snap(racer: Racer, out: Partial<Snap> = {}): Snap {
  out.power = racer.power;
  out.powerUses = racer.powerUses;
  out.powerRollUntil = racer.powerRollUntil;
  out.powerUseAt = racer.powerUseAt;
  out.spinUntil = racer.spinUntil;
  out.flipAt = racer.flipAt;
  out.shieldUntil = racer.shieldUntil;
  out.poisonUntil = racer.poisonUntil;
  out.slowUntil = racer.slowUntil;
  out.knockX = racer.knockX;
  out.knockY = racer.knockY;
  out.accelerationLevel = racer.accelerationLevel;
  return out as Snap;
}

/** A guest's kart as it was: its object, its effects (not its shield: its own use's) */
function restore(racer: Racer, was: Snap) {
  racer.power = was.power;
  racer.powerUses = was.powerUses;
  racer.powerRollUntil = was.powerRollUntil;
  racer.powerUseAt = was.powerUseAt;
  racer.poisonUntil = was.poisonUntil;
  racer.knockX = was.knockX;
  racer.knockY = was.knockY;
  racer.accelerationLevel = was.accelerationLevel;
}

const round = (value: number, decimals: number) => {
  const scale = 10 ** decimals;
  return Math.round(value * scale) / scale;
};

/** An aim as sent (rounded) */
export function sentAim(aim: PowerAim): UseAim {
  return [round(aim.x, 2), round(aim.y, 2), round(aim.reach, 2)];
}

/** An aim as received */
export function aimOf(a: UseAim): PowerAim {
  return { x: a[0], y: a[1], reach: a[2] };
}

/** A kart's height as sent (not known yet: the ground's level) */
const heightOf = (racer: Racer) => (Number.isFinite(racer.h) ? racer.h : 0);

/** Where a kart uses its object, as sent */
export function useState(racer: Racer): UseState {
  return [
    round(racer.x, 1),
    round(racer.y, 1),
    round(heightOf(racer), 1),
    round(racer.angle, 3),
    round(racer.speed, 2),
  ];
}

/** The pose a use is played from (kept to be put back) */
interface Pose {
  x: number;
  y: number;
  h: number;
  angle: number;
  speed: number;
  spinUntil: number;
  fallStart: number;
}

export class OnlinePowers extends Powers {
  private readonly karts: Racer[];
  private readonly gate: { quiet: boolean };
  private readonly before = new Map<Racer, Snap>();
  private depth = 0;
  /** The kart whose object is being used (its uses' going down is no news) */
  private user: Racer | null = null;
  /** A guest's use played on the host: its id (not told back to it) */
  private origin: string | undefined;
  private readonly sound: PowerHost["sound"];
  /** A guest's own kart drove through a box in the step played */
  private took = false;
  private readonly setBonus: PowerHost["setBonus"];
  /** A guest: the object its kart used up last (Hat Trick's may come back) */
  private spent: PowerId | null = null;
  /** The host: what each kart was last told carrying (Powers.carried) */
  private readonly told = new Map<Racer, string>();

  constructor(
    scene: Scene,
    racers: Racer[],
    host: PowerHost,
    private readonly link: OnlineItemsLink,
    options: PowersOptions = {}
  ) {
    const gate = { quiet: false };
    super(
      scene,
      racers,
      {
        ...host,
        // (the others' boxes and objects heard of: silent, as an AI's)
        sound: (kind) => {
          if (!gate.quiet) {
            host.sound(kind);
          }
        },
      },
      null,
      options
    );
    this.karts = racers;
    this.gate = gate;
    this.sound = (kind) => host.sound(kind);
    this.setBonus = (racer, amount, duration) =>
      host.setBonus(racer, amount, duration);
  }

  // ---- Each step ----

  override update(now: number) {
    const me = this.link.me;
    const had = me.power !== null || me.powerRollUntil > now;
    if (this.link.host) {
      this.quietly(() => this.judged(now, null, () => super.update(now)));
      this.tellCarried(now);
    } else {
      this.played(() => this.quietly(() => super.update(now)));
      // (its kart through a box: the reel turns, the host's draw fills it)
      const took = this.took;
      this.took = false;
      if (took && !had) {
        me.powerRollUntil = now + ROLL_TIME;
      }
    }
    if (!had && (me.power !== null || me.powerRollUntil > now)) {
      this.sound("pickup");
      this.sound("roll");
    }
  }

  override contact(a: Racer, b: Racer, now: number) {
    // (a guest: the host judges the shields' shocks)
    if (this.link.host) {
      this.judged(now, null, () => super.contact(a, b, now));
    }
  }

  override hit(
    racer: Racer,
    now: number,
    spin: number,
    by: Racer | null = null,
    how: HitHow = {}
  ): boolean {
    // (a guest touches nobody: the host says who was hit)
    return this.link.host ? super.hit(racer, now, spin, by, how) : false;
  }

  /** (a guest sickens nobody: the host says, its poison and its slowing) */
  protected override sicken(racer: Racer, now: number) {
    if (this.link.host) {
      super.sicken(racer, now);
    }
  }

  /** (an object kept by Hat Trick: the host's draw) */
  protected override keeps(racer: Racer, power: PowerId): boolean {
    return this.link.host && super.keeps(racer, power);
  }

  /**
   * Held behind its kart or not: a guest's own told to the host, the host's karts'
   * (its own, its AIs') told with the next step's `carry`
   */
  override hold(racer: Racer, now: number, on: boolean): boolean {
    const was = racer.holding;
    const held = super.hold(racer, now, on);
    if (!this.link.host && racer === this.link.me && racer.holding !== was) {
      this.link.send({ t: "hold", on: racer.holding ? 1 : 0 });
    }
    return held;
  }

  /**
   * A trap of the circuit hits a kart (the island's features): the kart's own
   * player's side judges it (a kart driven elsewhere: nothing here)
   */
  trapHit(racer: Racer, now: number, spin: number): boolean {
    if (this.link.remote(racer)) {
      return false;
    }
    if (!this.link.host) {
      return super.hit(racer, now, spin);
    }
    let hit = false;
    this.judged(now, null, () => (hit = super.hit(racer, now, spin)));
    return hit;
  }

  override use(racer: Racer, now: number, aim: PowerAim = AIM_FORWARD) {
    if (!this.ready(racer, now)) {
      return;
    }
    const power = racer.power as PowerId;
    const a = sentAim(aim);
    // (played here as sent: the same aim on every side)
    aim = aimOf(a);
    if (this.link.host) {
      const id = this.link.idOf(racer);
      const quiet = racer !== this.link.me;
      this.struck = null;
      const s = useState(racer);
      this.judged(now, racer, () =>
        quiet
          ? this.quietly(() => super.use(racer, now, aim))
          : super.use(racer, now, aim)
      );
      if (id) {
        const v = this.struck && this.link.idOf(this.struck);
        this.link.send(
          { t: "used", id, p: power, a, s, ...(v ? { v } : {}) },
          this.origin
        );
      }
      return;
    }
    // (a guest: only its own kart's, played at once, told to the host)
    if (racer !== this.link.me) {
      return;
    }
    this.link.send({ t: "use", a, s: useState(racer) });
    const was = snap(racer);
    this.played(() => super.use(racer, now, aim));
    // (its object as it was, less the use: a stolen one comes from the host)
    racer.power = was.power;
    racer.powerUses = was.powerUses - 1;
    racer.powerRollUntil = was.powerRollUntil;
    racer.powerUseAt = was.powerUseAt;
    if (racer.powerUses <= 0) {
      racer.power = null;
      racer.powerUses = 0;
      this.spent = was.power;
    }
  }

  // ---- The messages ----

  /** An object's message (`from`: its sender's id), in the race's step at `now` */
  receive(from: string, message: ItemMessage, now: number) {
    switch (message.t) {
      case "use": {
        if (this.link.host) {
          this.guestUse(from, message.a, message.s, now);
        }
        break;
      }
      case "used": {
        if (!this.link.host) {
          this.replay(
            message.id,
            message.p,
            message.a,
            message.s,
            now,
            message.v
          );
        }
        break;
      }
      case "fx": {
        if (!this.link.host) {
          this.apply(message.id, message.fx, now);
        }
        break;
      }
      case "hold": {
        // (the host: a guest's kart holding its object, as the guest says)
        const racer = this.link.host ? this.link.racerOf(from) : undefined;
        if (racer && this.link.remote(racer)) {
          super.hold(racer, now, message.on === 1);
        }
        break;
      }
      case "carry": {
        // (a guest: another kart's object held, its stars round it, to be seen)
        const racer = this.link.host
          ? undefined
          : this.link.racerOf(message.id);
        if (racer && racer !== this.link.me) {
          racer.power = message.p;
          racer.powerUses = message.p === null ? 0 : message.n;
          racer.powerRollUntil = -1;
          racer.holding = message.h === 1 && message.p !== null;
        }
        break;
      }
    }
  }

  /**
   * The host: what each kart is seen carrying (an object held behind it, the stars
   * round it), told to the guests as it changes
   */
  private tellCarried(now: number) {
    for (const racer of this.karts) {
      const id = this.link.idOf(racer);
      if (!id) {
        continue;
      }
      const stars = this.orbiting(racer, now);
      const p = racer.holding || stars ? racer.power : null;
      const n = p === null ? 0 : racer.powerUses;
      const h = racer.holding ? 1 : 0;
      const key = `${p}:${n}:${h}`;
      if (this.told.get(racer) !== key) {
        this.told.set(racer, key);
        this.link.send({ t: "carry", id, p, n, h });
      }
    }
  }

  /**
   * The host: a guest's kart driven by it again (the guest back): its object as the
   * host knows it
   */
  resync(racer: Racer, now: number) {
    const id = this.link.idOf(racer);
    if (this.link.host && id) {
      this.link.send({
        t: "fx",
        id,
        fx: {
          item: [
            racer.power,
            racer.powerUses,
            racer.powerRollUntil > now ? 1 : 0,
          ],
        },
      });
    }
  }

  /**
   * The host: a guest's kart swapped by the magic hat: its new place to it (the
   * host's own karts are where the swap put them)
   */
  swapped(racer: Racer) {
    const id = this.link.idOf(racer);
    if (!this.link.host || !id || !this.link.remote(racer)) {
      return;
    }
    this.link.send({
      t: "fx",
      id,
      fx: {
        place: [
          round(racer.x, 1),
          round(racer.y, 1),
          round(heightOf(racer), 1),
          round(racer.rotation, 1),
          racer.nbCheckpoint,
          racer.turn,
        ],
      },
    });
  }

  /** The host: a guest uses its object, where it says it was */
  private guestUse(from: string, a: UseAim, s: UseState, now: number) {
    const racer = this.link.racerOf(from);
    if (!racer || !this.link.remote(racer)) {
      return;
    }
    const pose = this.pose(racer);
    this.moveTo(racer, s);
    // (it may be spinning on the host's side, the guest not yet: its object goes)
    racer.spinUntil = -1;
    racer.fallStart = -1;
    if (this.ready(racer, now)) {
      this.origin = from;
      this.use(racer, now, aimOf(a));
      this.origin = undefined;
    } else {
      // (no object on the host's side: the guest's put right)
      this.resync(racer, now);
    }
    this.unpose(racer, pose);
  }

  /** A guest: another kart's object used, played here for the eye */
  private replay(
    id: string,
    power: PowerId,
    a: UseAim,
    s: UseState,
    now: number,
    prey?: string
  ) {
    const racer = this.link.racerOf(id);
    if (!racer || racer === this.link.me) {
      return;
    }
    const pose = this.pose(racer);
    this.played(() => {
      this.moveTo(racer, s);
      racer.power = power;
      racer.powerUses = 1;
      racer.powerRollUntil = -1;
      racer.spinUntil = -1;
      racer.fallStart = -1;
      this.givenPrey = (prey && this.link.racerOf(prey)) || null;
      this.quietly(() => super.use(racer, now, aimOf(a)));
      this.givenPrey = null;
    });
    this.unpose(racer, pose);
  }

  /** A guest: what befalls a kart, as the host says */
  private apply(id: string, fx: KartFx, now: number) {
    const racer = this.link.racerOf(id);
    if (!racer) {
      return;
    }
    if (fx.unshield) {
      // (its bubble goes with the next step)
      racer.shieldUntil = -1;
      this.shieldBroken(racer);
    }
    if (racer !== this.link.me) {
      return;
    }
    if (fx.spin !== undefined) {
      racer.spinUntil = now + fx.spin;
      racer.flipAt = fx.heavy ? now : -1;
      racer.safeUntil = racer.spinUntil + SAFE_AFTER_HIT;
      racer.accelerationLevel *= HIT_SPEED;
      this.sound(fx.heavy ? "flip" : "hit");
    }
    if (fx.slow !== undefined && racer.slowUntil < now + fx.slow) {
      racer.slowUntil = now + fx.slow;
      this.setBonus(racer, SLOW.factor, fx.slow);
    }
    if (fx.poison !== undefined) {
      racer.poisonUntil = Math.max(racer.poisonUntil, now + fx.poison);
    }
    if (fx.knock) {
      racer.knockX += fx.knock[0];
      racer.knockY += fx.knock[1];
      if (fx.spin === undefined) {
        racer.accelerationLevel *= shockSpeed(racer);
      }
    }
    if (fx.item) {
      const [power, uses, roll] = fx.item;
      const rolling = racer.powerRollUntil > now;
      // (the one just used up, given back: kept in its hand)
      const kept =
        mayKeepItem(racer) &&
        roll !== 1 &&
        !rolling &&
        racer.power === null &&
        power !== null &&
        power === this.spent;
      this.spent = null;
      racer.power = uses > 0 ? power : null;
      racer.powerUses = racer.power === null ? 0 : uses;
      if (roll === 1) {
        if (!rolling && racer.power !== null) {
          racer.powerRollUntil = now + ROLL_TIME;
          this.sound("pickup");
          this.sound("roll");
        }
      } else {
        racer.powerRollUntil = Math.min(racer.powerRollUntil, now);
      }
      if (kept) {
        this.showKept(racer, now);
      }
    }
    if (fx.place) {
      this.link.place?.(racer, fx.place);
    }
  }

  // ---- What changed ----

  /**
   * The host: `run` judged, what it did to the guests' karts told to them (and a
   * shield gone, on any kart, to all); `user`: the kart using its object
   */
  private judged(now: number, user: Racer | null, run: () => void) {
    if (this.depth++ === 0) {
      this.user = user;
      for (const racer of this.karts) {
        const kept = this.before.get(racer);
        this.before.set(racer, snap(racer, kept));
      }
    }
    try {
      run();
    } finally {
      if (--this.depth === 0) {
        this.tell(now);
        this.user = null;
      }
    }
  }

  private tell(now: number) {
    for (const racer of this.karts) {
      const was = this.before.get(racer);
      const id = this.link.idOf(racer);
      if (!was || !id) {
        continue;
      }
      const fx: KartFx = {};
      if (was.shieldUntil > now && racer.shieldUntil <= now) {
        fx.unshield = true;
      }
      if (this.link.remote(racer)) {
        this.changes(racer, was, now, fx);
      }
      if (Object.keys(fx).length > 0) {
        this.link.send({ t: "fx", id, fx });
      }
    }
  }

  /** What changed on a guest's kart (on the host's side) */
  private changes(racer: Racer, was: Snap, now: number, fx: KartFx) {
    if (racer.spinUntil > was.spinUntil && racer.spinUntil > now) {
      fx.spin = Math.round(racer.spinUntil - now);
      if (racer.flipAt > was.flipAt) {
        fx.heavy = true;
      }
    }
    if (racer.slowUntil > was.slowUntil && racer.slowUntil > now) {
      fx.slow = Math.round(racer.slowUntil - now);
    }
    if (racer.poisonUntil > was.poisonUntil && racer.poisonUntil > now) {
      fx.poison = Math.round(racer.poisonUntil - now);
    }
    if (racer.knockX !== was.knockX || racer.knockY !== was.knockY) {
      fx.knock = [
        round(racer.knockX - was.knockX, 2),
        round(racer.knockY - was.knockY, 2),
      ];
    }
    // (driven elsewhere: never pushed here)
    racer.knockX = 0;
    racer.knockY = 0;
    // (used, and there still: kept in its hand, the guest thinks it gone)
    if (
      racer !== this.user &&
      racer.power === was.power &&
      racer.powerUses === was.powerUses
    ) {
      return;
    }
    // (its own use: the guest knows)
    const used = was.powerUses - 1;
    if (
      racer === this.user &&
      racer.powerUses === Math.max(0, used) &&
      racer.power === (used > 0 ? was.power : null)
    ) {
      return;
    }
    fx.item = [
      racer.power,
      racer.powerUses,
      racer.powerRollUntil > now ? 1 : 0,
    ];
  }

  /**
   * A guest: `run` played for the eye, every kart's object and effects as before it
   * (its own kart through a box noted)
   */
  private played(run: () => void) {
    for (const racer of this.karts) {
      const kept = this.before.get(racer);
      this.before.set(racer, snap(racer, kept));
    }
    try {
      run();
    } finally {
      const me = this.link.me;
      for (const racer of this.karts) {
        const was = this.before.get(racer);
        if (!was) {
          continue;
        }
        if (racer === me && was.power === null && racer.power !== null) {
          this.took = true;
        }
        restore(racer, was);
      }
    }
  }

  private quietly(run: () => void) {
    const was = this.gate.quiet;
    this.gate.quiet = true;
    try {
      run();
    } finally {
      this.gate.quiet = was;
    }
  }

  private pose(racer: Racer): Pose {
    return {
      x: racer.x,
      y: racer.y,
      h: racer.h,
      angle: racer.angle,
      speed: racer.speed,
      spinUntil: racer.spinUntil,
      fallStart: racer.fallStart,
    };
  }

  private moveTo(racer: Racer, [x, y, h, angle, speed]: UseState) {
    racer.x = x;
    racer.y = y;
    racer.h = h;
    racer.angle = angle;
    racer.speed = speed;
  }

  private unpose(racer: Racer, pose: Pose) {
    racer.x = pose.x;
    racer.y = pose.y;
    racer.h = pose.h;
    racer.angle = pose.angle;
    racer.speed = pose.speed;
    // (hit meanwhile on the host's side: its spin kept)
    racer.spinUntil = Math.max(racer.spinUntil, pose.spinUntil);
    racer.fallStart = pose.fallStart;
  }
}
