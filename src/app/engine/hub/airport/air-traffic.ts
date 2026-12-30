import {
  LEVEL,
  MID,
  PLANES,
  PLANE_SIZES,
  type ParkedPlane,
  gearOf,
} from "./airport-layout";
import {
  GAIN,
  LOSS,
  type PlanePose,
  ROUNDS,
  type Rounds,
  type Route,
  TOUR_ROUTE,
  planePose,
} from "./flight-path";

/**
 * LA VIE DE LA PISTE : le Grand Tour, et deux avions qui partent et reviennent. Personne
 * n'écrase le joueur : au pas, un avion s'arrête devant lui et attend ; lancé, il saute
 * par-dessus. Ses roues poussent doucement. Une seule piste : on attend son tour. Pur.
 */

/** Au-delà de cette vitesse il ne peut plus s'arrêter : il saute (px/s) */
const FAST = 132;
const BRAKE = 170;
const HOP = 46;
/** Un kart (px) */
const KART = 8;
/** Loin de l'aéroport, tout s'arrête */
const AWAKE = 6500;
/** Entre deux mouvements, et parti (s) */
const REST = 16;
const GONE = 9;

export interface Spot {
  x: number;
  y: number;
  h: number;
}

export class Mover {
  route: Route | null = null;
  s = 0;
  v = 0;
  hop = 0;
  /** Hors de vue, au loin */
  gone = false;
  /** Ses hélices (tours par s, 0..1 de leur allure) */
  spin = 0;
  readonly pose = planePose();
  private prevS = 0;
  private prevHop = 0;

  constructor(readonly plane: ParkedPlane) {
    this.park();
  }

  get id(): string {
    return this.plane.id;
  }

  park() {
    this.route = null;
    this.gone = false;
    this.s = this.prevS = this.v = this.hop = this.prevHop = 0;
    const { pose, plane } = this;
    pose.x = plane.x;
    pose.y = plane.y;
    pose.z = LEVEL;
    pose.turn = plane.turn;
    pose.pitch = pose.roll = pose.limit = 0;
  }

  start(route: Route) {
    this.route = route;
    this.gone = false;
    this.s = this.prevS = 0;
    this.hop = this.prevHop = 0;
    route.at(0, this.pose);
    this.v = this.pose.limit;
  }

  /** Avancé d'un coup, là où personne ne le voit */
  skip(s: number) {
    this.s = this.prevS = s;
    this.route?.at(s, this.pose);
    this.v = this.pose.limit;
  }

  /** Il tient la piste (il roule dessus, il y arrive) */
  get onRunway(): boolean {
    const { route, s } = this;
    return (
      !!route &&
      !this.gone &&
      ((route.hold >= 0 && s > route.hold && s < route.clear) ||
        (route.approach >= 0 && s >= route.approach && s < route.exit))
    );
  }

  get grounded(): boolean {
    return this.pose.z < LEVEL + 1;
  }

  /** Le voilà arrivé au bout de son trajet */
  get done(): boolean {
    return !!this.route && this.s >= this.route.length - 0.5;
  }

  /** Mené par un défi : là où en est `one`, qui a le même trajet */
  lead(one: Mover) {
    this.prevS = this.route === one.route ? this.s : one.s;
    this.prevHop = this.hop;
    this.route = one.route;
    this.gone = false;
    this.s = one.s;
    this.v = one.v;
    this.hop = one.hop;
    this.spin = one.spin;
    this.route.at(this.s, this.pose);
  }

