import { BufferAttribute, Mesh, Object3D } from "three";
import { PUFF_MODELS, PuffKind, ROPE_PARTS, ropeModel } from "./quest-models";
import type { LowPolyBuilder } from "../../world/lowpoly";
import type { QuestThing } from "./quest-table";

/**
 * Ce qu'on transporte, à côté du kart (le joueur, 2026-12-26 : « y ajouter du gag ça peut
 * être drôle ») : chaque chose a sa façon de voyager. Rien d'alloué par image ; tout est
 * fait au chargement, avec le matériau des parcours.
 */
export type RideWay =
  /** Au bout d'une ficelle, en l'air ; rendu, il se dégonfle et file en zigzag */
  | "balloon"
  /** Au bout d'une ficelle aussi, plus haut, le nez au vent */
  | "kite"
  /** Il roule à côté, comme une roue qu'il est */
  | "roll"
  /** Il flotte à côté */
  | "hover"
  /** Il saute à côté */
  | "hop"
  /** Il court de travers (c'est un crabe) */
  | "crab"
  /** Il flotte, quand il veut bien être là */
  | "mirage";

interface Ride {
  way: RideWay;
  /** Ce qui s'en échappe */
  puff?: PuffKind;
  /** Il se dandine d'autant (radians) : un balai balaie, une moufle fait coucou */
  sway?: number;
  /** Une roue : son rayon ; un objet au bout d'une ficelle : où elle s'attache (z) */
  size?: number;
}

export const RIDES: Record<QuestThing, Ride> = {
  sheep: { way: "balloon", size: 0.6 },
  kite: { way: "kite", size: 3.4 },
  broom: { way: "hop", sway: 0.55 },
  hat: { way: "hop" },
  mitten: { way: "hop", sway: 0.45 },
  bucket: { way: "hop", puff: "water" },
  lantern: { way: "hover" },
  carpet: { way: "hover" },
  gear: { way: "roll", size: 6 },
  buoy: { way: "roll", size: 5.9 },
  sandwich: { way: "hop" },
  cheese: { way: "roll", size: 5.6, puff: "stink" },
  teapot: { way: "hop", puff: "steam" },
  soup: { way: "hop", puff: "soup" },
  pot: { way: "crab" },
  flask: { way: "mirage" },
};

/** Où est le kart (px de la carte, z le sol), et son cap (degrés, 0 au sud) */
export interface RideKart {
  x: number;
  y: number;
  h: number;
  turn: number;
}

type HeightAt = (x: number, y: number) => number;
type MeshOf = (draw: (b: LowPolyBuilder) => void) => Mesh;

/** À côté du kart (px : sur son flanc, un peu devant : la caméra est 10 px derrière) */
const FLANK = 6.2;
const AHEAD = 4.5;
/** En route, tout est à l'échelle du kart (4 px de large, 3,5 de haut) */
const SIZE = 0.33;
/** Il traîne d'autant au plus (px) ; plus loin que `LOST`, il est là d'un bond */
const LAG = 2.5;
const LOST = 500;
/** La ficelle (px), et où flotte ce qu'elle tient : au-dessus de son attache, de côté */
export const ROPE = 12;
const FLOATS = { balloon: 8.6, kite: 9.4 };
const ASIDE = 3.4;
/** Le ressort du ballon : sa raideur, ce qui l'amortit ; le vent de la course */
const SPRING = 30;
const DAMP = 5;
const WIND = 0.008;
/** Il gonfle en tant de s ; rendu, il se dégonfle en tant de s */
const INFLATES = 0.8;
export const DEFLATES = 2.4;
/** Un mirage : là tant de s, puis ailleurs tant de s */
const THERE = 4.2;
const GONE = 1.1;
const PUFFS = 4;
const PUFF_TIME = 1.5;

/** Il gonfle d'un coup, dépasse un peu, puis se pose */
const grown = (t: number) => {
  const k = Math.min(1, t / INFLATES);
  return k >= 1 ? 1 : 1 - Math.pow(1 - k, 2) * Math.cos(k * 9) * 0.7;
};

