import { BufferAttribute, Matrix4, Mesh, Object3D } from "three";
import { PUFF_MODELS, PuffKind, ROPE_PARTS, ropeModel } from "./quest-models";
import type { LowPolyBuilder } from "../../world/lowpoly";
import { Burden } from "./quest-burden";
import { Sidecar, sidecarArm } from "./quest-sidecar";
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
  /** Il roule, accroché au flanc du kart comme la roue d'un side-car (quest-sidecar.ts) */
  | "roll"
  /** Posé à l'arrière du kart, trop lourd (quest-burden.ts) */
  | "burden"
  /** Il flotte à côté */
  | "hover"
  /** Il saute à côté */
  | "hop"
  /** Il court de travers (c'est un crabe) */
  | "crab"
  /** Il flotte, quand il veut bien être là */
  | "mirage"
  /** Au-dessus du kart, et il pleut dessus */
  | "cloud";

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
  anvil: { way: "burden" },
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
  cloud: { way: "cloud", puff: "water" },
};

/** Où est le kart (px de la carte, z le sol), et son cap (degrés, 0 au sud) */
export interface RideKart {
  x: number;
  y: number;
  h: number;
  turn: number;
}

/** La pose du kart telle qu'elle est dessinée (hub-kart3d.ts) ; non : pas de modèle */
export type KartFrame = (out: Matrix4) => boolean;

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
/** Le sol est dessiné d'autant au-dessus du sol calculé : la route (chunks.ts ROAD_LIFT) */
const ROAD = 1.2;
/** Le kart plus haut que ça au-dessus du sol (px) : un saut, un pont, l'aile */
const OFF_GROUND = 3;
/** Le sol à côté du kart, au plus d'autant plus haut ou plus bas que sous lui (px) */
const STEP = 6;
/** La ficelle (px), et où flotte ce qu'elle tient : au-dessus de son attache, de côté */
export const ROPE = 12;
const FLOATS = { balloon: 8.6, kite: 9.4 };
const ASIDE = 3.4;
/** Le ressort du ballon : sa raideur, ce qui l'amortit ; le vent de la course */
const SPRING = 30;
const DAMP = 5;
const WIND = 0.008;
/** Un nuage : d'autant au-dessus du kart ; il traîne un peu ; sa pluie tombe d'autant */
const OVERHEAD = 8.6;
const RAIN_FALLS = 6.4;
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
  /** Où il est (px de la carte) */
  private readonly at = { x: 0, y: 0, now: 0, on: false };
  /** Le ballon : sa place et sa vitesse dans le monde (z vers le haut) */
  private readonly ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  private readonly kart = { x: 0, y: 0, vx: 0, vy: 0 };
  private thing: QuestThing | null = null;
  private since = 0;
  /** Le ballon lâché : depuis quand (ms), 0 : non */
  private freed = 0;
  private freedMesh: Mesh | null = null;
  private readonly sidecar: Sidecar;
  /** Ce qui pèse sur le kart : son nez levé, ses « ding » */
  readonly burden = new Burden();
  /** La pose du kart dessiné : son repère, sa taille (rapetissé), la route sous lui */
  private readonly frame = new Matrix4();
  private size = 1;
  private floor = 0;
  private under = 0;
  kartFrame: KartFrame = () => false;

  constructor(
    root: Object3D,
    make: MeshOf,
    private readonly heightAt: HeightAt
  ) {
    this.rope = make(ropeModel);
    this.sidecar = new Sidecar(make(sidecarArm), (x, y) =>
      this.groundAt(x, -y)
    );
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
    this.sidecar.hide();
    this.burden.drop();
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
    const { ball, size } = this;
    const out = Math.min(1, t * 2);
    mesh.position.set(
      ball.x + (Math.sin(t * 9) * 8 * out + Math.sin(t * 3.1) * 6) * size,
      ball.y + Math.cos(t * 7) * 8 * out * size,
      ball.z + (Math.abs(Math.sin(t * 5.3)) * 4 * out + t * 5) * size
    );
    mesh.rotation.set(Math.sin(t * 13) * 1.2, t * 11, t * 15);
    mesh.scale.setScalar(SIZE * size * Math.max(0.15, 1 - t / DEFLATES));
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
    this.pose(kart);
    switch (ride.way) {
      case "balloon":
      case "kite": {
        this.tethered(now, dt, mesh, kart, ride);

        break;
      }
      case "burden": {
        this.rope.visible = false;
        this.at.on = true;
        const pace = Math.hypot(this.kart.vx, this.kart.vy);
        this.burden.place(mesh, this.frame, dt, pace);

        break;
      }
      case "cloud": {
        this.overcast(now, dt, mesh, kart);

        break;
      }
      case "roll": {
        this.towed(dt, mesh, kart, ride);

        break;
      }
      default: {
        this.beside(now, dt, mesh, kart, ride);
      }
    }
    this.breathe(now, mesh, ride.puff, ride.way === "cloud");
  }

  /** Où est le kart dessiné ; sans modèle : posé à plat, là où il est */
  private pose(kart: RideKart) {
    const { frame } = this;
    this.under = this.heightAt(kart.x, kart.y);
    if (!this.kartFrame(frame)) {
      const heading = (kart.turn * Math.PI) / 180;
      const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
      // prettier-ignore
      frame.set(
        cos, 0, sin, kart.x,
        sin, 0, -cos, -kart.y,
        0, 1, 0, kart.h + ROAD,
        0, 0, 0, 1
      );
    }
    this.size = frame.getMaxScaleOnAxis();
    this.floor = frame.elements[14];
  }

  /** Le sol tel qu'il est dessiné en (x, y) : celui sous le kart, et la pente entre eux */
  private groundAt(x: number, y: number): number {
    const step = this.heightAt(x, y) - this.under;
    return this.floor + Math.max(-STEP, Math.min(STEP, step));
  }

  /** Accroché au flanc du kart, il roule avec lui */
  private towed(dt: number, mesh: Mesh, kart: RideKart, ride: Ride) {
    this.rope.visible = false;
    this.at.on = true;
    const heading = (kart.turn * Math.PI) / 180;
    const speed =
      this.kart.vx * Math.sin(heading) - this.kart.vy * Math.cos(heading);
    const { load } = this.sidecar;
    load.centre = ride.size!;
    load.scale = SIZE;
    load.rolled += (speed * dt) / (load.centre * SIZE * this.size);
    load.flies = this.floor - ROAD - this.under > OFF_GROUND;
    this.sidecar.place(mesh, this.frame, dt);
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
    const { size } = this;
    const ax = kart.x + (sx * 1.2 - fx * 1.5) * size;
    const ay = -kart.y + (sy * 1.2 - fy * 1.5) * size;
    const az = this.floor + 1.2 * size;
    const { ball } = this;
    const high = FLOATS[ride.way as "balloon" | "kite"];
    const bob = Math.sin(now / 700) * 0.35;
    const tx = ax + (fx * 6.5 + sx * ASIDE - this.kart.vx * WIND) * size;
    const ty = ay + (fy * 6.5 + sy * ASIDE - this.kart.vy * WIND) * size;
    const tz = az + (high + bob) * size;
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
    const long = ROPE * size;
    if (d > long) {
      const k = long / d;
      ball.x = ax + (ball.x - ax) * k;
      ball.y = ay + (ball.y - ay) * k;
      ball.z = az + (ball.z - az) * k;
    }
    mesh.position.set(ball.x, ball.y, ball.z - ride.size! * SIZE * size);
    // (il regarde derrière, vers le joueur : il n'est pas d'accord)
    const kite = ride.way === "kite";
    mesh.rotation.set(
      Math.sin(now / 900) * 0.12,
      Math.sin(now / 620) * (kite ? 0.3 : 0.14),
      heading + Math.sin(now / (kite ? 800 : 1900)) * (kite ? 0.35 : 0.7)
    );
    mesh.scale.setScalar(
      SIZE * size * (kite ? 1 : grown((now - this.since) / 1000))
    );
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
    const { size } = this;
    const slack = Math.max(
      0,
      ROPE * size - Math.hypot(bx - ax, by - ay, bz - az)
    );
    for (let n = 0; n < array.length; n += 3) {
      const t = ropeBase[n + 2] / ROPE_PARTS;
      const sag = 4 * t * (1 - t) * Math.min(2 * size, slack * 0.7);
      array[n] = ropeBase[n] * size + (bx - ax) * t;
      array[n + 1] = ropeBase[n + 1] * size + (by - ay) * t;
      array[n + 2] = (bz - az) * t - sag;
    }
    position.needsUpdate = true;
  }

  /** Pile au-dessus du kart (en retard d'un rien : il le rattrape toujours) */
  private overcast(now: number, dt: number, mesh: Mesh, kart: RideKart) {
    this.rope.visible = false;
    const { at, size } = this;
    const dx = kart.x - at.x;
    const dy = kart.y - at.y;
    const d = Math.hypot(dx, dy);
    if (!at.on || d > LOST) {
      at.x = kart.x;
      at.y = kart.y;
      at.on = true;
    } else {
      const lag = LAG * size;
      const k = Math.max(1 - Math.exp(-dt * 6), d > lag ? 1 - lag / d : 0);
      at.x += dx * k;
      at.y += dy * k;
    }
    mesh.position.set(
      at.x,
      -at.y,
      this.floor + (OVERHEAD + Math.sin(now / 640) * 0.35) * size
    );
    mesh.rotation.set(
      Math.sin(now / 900) * 0.08,
      Math.sin(now / 520) * 0.1,
      (kart.turn * Math.PI) / 180 + Math.sin(now / 1500) * 0.25
    );
    mesh.scale.setScalar(
      SIZE * size * Math.min(1, 0.2 + (now - this.since) / 700)
    );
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
    const { size } = this;
    const side = (mirage && Math.floor(cycle) % 2 ? -FLANK : FLANK) * size;
    const toX = kart.x + sin * AHEAD * size - cos * side;
    const toY = kart.y + cos * AHEAD * size + sin * side;
    const dx = toX - at.x;
    const dy = toY - at.y;
    const d = Math.hypot(dx, dy);
    const lost = !at.on || d > LOST;
    if (lost) {
      at.x = toX;
      at.y = toY;
      at.on = true;
    } else {
      const k = Math.max(
        1 - Math.exp(-dt * 5),
        d > LAG * size ? 1 - (LAG * size) / d : 0
      );
      at.x += dx * k;
      at.y += dy * k;
    }
    if (mirage) {
      mesh.visible = (cycle % 1) * (THERE + GONE) < THERE;
    }
    const moves = !lost && d > 0.6 * size;
    // (vers où il va ; arrêté, comme le kart. Son devant : +y)
    const way = moves ? Math.atan2(-dy, dx) - Math.PI / 2 : heading + Math.PI;
    // (un saut, un pont, un tunnel, l'aile, l'eau : il est à la hauteur du kart)
    let up = 0;
    mesh.scale.setScalar(SIZE * size);
    switch (ride.way) {
      case "hover":
      case "mirage":
        up = 1.9 + Math.sin(now / 480) * 0.5;
        mesh.rotation.set(
          Math.sin(now / 380) * 0.16,
          Math.sin(now / 610) * 0.12,
          way
        );
        break;
      case "crab":
        // (de travers : son flanc devant)
        up = moves ? this.hopOf(now, 45, 0.4) : 0;
        mesh.rotation.set(
          0,
          moves ? Math.sin(now / 90) * 0.1 : 0,
          way + Math.PI / 2
        );
        break;
      default:
        up = moves ? this.hopOf(now, 110, 1.1) : 0;
        mesh.rotation.set(
          0,
          Math.sin(now / 170) * (ride.sway ?? 0.08),
          way + Math.sin(now / 240) * (ride.sway ?? 0) * 0.8
        );
    }
    mesh.position.set(at.x, -at.y, this.groundAt(at.x, at.y) + up * size);
  }

  private hopOf(now: number, every: number, high: number) {
    return Math.abs(Math.sin(now / every)) * high;
  }

  /** Les bouffées qui s'échappent : chacune naît sur lui, monte (ou tombe) et s'efface */
  private breathe(now: number, mesh: Mesh, kind?: PuffKind, rain = false) {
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
    const { size } = this;
    const falls = kind === "soup" || kind === "water";
    this.puffs.get(kind)!.forEach((puff, n) => {
      const born = this.born[n];
      const phase = ((rain ? 2.6 : 1) * now) / 1000 / PUFF_TIME + n / PUFFS;
      const turn = Math.floor(phase);
      if (born.at !== turn) {
        born.at = turn;
        born.x = mesh.position.x + Math.sin(turn * 2.3 + n) * 0.6 * size;
        born.y = mesh.position.y + Math.cos(turn * 1.7 + n) * 0.6 * size;
        born.z = mesh.position.z + (falls ? 2.1 : 3.6) * size;
      }
      const t = phase - turn;
      puff.visible = mesh.visible;
      if (rain) {
        // (la pluie suit son nuage : elle tombe tout droit sur le kart)
        const wide = 1.7 * size;
        puff.position.set(
          mesh.position.x + Math.sin(turn * 2.3 + n * 1.9) * wide,
          mesh.position.y + Math.cos(turn * 1.7 + n * 2.6) * wide,
          mesh.position.z - t * RAIN_FALLS * size
        );
        puff.scale.setScalar(SIZE * size * 0.9);
        return;
      }
      puff.position.set(
        born.x + Math.sin(t * 5 + n) * 0.45 * size,
        born.y,
        born.z + (falls ? t * 4 - t * t * 8 : t * 3.6) * size
      );
      puff.scale.setScalar(
        SIZE * size * (falls ? 1 - t * 0.5 : Math.sin(Math.PI * t) * 1.3)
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