  /** Un pas ; `room` : la place libre devant lui (px), `under` : quelqu'un sous son nez */
  tick(dt: number, room: number, under: boolean) {
    this.prevS = this.s;
    this.prevHop = this.hop;
    this.spin += ((this.route ? 1 : 0) - this.spin) * Math.min(1, dt * 1.6);
    if (!this.route) {
      return;
    }
    const { pose } = this;
    this.route.at(this.s, pose);
    const stop = Math.sqrt(2 * BRAKE * Math.max(0, room));
    const want = Math.min(Math.max(pose.limit, 14), stop);
    // (le profil freine déjà en douceur ; un obstacle, plus fort)
    const loss = stop < pose.limit ? BRAKE * 1.3 : LOSS * 1.6;
    this.v =
      this.v < want
        ? Math.min(want, this.v + GAIN * 1.1 * dt)
        : Math.max(want, this.v - loss * dt);
    this.s = Math.min(this.route.length, this.s + this.v * dt);
    this.hop +=
      ((under ? HOP : 0) - this.hop) * Math.min(1, dt * (under ? 7 : 2));
    this.route.at(this.s, pose);
  }

  /** Où il est à cette image, entre deux pas */
  drawn(alpha: number, out: PlanePose): PlanePose {
    const s = this.prevS + (this.s - this.prevS) * alpha;
    if (this.route) {
      this.route.at(s, out);
    } else {
      Object.assign(out, this.pose);
    }
    out.z += this.prevHop + (this.hop - this.prevHop) * alpha;
    return out;
  }
}

export class AirTraffic {
  readonly tour: Mover;
  readonly others: readonly Mover[];
  /** Tous ceux qui ont des roues au sol, les garés compris */
  readonly all: readonly Mover[];
  /** Un défi a besoin d'eux à leur place */
  still = false;
  /** Le rival d'un défi (air-rules.ts) : l'avion du même nom le suit */
  led: Mover | null = null;
  private rest = 5;
  private next = 0;
  private readonly push = { dx: 0, dy: 0 };
  private readonly rel = { u: 0, v: 0 };

  constructor() {
    this.all = PLANES.map((plane) => new Mover(plane));
    const find = (id: string) => this.all.find((one) => one.id === id)!;
    this.tour = find("tour");
    this.others = ROUNDS.map(({ id }) => find(id));
  }

  /** Un défi commence : tous à leur place, celui qui court à la sienne */
  clear() {
    this.still = true;
    for (const one of this.others) {
      one.park();
    }
    // (le premier de la ronde est celui qui court : il finit son vol tout seul)
    this.next = 0;
    this.rest = REST;
  }

  /** Un pas (s) ; `aboard` : le joueur est dans le Grand Tour */
  tick(dt: number, player: Spot, aboard: boolean) {
    const far = Math.hypot(player.x - MID.x, player.y - MID.y) > AWAKE;
    const walker = aboard ? null : player;
    if (this.tour.route) {
      this.move(this.tour, dt, walker);
      if (this.tour.done) {
        this.tour.park();
      } else if (!aboard) {
        this.shorten(player, far);
      }
    } else {
      this.tour.tick(dt, 0, false);
    }
    if (!far) {
      this.rounds(dt, walker);
    }
  }

  /** Vide et loin de tous les yeux : il rentre au plus court */
  private shorten(player: Spot, far: boolean) {
    const { tour } = this;
    if (tour.route !== TOUR_ROUTE) {
      return;
    }
    const { x, y } = tour.pose;
    if (Math.hypot(x - player.x, y - player.y) < 5200) {
      return;
    }
    if (far) {
      tour.park();
    } else if (tour.s < TOUR_ROUTE.approach - 1500) {
      tour.skip(TOUR_ROUTE.approach - 1200);
    }
  }

  private rounds(dt: number, player: Spot | null) {
    const mover = this.others[this.next];
    const round: Rounds = ROUNDS[this.next];
    if (this.led) {
      mover.lead(this.led);
      return;
    }
    if (mover.route) {
      if (mover.gone) {
        this.rest -= dt;
        if (this.rest <= 0 && this.runwayFree(mover) && this.skyFree()) {
          mover.start(round.home);
        }
        return;
      }
      this.move(mover, dt, player);
      if (mover.done) {
        if (mover.route === round.away) {
          mover.gone = true;
          this.rest = GONE;
        } else {
          mover.park();
          this.rest = REST;
          this.next = (this.next + 1) % this.others.length;
        }
      }
      return;
    }
    mover.tick(dt, 0, false);
    this.rest -= dt;
    if (this.rest <= 0 && !this.still && this.skyFree()) {
      mover.start(round.away);
    }
  }

