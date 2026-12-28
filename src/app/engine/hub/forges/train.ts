import type { Racer } from "../../models/racer";
import {
  ahead,
  type Car,
  CARS,
  carPose,
  FLAT,
  FLOOR,
  LOOP,
  nearestRail,
  type Pose,
  pose,
  STOP,
  TRAIN,
} from "./train-layout";

/**
 * La marche du petit train, un pas de balade à la fois : il s'arrête à la gare, freine
 * devant un kart, le pousse s'il s'entête, et emporte celui qui est sur un wagon plat. Pur.
 */

/** Sa vitesse, comme il part et comme il freine (px par pas, par pas²) ; au pas */
export const PACE = 1.05;
const START = 0.008;
const BRAKE = 0.02;
const CRAWL = 0.28;
/** Son arrêt à la gare (pas) ; la cloche sonne ce temps avant le départ */
export const HALT = 600;
export const CALL = 150;
/** Il s'arrête si près d'un kart (px), qu'il voit d'aussi loin ; sa patience (pas) */
const GAP = 16;
const SIGHT = 90;
const PATIENCE = 200;
/** Un kart un peu sous le plancher s'y pose encore ; le dessus d'un wagon plat */
const CATCH = 3;
/** D'un wagon plat à l'autre, on roule sur l'attelage */
const JOIN = 2;

export type TrainNews = "call" | "leave" | "arrive" | "brake" | "aboard";

export interface Ride {
  dx: number;
  dy: number;
  /** Degrés de cap (comme `racer.rotation`) */
  turn: number;
  /** Emporté par un wagon (sinon : poussé de côté) */
  aboard: boolean;
}

type Kart = Pick<Racer, "x" | "y" | "h" | "airborne">;

export class Train {
  /** Le nez de la locomotive le long de la voie, d'à présent et d'un pas avant */
  s = STOP;
  before = STOP;
  speed = 0;
  /** Ce qu'il reste d'arrêt à la gare (pas) ; 0 : en route */
  halt = HALT;
  /** Depuis combien de pas un kart lui barre la voie */
  waiting = 0;
  private on = false;
  private readonly poses: Pose[] = CARS.map(pose);
  private readonly news: TrainNews[] = [];
  private readonly found = { s: 0, off: 0 };
  private readonly step: { news: readonly TrainNews[]; ride: Ride | null } = {
    news: this.news,
    ride: null,
  };
  private readonly ride: Ride = { dx: 0, dy: 0, turn: 0, aboard: false };

  constructor() {
    this.place();
  }

  private place() {
    CARS.forEach(({ back, axle }, k) =>
      carPose(this.s - back, axle, this.poses[k])
    );
  }

  /** Où est une voiture (le pas en cours) */
  car(k: number): Readonly<Pose> {
    return this.poses[k];
  }

  /** Le train ou le dernier wagon à moins de `reach` px de ce point de la voie */
  nears(s: number, reach: number): boolean {
    return ahead(this.s, s) < reach || ahead(s, this.s) < TRAIN + 20;
  }

  /** Le plancher d'un wagon plat sous un kart à cette hauteur, NaN : aucun */
  at(x: number, y: number, h: number): number {
    const k = this.under(x, y, h);
    if (k < 0) {
      return Number.NaN;
    }
    const { x: cx, y: cy, z, way, pitch } = this.poses[k];
    const u = (x - cx) * Math.cos(way) + (y - cy) * Math.sin(way);
    return z + FLOOR + u * Math.tan(pitch);
  }

  /** Le wagon plat sous (x, y), pour un kart à cette hauteur (-1 : aucun) */
  private under(x: number, y: number, h: number): number {
    // (demandé des dizaines de fois par image : rien d'alloué, et loin du train, rien)
    // eslint-disable-next-line unicorn/no-for-loop
    for (let k = 0; k < CARS.length; k++) {
      const { kind, long } = CARS[k];
      const p = this.poses[k];
      const dx = x - p.x;
      const dy = y - p.y;
      const reach = long + JOIN + FLAT.half + 1;
      if (
        kind !== "flat" ||
        Math.abs(dx) > reach ||
        Math.abs(dy) > reach ||
        h < p.z + FLOOR - CATCH - 1
      ) {
        continue;
      }
      const c = Math.cos(p.way);
      const s = Math.sin(p.way);
      if (
        Math.abs(dx * c + dy * s) <= long + JOIN &&
        Math.abs(dy * c - dx * s) <= FLAT.half + 0.6
      ) {
        return k;
      }
    }
    return -1;
  }

  /** De combien (x, y) est dans une voiture (≤ 0 : dehors) */
  private depth({ long, half }: Car, p: Pose, x: number, y: number): number {
    const [dx, dy] = [x - p.x, y - p.y];
    const [c, s] = [Math.cos(p.way), Math.sin(p.way)];
    return Math.min(
      long + BODY - Math.abs(dx * c + dy * s),
      half + BODY - Math.abs(dy * c - dx * s)
    );
  }

