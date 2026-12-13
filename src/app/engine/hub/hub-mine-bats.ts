import { Vector4 } from "three";
import { propGround } from "./hub-tunnels";
import {
  CAVE_BAT_HUE,
  CAVE_BATS,
  CAVE_FLIGHT,
  CAVE_SLOTS,
} from "./hub-wildlife";
import { HUB_TIME } from "./hub-wind";
import type { Island } from "./island";

/**
 * The mine's colonies scared now (the bats' shader, hub-wildlife.ts CAVE_BAT_MOTION):
 * per slot its foot (world x, y), the hub's clock when it took off, 1 if in use
 */
export const CAVE_BAT_SCARE = {
  uCaveBats: {
    value: Array.from({ length: CAVE_SLOTS }, () => new Vector4()),
  },
};

/** px: a kart this near a colony's foot (and under its roof) scares it off */
export const SCARE_REACH = 50;
/** s: while the kart stays near, the cloud keeps flying (its clock held here) */
const HOLD = 1;
/** The colonies looked up within this distance of the kart (map px) */
const LOOK_REACH = 420;
/** ... again when the kart moved this far, or after this long (s: the regions load) */
const LOOK_STEP = 24;
const LOOK_EVERY = 0.5;
/** The hub's clock's wrap (s: hub-wind.ts) */
const WRAP = 3600;

interface Colony {
  key: string;
  /** Map px */
  x: number;
  y: number;
  /** Its floor (px) */
  floor: number;
  /** Its roof over the floor (px) */
  roof: number;
}

/**
 * The mine's bats taking off when the kart comes near (Gorge rouage's mine: their
 * props `bat`, hue CAVE_BAT_HUE or more, tools/hub/gorge_mine.py COLONIES): only the
 * moment each colony took off is told to the shader (CAVE_BAT_SCARE); their flight and
 * their way back to the roost are the shader's. Nothing is done but near the mine (the
 * lanterns' lights on: HubLamps.level) or while a cloud is still out. No solid: the
 * kart drives through them.
 */
export class MineBats {
  private readonly type: number;
  private colonies: Colony[] = [];
  /** A colony's take-off (the hub's clock), by its key: those still flying */
  private readonly flying = new Map<string, number>();
  private lookAt: [number, number, number] = [Infinity, Infinity, -Infinity];
  private time = 0;

  constructor(private readonly island: Island) {
    this.type = island.info.propTypes.indexOf("bat");
    this.clear();
  }

  /** The colonies flying now (their keys) */
  get scared(): string[] {
    return [...this.flying.keys()];
  }

  /**
   * Each frame: the kart at map (x, y), its ground `h`, `near` the mine (its lights
   * on); dt in s
   */
  update(dt: number, x: number, y: number, h: number, near: boolean) {
    if (this.type < 0 || (!near && this.flying.size === 0)) {
      return;
    }
    this.time += dt;
    const now = HUB_TIME.uHubTime.value;
    if (near) {
      const [lx, ly, lt] = this.lookAt;
      if (
        Math.hypot(x - lx, y - ly) >= LOOK_STEP ||
        this.time - lt >= LOOK_EVERY
      ) {
        this.lookAt = [x, y, this.time];
        this.colonies = this.find(x, y);
      }
      for (const colony of this.colonies) {
        const close =
          Math.hypot(x - colony.x, y - colony.y) <= SCARE_REACH &&
          h <= colony.floor + colony.roof &&
          h >= colony.floor - 10;
        if (!close) {
          continue;
        }
        const since = this.flying.has(colony.key)
          ? elapsed(now, this.flying.get(colony.key)!)
          : Infinity;
        if (since >= CAVE_FLIGHT) {
          // (off from the roost)
          this.flying.set(colony.key, now);
        } else if (since > HOLD) {
          // (still over the kart: kept flying)
          this.flying.set(colony.key, wrap(now - HOLD));
        }
      }
    }
    for (const [key, at] of this.flying) {
      if (elapsed(now, at) >= CAVE_FLIGHT) {
        this.flying.delete(key);
      }
    }
    const slots = CAVE_BAT_SCARE.uCaveBats.value;
    let i = 0;
    for (const [key, at] of this.flying) {
      const colony = this.colonies.find((c) => c.key === key);
      if (!colony || i >= slots.length) {
        continue;
      }
      // (world: y = -map y)
      slots[i++].set(colony.x, -colony.y, at, 1);
    }
    for (; i < slots.length; i++) {
      slots[i].set(0, 0, 0, 0);
    }
  }

  /** Off (the hub left) */
  dispose() {
    this.flying.clear();
    this.clear();
  }

  private clear() {
    for (const slot of CAVE_BAT_SCARE.uCaveBats.value) {
      slot.set(0, 0, 0, 0);
    }
  }

  /** The colonies of the regions loaded near map (x, y) */
  private find(x: number, y: number): Colony[] {
    const island = this.island;
    // (their hue's bit CAVE_BAT_HUE: 2 and 3)
    return island
      .propsNear(this.type, CAVE_BAT_HUE, x, y, LOOK_REACH)
      .filter((prop) => (prop.hue ?? 0) >= CAVE_BAT_HUE)
      .map((prop) => {
        const hue = prop.hue ?? CAVE_BAT_HUE;
        const kind =
          CAVE_BATS[Math.min(CAVE_BATS.length - 1, hue - CAVE_BAT_HUE)];
        return {
          key: `${prop.x},${prop.y}`,
          x: prop.x,
          y: prop.y,
          floor: propGround(island, prop),
          roof: kind.roof,
        };
      });
  }
}

/** s since `at` on the hub's clock (wrapped) */
function elapsed(now: number, at: number): number {
  return wrap(now - at);
}

function wrap(t: number): number {
  return ((t % WRAP) + WRAP) % WRAP;
}