  /** Le Grand Tour n'est ni sur le départ, ni bientôt là */
  private skyFree(): boolean {
    const { route, s } = this.tour;
    return !route || (s > route.clear && s < route.approach - 14_000);
  }

  private runwayFree(mover: Mover): boolean {
    return this.all.every((one) => one === mover || !one.onRunway);
  }

  private move(mover: Mover, dt: number, player: Spot | null) {
    const { route, s, v, pose } = mover;
    const { long, r } = PLANE_SIZES[mover.plane.kind];
    let room = Infinity;
    let under = false;
    if (
      route.hold >= 0 &&
      s <= route.hold &&
      s > route.hold - 160 &&
      !this.runwayFree(mover)
    ) {
      room = route.hold - s;
    }
    if (mover.grounded) {
      if (player && player.h < LEVEL + 26 + mover.hop) {
        const { u, v: side } = this.from(pose, player.x, player.y);
        if (v > FAST) {
          under = u > -long * 0.5 && u < v * 0.95 && Math.abs(side) < 60;
        } else if (Math.abs(side) < r + 16 && u > -long * 0.05) {
          room = Math.min(room, u - long / 2 - 30);
        }
      }
      for (const one of this.all) {
        if (one === mover || !one.route || one.gone || !one.grounded) {
          continue;
        }
        const { u, v: side } = this.from(pose, one.pose.x, one.pose.y);
        if (u <= 0 || Math.abs(side) > 80) {
          continue;
        }
        // (le Grand Tour laisse passer ; les autres le suivent sans le doubler)
        const same = Math.cos(one.pose.turn - pose.turn) > 0.5;
        if (mover === this.tour || same) {
          const gap = PLANE_SIZES[one.plane.kind].long / 2 + long / 2 + 40;
          room = Math.min(room, u - gap);
        }
      }
    }
    mover.tick(dt, room, under);
  }

  /** Un point vu d'un avion : devant lui, à sa droite (px) */
  private from(pose: PlanePose, x: number, y: number) {
    const [dx, dy] = [x - pose.x, y - pose.y];
    const [sin, cos] = [Math.sin(pose.turn), Math.cos(pose.turn)];
    this.rel.u = -dx * sin - dy * cos;
    this.rel.v = dx * cos - dy * sin;
    return this.rel;
  }

  /** Une roue contre le kart : de combien elle l'écarte (null : aucune) */
  wheels(player: Spot): { dx: number; dy: number } | null {
    if (player.h > LEVEL + 12 || player.h < LEVEL - 12) {
      return null;
    }
    for (const one of this.all) {
      const { pose, plane } = one;
      if (
        one.gone ||
        pose.z + one.hop > LEVEL + 9 ||
        Math.hypot(pose.x - player.x, pose.y - player.y) > 130
      ) {
        continue;
      }
      const [sin, cos] = [Math.sin(pose.turn), Math.cos(pose.turn)];
      for (const [u, v, r] of GEARS[plane.kind]) {
        const dx = player.x - (pose.x - sin * u + cos * v);
        const dy = player.y - (pose.y - cos * u - sin * v);
        const d = Math.hypot(dx, dy);
        const gap = r + KART - d;
        if (gap > 0) {
          this.push.dx = d > 0.01 ? (dx / d) * gap : gap;
          this.push.dy = d > 0.01 ? (dy / d) * gap : 0;
          return this.push;
        }
      }
    }
    return null;
  }
}

const GEARS = {
  tour: gearOf("tour"),
  helices: gearOf("helices"),
  jet: gearOf("jet"),
};