  /** Une voiture arrête le kart ; un wagon plat, seulement celui qui est en bas */
  blocks(from: Pick<Racer, "x" | "y" | "h">, x: number, y: number): boolean {
    const lead = this.poses[2];
    if (Math.abs(x - lead.x) > TRAIN || Math.abs(y - lead.y) > TRAIN) {
      return false;
    }
    for (const [k, car] of CARS.entries()) {
      const p = this.poses[k];
      const over = car.kind === "flat" ? FLOOR - CATCH : car.high;
      if (from.h >= p.z + over || from.h < p.z - 12) {
        continue;
      }
      const depth = this.depth(car, p, x, y);
      // (déjà dedans : il en sort)
      if (depth > 0 && depth > this.depth(car, p, from.x, from.y)) {
        return true;
      }
    }
    return false;
  }

  /** Un pas : ce qui arrive (vidé au pas suivant), et le kart emporté ou poussé */
  tick(kart: Kart | null): {
    news: readonly TrainNews[];
    ride: Readonly<Ride> | null;
  } {
    const { news, ride } = this;
    news.length = 0;
    const on = kart && !kart.airborne ? this.under(kart.x, kart.y, kart.h) : -1;
    const aboard =
      on >= 0 && !!kart && kart.h < this.at(kart.x, kart.y, kart.h) + 1;
    if (aboard && !this.on) {
      news.push("aboard");
    }
    this.on = aboard;
    let [u, v, way] = [0, 0, 0];
    if (kart && aboard) {
      const p = this.poses[on];
      const [dx, dy] = [kart.x - p.x, kart.y - p.y];
      const [c, s] = [Math.cos(p.way), Math.sin(p.way)];
      u = dx * c + dy * s;
      v = dy * c - dx * s;
      way = p.way;
    }
    this.drive(kart, aboard);
    this.place();
    ride.dx = ride.dy = ride.turn = 0;
    ride.aboard = aboard;
    if (kart && aboard) {
      const p = this.poses[on];
      const [c, s] = [Math.cos(p.way), Math.sin(p.way)];
      ride.dx = p.x + u * c - v * s - kart.x;
      ride.dy = p.y + u * s + v * c - kart.y;
      const turn = Math.atan2(Math.sin(p.way - way), Math.cos(p.way - way));
      // (la carte a son y vers le sud, le cap du kart tourne à l'envers)
      ride.turn = (-turn * 180) / Math.PI;
    } else if (kart && this.speed > 0) {
      this.shove(kart);
    }
    this.step.ride = ride.dx || ride.dy || ride.turn ? ride : null;
    return this.step;
  }

  private drive(kart: Kart | null, aboard: boolean) {
    this.before = this.s;
    if (this.halt > 0) {
      this.speed = 0;
      this.halt--;
      if (this.halt === CALL) {
        this.news.push("call");
      } else if (this.halt === 0) {
        this.news.push("leave");
      }
      return;
    }
    const room = kart && !aboard ? this.room(kart) : Infinity;
    if (room < SIGHT) {
      if (this.waiting === 0) {
        this.news.push("brake");
      }
      this.waiting++;
    } else {
      this.waiting = 0;
    }
    // (à bout de patience, il repart au pas et pousse)
    const free =
      this.waiting > PATIENCE
        ? CRAWL
        : Math.sqrt(2 * BRAKE * Math.max(0, room - GAP));
    const left = ahead(this.s, STOP);
    const goal = Math.min(PACE, free, Math.sqrt(2 * BRAKE * left) + 0.03);
    this.speed = Math.max(
      0,
      this.speed < goal
        ? Math.min(goal, this.speed + START)
        : Math.max(goal, this.speed - BRAKE * 2)
    );
    if (left > 0 && left <= this.speed + 0.05) {
      this.s = STOP;
      this.speed = 0;
      this.halt = HALT;
      this.news.push("arrive");
    } else {
      this.s += this.speed;
    }
    if (this.s >= LOOP) {
      this.s -= LOOP;
      this.before -= LOOP;
    }
  }

  /** La place devant le train jusqu'au kart qui est sur la voie (Infinity : libre) */
  private room({ x, y, h }: Kart): number {
    const nose = this.poses[0];
    if (Math.hypot(x - nose.x, y - nose.y) > SIGHT + 40) {
      return Infinity;
    }
    const { s, off } = nearestRail(x, y, this.found);
    const gap = ahead(this.s, s);
    return off < 13 && gap < SIGHT + 8 && Math.abs(h - nose.z) < 16
      ? gap
      : Infinity;
  }

  /** Un kart dans le flanc ou devant le nez d'une voiture qui avance en est chassé */
  private shove({ x, y, h }: Kart) {
    const { ride } = this;
    for (const [k, CAR] of CARS.entries()) {
      const p = this.poses[k];
      if (h < p.z - 12 || h >= p.z + CAR.high - CATCH) {
        continue;
      }
      if (this.depth(CAR, p, x, y) <= 0.4) {
        continue;
      }
      const [c, s] = [Math.cos(p.way), Math.sin(p.way)];
      const v = (y - p.y) * c - (x - p.x) * s;
      const side = v < 0 ? -0.9 : 0.9;
      const push = this.speed * 1.3;
      ride.dx = -s * side + c * push;
      ride.dy = c * side + s * push;
      return;
    }
  }
}

/** La part du kart */
const BODY = 3;