export class QuestRides {
  private readonly rope: Mesh;
  private readonly ropeBase: Float32Array;
  private readonly puffs = new Map<PuffKind, Mesh[]>();
  private readonly born: { x: number; y: number; z: number; at: number }[] =
    Array.from({ length: PUFFS }, () => ({ x: 0, y: 0, z: 0, at: -1 }));
  /** Où il est (px de la carte), et ce qu'il a roulé */
  private readonly at = { x: 0, y: 0, now: 0, on: false, rolled: 0 };
  /** Le ballon : sa place et sa vitesse dans le monde (z vers le haut) */
  private readonly ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  private readonly kart = { x: 0, y: 0, vx: 0, vy: 0 };
  private thing: QuestThing | null = null;
  private since = 0;
  /** Le ballon lâché : depuis quand (ms), 0 : non */
  private freed = 0;
  private freedMesh: Mesh | null = null;

  constructor(
    root: Object3D,
    make: MeshOf,
    private readonly heightAt: HeightAt
  ) {
    this.rope = make(ropeModel);
    const { position } = this.rope.geometry.attributes;
    this.ropeBase = Float32Array.from(position.array);
    for (const kind of Object.keys(PUFF_MODELS) as PuffKind[]) {
      const first = make(PUFF_MODELS[kind]);
      const all = [first];
      while (all.length < PUFFS) {
        // (la même géométrie, le même matériau : rien de plus à compiler)
        const copy = new Mesh(first.geometry, first.material);
        copy.visible = false;
        copy.frustumCulled = false;
        root.add(copy);
        all.push(copy);
      }
      this.puffs.set(kind, all);
    }
  }

  /** Tout caché : rien en route (ou l'île quittée) ; `freed` : un ballon rendu s'envole */
  stop(now: number, freed = false) {
    this.rope.visible = false;
    this.hidePuffs();
    if (freed && this.thing && RIDES[this.thing].way === "balloon") {
      this.freed = now || 1;
    } else if (!freed) {
      this.freed = 0;
    }
    this.thing = null;
    this.at.on = false;
  }

  /** Un ballon rendu file en zigzag en se dégonflant ; à appeler à chaque image */
  flyOff(now: number) {
    const mesh = this.freedMesh;
    if (!this.freed || !mesh) {
      return;
    }
    const t = (now - this.freed) / 1000;
    mesh.visible = t < DEFLATES;
    if (!mesh.visible) {
      this.freed = 0;
      return;
    }
    const { ball } = this;
    const out = Math.min(1, t * 2);
    mesh.position.set(
      ball.x + Math.sin(t * 9) * 8 * out + Math.sin(t * 3.1) * 6,
      ball.y + Math.cos(t * 7) * 8 * out,
      ball.z + Math.abs(Math.sin(t * 5.3)) * 4 * out + t * 5
    );
    mesh.rotation.set(Math.sin(t * 13) * 1.2, t * 11, t * 15);
    mesh.scale.setScalar(SIZE * Math.max(0.15, 1 - t / DEFLATES));
  }

  /** Une image de `thing`, son modèle `mesh`, à côté du kart */
  update(now: number, thing: QuestThing, mesh: Mesh, kart: RideKart) {
    if (this.thing !== thing) {
      this.stop(now);
      this.thing = thing;
      this.since = now;
      this.at.now = now;
    }
    this.freedMesh = mesh;
    const ride = RIDES[thing];
    const dt = Math.min(0.05, Math.max(0, (now - this.at.now) / 1000));
    this.at.now = now;
    mesh.visible = true;
    const x = kart.x;
    const y = -kart.y;
    if (dt > 0) {
      const k = Math.min(1, dt * 8);
      const far = Math.hypot(x - this.kart.x, y - this.kart.y) > LOST;
      const vx = far || !this.at.on ? 0 : (x - this.kart.x) / dt;
      const vy = far || !this.at.on ? 0 : (y - this.kart.y) / dt;
      this.kart.vx += (vx - this.kart.vx) * k;
      this.kart.vy += (vy - this.kart.vy) * k;
    }
    this.kart.x = x;
    this.kart.y = y;
    if (ride.way === "balloon" || ride.way === "kite") {
      this.tethered(now, dt, mesh, kart, ride);
    } else {
      this.beside(now, dt, mesh, kart, ride);
    }
    this.breathe(now, mesh, ride.puff);
  }

