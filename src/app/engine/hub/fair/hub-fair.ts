import type { Scene } from "three";
import type { Racer } from "../../models/racer";
import type { WildSpot } from "../oldtree/wild-places";
import {
  CAROUSEL,
  FLOOR,
  type FairPrize,
  RAMP,
  TENT,
  WHEEL,
  inFair,
  onAlley,
} from "./fair-layout";
import {
  type Carried,
  FairRides,
  WHEEL_STEP,
  cabinAt,
  offRamp,
  ringAt,
} from "./fair-rides";
import { FairView } from "./fair-view";
import { Quilles } from "./quilles";

/**
 * La Foire aux Mille Ampoules tenue pour HubService : ses manèges, ses quilles, son
 * tremplin, sa vue. Le service n'a que des appels courts ici.
 */

/** Un pas de la balade (ms) */
const TICK = 1000 / 60;
/** Un vol du tremplin à la cible dure au moins ça (pas) */
const FLIGHT = 45;
/** Le choc des quilles ne se rejoue pas avant (pas) ; descendu du manège depuis tant de pas */
const CRASH_REST = 75;
const OFF_REST = 60;
/** Tout en haut, à ça près (px) : le tour compte */
const SUMMIT = 2 * WHEEL.r - 3;

export type FairNews =
  | { kind: "aboard" }
  | { kind: "pins"; count: number }
  | { kind: "ring"; ring: number };

export interface FairHost {
  tell(news: FairNews): void;
  /** Le choc des quilles, le manège où le kart monte : un son, rien à dire */
  heard?(what: "quilles" | "manege"): void;
  /** Un lot de la foire (une seule fois chacun) */
  prize(prize: FairPrize): void;
}

export class HubFair {
  readonly rides = new FairRides();
  readonly quilles = new Quilles();
  private view: FairView | null = null;
  private readonly carried: Carried = { dx: 0, dy: 0, turn: 0, cabin: -1 };
  private cabin = -1;
  private flying = 0;
  private crashed = CRASH_REST;
  private off = OFF_REST;
  private x = 0;
  private y = 0;

  constructor(private readonly host: FairHost) {}

  get shown(): boolean {
    return this.view !== null;
  }

  show(scene: Scene, farScene: Scene, reach: number) {
    // (la même roue pour tous, à l'heure près)
    this.rides.wheel = ((Date.now() / TICK) * WHEEL_STEP) % (Math.PI * 2);
    this.rides.wheelBefore = this.rides.wheel;
    this.view = new FairView(scene, farScene, reach, this.rides, this.quilles);
  }

  hide() {
    this.view?.dispose();
    this.view = null;
    this.quilles.reset();
    this.cabin = -1;
    this.flying = 0;
  }

  at(x: number, y: number, level: number): number {
    return this.shown ? this.rides.at(x, y, level) : Number.NaN;
  }

  blocks(racer: Racer, x: number, y: number): boolean {
    return this.shown && this.rides.blocks(racer, x, y);
  }

  /** Un pas de balade ; rend ce dont les manèges emportent le kart (null : rien) */
  tick(kart: Racer): Readonly<Carried> | null {
    if (!this.shown) {
      return null;
    }
    const { rides, quilles, carried, host } = this;
    this.x = kart.x;
    this.y = kart.y;
    rides.tick(kart, carried);
    this.ride(carried.cabin);
    const count = quilles.tick(TICK, {
      x: kart.x,
      y: kart.y,
      vx: kart.x - kart.prevX,
      vy: kart.y - kart.prevY,
      over: kart.h - FLOOR,
    });
    this.crashed++;
    if (quilles.struck && this.crashed > CRASH_REST) {
      this.crashed = 0;
      host.heard?.("quilles");
    }
    this.off++;
    if (carried.turn) {
      if (this.off > OFF_REST) {
        host.heard?.("manege");
      }
      this.off = 0;
    }
    if (count) {
      host.tell({ kind: "pins", count });
      if (count === quilles.pins.length) {
        host.prize("quilles");
      }
    }
    this.plunge(kart);
    return carried.dx || carried.dy || carried.turn ? carried : null;
  }

  private ride(cabin: number) {
    if (cabin >= 0 && cabin !== this.cabin) {
      this.host.tell({ kind: "aboard" });
    }
    this.cabin = cabin;
    if (cabin >= 0) {
      const { z } = cabinAt(this.rides.wheel, cabin, { u: 0, z: 0 });
      if (z - FLOOR - WHEEL.low > SUMMIT) {
        this.host.prize("roue");
      }
    }
  }

  /** Du bord du tremplin à la cible */
  private plunge(kart: Racer) {
    if (kart.airborne) {
      if (this.flying > 0 || offRamp(kart.x, kart.y)) {
        this.flying++;
      }
      return;
    }
    if (this.flying > FLIGHT) {
      const ring = ringAt(kart.x, kart.y);
      if (ring >= 0) {
        this.host.tell({ kind: "ring", ring });
      }
      if (ring === 0) {
        this.host.prize("plongeon");
      }
    }
    this.flying = 0;
  }

  /** Le kart y est (le nom du lieu à l'écran) */
  get inside(): boolean {
    return this.shown && inFair(this.x, this.y);
  }

  render(dt: number, alpha: number, cameraX: number, cameraY: number) {
    this.view?.render(dt, alpha, cameraX, cameraY);
  }

  /** Où poser le kart d'essai (hubDebug.lieu("foire", …)) */
  static spots(): Record<string, WildSpot> {
    const gate = onAlley(-40);
    return {
      entree: { x: gate.x, y: gate.y, h: FLOOR, way: 76 },
      roue: { x: WHEEL.x, y: WHEEL.y - 60, h: FLOOR, way: 0 },
      manege: { x: CAROUSEL.x, y: CAROUSEL.y - 75, h: FLOOR, way: 0 },
      quilles: { x: TENT.x, y: TENT.y - 95, h: FLOOR, way: 0 },
      tremplin: {
        x: RAMP.a[0] - 22,
        y: RAMP.a[1] - 66,
        h: FLOOR,
        way: 18,
      },
    };
  }
}