  /** Au bout de la ficelle */
  private tethered(
    now: number,
    dt: number,
    mesh: Mesh,
    kart: RideKart,
    ride: Ride
  ) {
    const heading = (kart.turn * Math.PI) / 180;
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    // (dans le monde : y vers le nord ; le flanc droit du kart)
    const [fx, fy] = [sin, -cos];
    const [sx, sy] = [-cos, -sin];
    const ax = kart.x - fx * 1.5 + sx * 1.2;
    const ay = -kart.y - fy * 1.5 + sy * 1.2;
    const az = kart.h + 1.8;
    const { ball } = this;
    const high = FLOATS[ride.way as "balloon" | "kite"];
    const bob = Math.sin(now / 700) * 0.35;
    const tx = ax + fx * 6.5 + sx * ASIDE - this.kart.vx * WIND;
    const ty = ay + fy * 6.5 + sy * ASIDE - this.kart.vy * WIND;
    const tz = az + high + bob;
    if (!this.at.on || Math.hypot(ball.x - ax, ball.y - ay) > LOST) {
      this.at.on = true;
      Object.assign(ball, { x: tx, y: ty, z: tz, vx: 0, vy: 0, vz: 0 });
    }
    // (le ressort est accroché au kart : sa vitesse à lui ne compte pas)
    const { vx, vy } = this.kart;
    ball.vx += ((tx - ball.x) * SPRING - (ball.vx - vx) * DAMP) * dt;
    ball.vy += ((ty - ball.y) * SPRING - (ball.vy - vy) * DAMP) * dt;
    ball.vz += ((tz - ball.z) * SPRING - ball.vz * DAMP) * dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;
    // (jamais plus loin que la ficelle)
    const d = Math.hypot(ball.x - ax, ball.y - ay, ball.z - az);
    if (d > ROPE) {
      const k = ROPE / d;
      ball.x = ax + (ball.x - ax) * k;
      ball.y = ay + (ball.y - ay) * k;
      ball.z = az + (ball.z - az) * k;
    }
    mesh.position.set(ball.x, ball.y, ball.z - ride.size! * SIZE);
    // (il regarde derrière, vers le joueur : il n'est pas d'accord)
    const kite = ride.way === "kite";
    mesh.rotation.set(
      Math.sin(now / 900) * 0.12,
      Math.sin(now / 620) * (kite ? 0.3 : 0.14),
      heading + Math.sin(now / (kite ? 800 : 1900)) * (kite ? 0.35 : 0.7)
    );
    mesh.scale.setScalar(SIZE * (kite ? 1 : grown((now - this.since) / 1000)));
    this.pull(ax, ay, az, ball.x, ball.y, ball.z);
  }

  /** La ficelle de l'attache au ballon, un peu molle quand il est près */
  private pull(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number
  ) {
    const { rope, ropeBase } = this;
    rope.visible = true;
    rope.position.set(ax, ay, az);
    const position = rope.geometry.attributes["position"] as BufferAttribute;
    const array = position.array as Float32Array;
    const slack = Math.max(0, ROPE - Math.hypot(bx - ax, by - ay, bz - az));
    for (let n = 0; n < array.length; n += 3) {
      const t = ropeBase[n + 2] / ROPE_PARTS;
      const sag = 4 * t * (1 - t) * Math.min(2, slack * 0.7);
      array[n] = ropeBase[n] + (bx - ax) * t;
      array[n + 1] = ropeBase[n + 1] + (by - ay) * t;
      array[n + 2] = (bz - az) * t - sag;
    }
    position.needsUpdate = true;
  }

  /** À côté du kart, un peu en retard */
  private beside(
    now: number,
    dt: number,
    mesh: Mesh,
    kart: RideKart,
    ride: Ride
  ) {
    this.rope.visible = false;
    const { at } = this;
    const heading = (kart.turn * Math.PI) / 180;
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    // (un mirage : à chaque retour, de l'autre côté)
    const cycle = (now - this.since) / 1000 / (THERE + GONE);
    const mirage = ride.way === "mirage";
    const side = mirage && Math.floor(cycle) % 2 ? -FLANK : FLANK;
    const toX = kart.x + sin * AHEAD - cos * side;
    const toY = kart.y + cos * AHEAD + sin * side;
    const dx = toX - at.x;
    const dy = toY - at.y;
    const d = Math.hypot(dx, dy);
    const lost = !at.on || d > LOST;
    if (lost) {
      at.x = toX;
      at.y = toY;
      at.on = true;
    } else {
      const k = Math.max(1 - Math.exp(-dt * 5), d > LAG ? 1 - LAG / d : 0);
      at.x += dx * k;
      at.y += dy * k;
      at.rolled += (d * k) / ((ride.size ?? 6) * SIZE);
    }
    if (mirage) {
      mesh.visible = (cycle % 1) * (THERE + GONE) < THERE;
    }
    const moves = !lost && d > 0.6;
    // (vers où il va ; arrêté, comme le kart. Son devant : +y)
    const way = moves ? Math.atan2(-dy, dx) - Math.PI / 2 : heading + Math.PI;
    // (le kart au-dessus du sol, un saut, l'aile, l'eau : il monte avec lui)
    const ground = this.heightAt(at.x, at.y);
    const lift = Math.max(0, kart.h - this.heightAt(kart.x, kart.y));
    let z = ground + (lift > 1.5 ? lift : 0);
    mesh.scale.setScalar(SIZE);
    switch (ride.way) {
      case "roll": {
        // (il roule vers +x de son modèle : un quart de tour, et son centre reste haut)
        const r = ride.size! * SIZE;
        const turn = way + Math.PI / 2;
        const back = -r * Math.sin(at.rolled);
        z +=
          r -
          r * Math.cos(at.rolled) +
          (moves ? this.hopOf(now, 190, 0.35) : 0);
        mesh.rotation.set(0, at.rolled, turn);
        mesh.position.set(
          at.x + Math.cos(turn) * back,
          -at.y + Math.sin(turn) * back,
          z
        );
        return;
      }
      case "hover":
      case "mirage":
        z += 1.9 + Math.sin(now / 480) * 0.5;
        mesh.rotation.set(
          Math.sin(now / 380) * 0.16,
          Math.sin(now / 610) * 0.12,
          way
        );
        break;
      case "crab":
        // (de travers : son flanc devant)
        z += moves ? this.hopOf(now, 45, 0.4) : 0;
        mesh.rotation.set(
          0,
          moves ? Math.sin(now / 90) * 0.1 : 0,
          way + Math.PI / 2
        );
        break;
      default:
        z += moves ? this.hopOf(now, 110, 1.1) : 0;
        mesh.rotation.set(
          0,
          Math.sin(now / 170) * (ride.sway ?? 0.08),
          way + Math.sin(now / 240) * (ride.sway ?? 0) * 0.8
        );
    }
    mesh.position.set(at.x, -at.y, z);
  }

  private hopOf(now: number, every: number, high: number) {
    return Math.abs(Math.sin(now / every)) * high;
  }

  /** Les bouffées qui s'échappent : chacune naît sur lui, monte (ou tombe) et s'efface */
  private breathe(now: number, mesh: Mesh, kind?: PuffKind) {
    for (const [one, list] of this.puffs) {
      if (one !== kind) {
        for (const puff of list) {
          puff.visible = false;
        }
      }
    }
    if (!kind) {
      return;
    }
    const falls = kind === "soup" || kind === "water";
    this.puffs.get(kind)!.forEach((puff, n) => {
      const born = this.born[n];
      const phase = now / 1000 / PUFF_TIME + n / PUFFS;
      const turn = Math.floor(phase);
      if (born.at !== turn) {
        born.at = turn;
        born.x = mesh.position.x + Math.sin(turn * 2.3 + n) * 0.6;
        born.y = mesh.position.y + Math.cos(turn * 1.7 + n) * 0.6;
        born.z = mesh.position.z + (falls ? 2.1 : 3.6);
      }
      const t = phase - turn;
      puff.visible = mesh.visible;
      puff.position.set(
        born.x + Math.sin(t * 5 + n) * 0.45,
        born.y,
        born.z + (falls ? t * 4 - t * t * 8 : t * 3.6)
      );
      puff.scale.setScalar(
        SIZE * (falls ? 1 - t * 0.5 : Math.sin(Math.PI * t) * 1.3)
      );
    });
  }

  private hidePuffs() {
    for (const list of this.puffs.values()) {
      for (const puff of list) {
        puff.visible = false;
      }
    }
    for (const born of this.born) {
      born.at = -1;
    }
  }

  dispose() {
    this.rope.geometry.dispose();
    for (const [first] of this.puffs.values()) {
      first.geometry.dispose();
    }
  }
}
