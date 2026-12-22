import {
  Lane,
  Link,
  Piece,
  ROAD,
  Spot,
  TrafficNet,
  TrackPoint,
} from "./traffic-net";

/**
 * La circulation de la ville (traffic-net.ts pour ses voies), sans rien dessiner :
 * quelques véhicules autour du joueur seulement, nés et retirés loin de lui ou dans son
 * dos. Chacun suit sa voie, choisit sa rue à chaque carrefour, ralentit dans les
 * virages, garde ses distances, s'arrête aux feux que le shader montre, laisse passer
 * le boulevard, n'entre dans un carrefour que libre et avec de la place en face, et
 * freine devant le kart, un passant, une voiture arrêtée (tout ce qui est sur son
 * chemin : `Obstacle`). Bloqué trop longtemps, il est retiré dès qu'on ne le voit pas.
 *
 * Le contact avec le kart (`contact`) est doux : repoussé, ralenti, jamais un
 * tête-à-queue ; si le kart ne peut pas reculer (un mur derrière lui), la voiture ne le
 * retient plus jusqu'à ce qu'ils se quittent.
 *
 * Le hasard est à elle (`random`) ; tout est en px de la carte et en secondes.
 */

export type VehicleKind = "hatch" | "sedan" | "taxi" | "van" | "bus";

interface VehicleSpec {
  /** Demi-longueur, demi-largeur (px, comme dessinés : traffic-models.ts) */
  half: number;
  wide: number;
  /** px : du milieu à chaque essieu */
  axle: number;
  /** Hauteur (px) : le kart qui vole au-dessus ne la touche pas */
  high: number;
  /** Sa part des naissances ; ses peintures (sRGB) */
  share: number;
  paints: readonly string[];
}

/** Les peintures : celles des voitures garées, quelques-unes de plus */
export const VEHICLES: Record<VehicleKind, VehicleSpec> = {
  hatch: {
    half: 7.3,
    wide: 3.2,
    axle: 4.5,
    high: 5.5,
    share: 0.36,
    paints: ["#cf3f34", "#efe3c4", "#3d9a7a", "#e8963a", "#d8dce2"],
  },
  sedan: {
    half: 7.3,
    wide: 3.2,
    axle: 4.5,
    high: 5.5,
    share: 0.28,
    paints: ["#3f7fc4", "#7a5ad8", "#2f3a4e", "#b8c2cc", "#8f2f3a"],
  },
  taxi: {
    half: 7.3,
    wide: 3.2,
    axle: 4.5,
    high: 6.5,
    share: 0.2,
    paints: ["#f2c230"],
  },
  van: {
    half: 9.7,
    wide: 3.7,
    axle: 6,
    high: 9,
    share: 0.16,
    paints: ["#e07a2c", "#3f7fc4", "#3d9a7a"],
  },
  bus: {
    half: 18.6,
    wide: 5.2,
    axle: 12,
    high: 13,
    share: 0,
    paints: ["#ffffff"],
  },
};
const KINDS: readonly VehicleKind[] = ["hatch", "sedan", "taxi", "van"];

/** px/s : la vitesse sur une rue, un boulevard, une rue de quartier */
const CRUISE = [48, 74, 60];
/** px/s : dans un virage à droite, à gauche, un demi-tour */
const TURN_SPEED = { straight: Infinity, right: 24, left: 32, uturn: 18 };
/** px/s² : accélérer, freiner doucement, au plus fort */
const SPEED_UP = 26;
const BRAKE = 42;
const HARD_BRAKE = 170;
/** px : devant le pare-chocs à l'arrêt */
const GAP = 4;
/** px : de jeu de chaque côté de son chemin */
const SIDE = 0.9;
/** px : le pas du regard devant soi */
const LOOK = 3.5;
/** s : bloqué si longtemps, retiré dès qu'on ne le voit pas ; hors d'un feu rouge */
export const STUCK_AFTER = 14;
/** s : il apparaît, disparaît en si longtemps (sa taille) */
const FADE = 0.45;
/** px : né si loin des autres, du kart */
const SPAWN_CLEAR = 46;
const SPAWN_KART = 110;
/** Dans le dos de la caméra, il naît et part à cette distance du kart (px) */
export const BEHIND = 230;
/** La part de la portée au-delà de laquelle il peut naître même en vue */
export const FAR_SHARE = 0.75;
/** Un véhicule toutes les tant de places libres autour (une petite ville : moins) */
const SPOTS_EACH = 6;
/** px : le rayon du kart au contact ; ce qu'un pas le repousse au plus */
const KART_RADIUS = 3.2;
const PUSH_MAX = 1.6;
/** La vitesse gardée au premier choc, à chaque pas appuyé contre elle */
const HIT_KEEP = 0.55;
const LEAN_KEEP = 0.94;
/** s : après un choc elle attend ; laissée traverser après tant de contact */
const HIT_WAIT = 1.1;
const GHOST_AFTER = 4;
/** px par pas : appuyé contre son nez ou son arrière, il glisse vers le côté */
const SLIDE = 0.3;

export interface Obstacle {
  x: number;
  y: number;
  /** px : son rayon */
  r: number;
}

export interface Vehicle {
  id: number;
  kind: VehicleKind;
  spec: VehicleSpec;
  paint: string;
  /** Le bout de chemin sous son milieu, celui d'avant, ceux qui suivent */
  now: Piece;
  before: Piece | null;
  ahead: Piece[];
  /** px de son milieu depuis le début de `now` ; px/s */
  s: number;
  speed: number;
  /** Son milieu, son sens (unitaire), carte */
  x: number;
  y: number;
  ux: number;
  uy: number;
  /** Les feux de freinage */
  braking: boolean;
  /** 0..1 : il apparaît, disparaît */
  size: number;
  leaving: boolean;
  /** s : arrêté sans feu rouge ; à l'arrêt après un choc ; en contact avec le kart */
  stuck: number;
  wait: number;
  touching: number;
  /** Le kart passe à travers (coincé) jusqu'à ce qu'ils se quittent */
  ghost: boolean;
  /** Le carrefour où il est engagé (sa courbe) */
  holds: Link | null;
  /** Au feu rouge, ou derrière un qui y est : il attend, il n'est pas bloqué */
  queued: boolean;
  /** Ce qui le retient (hubDebug.traffic) */
  why: "" | "feu" | "carrefour" | "obstacle" | "choc";
}

export interface TrafficView {
  /** Le kart (carte) */
  x: number;
  y: number;
  /** Où regarde la caméra (carte, unitaire) */
  dx: number;
  dy: number;
}

/** Le kart au contact : bouge (jamais dans un mur : false), ralentit */
export interface TrafficKart {
  x: number;
  y: number;
  /** px : au-dessus du sol sous lui */
  above: number;
  /** Son sens (carte, unitaire), 0 à l'arrêt */
  dx: number;
  dy: number;
  move(dx: number, dy: number): boolean;
  slow(keep: number): void;
}

export class TrafficSim {
  readonly vehicles: Vehicle[] = [];
  /** Les courbes occupées, par carrefour */
  private readonly held = new Map<number, Vehicle[]>();
  private readonly near: Spot[] = [];
  private readonly point: TrackPoint = { x: 0, y: 0 };
  private readonly other: TrackPoint = { x: 0, y: 0 };
  private nextId = 1;
  /** La ville à remplir d'un coup (une arrivée, un téléport) */
  private fresh = true;
  private lastX = Number.NaN;
  private lastY = Number.NaN;
  private seen = 0;
  /** La voiture qui arrête celle dont on lit le chemin (`free`) */
  private leader: Vehicle | null = null;
  /** Le temps du feu (s) : l'horloge du shader */
  private time = 0;

  constructor(
    readonly net: TrafficNet,
    /** Véhicules au plus ; px : leur portée autour du kart */
    readonly most: number,
    readonly reach: number,
    /** s : la moitié du cycle des feux */
    private readonly signalHalf: number,
    private readonly random: () => number = mulberry(2261)
  ) {}

  /** Tout retirer d'un coup (une course, un défi, un combat) */
  clear() {
    this.vehicles.length = 0;
    this.held.clear();
    this.fresh = true;
  }

  /**
   * Un pas (s) : `time` l'horloge des feux, `view` le kart et la caméra, `obstacles`
   * ce qui n'est pas une voiture (le kart compris). `open` : false, plus aucune
   * naissance et tous s'effacent
   */
  step(
    dt: number,
    time: number,
    view: TrafficView,
    obstacles: readonly Obstacle[],
    open = true
  ) {
    this.time = time;
    // (un téléport : la ville d'avant oubliée, celle d'ici remplie)
    if (Math.hypot(view.x - this.lastX, view.y - this.lastY) > 300) {
      this.clear();
    }
    this.lastX = view.x;
    this.lastY = view.y;
    for (const v of this.vehicles) {
      this.drive(v, dt, obstacles);
    }
    this.retire(dt, view, open);
    if (open) {
      this.populate(view);
    }
  }

  // ---- La conduite ----

  private drive(v: Vehicle, dt: number, obstacles: readonly Obstacle[]) {
    v.why = "";
    let limit = this.cruise(v.now);
    // (les virages qui viennent : freiner avant)
    let to = v.now.track.length - v.s - v.spec.axle;
    for (const piece of v.ahead) {
      const top = this.cruise(piece);
      limit = Math.min(limit, stopIn(top, to));
      to += piece.track.length;
      if (to > 160) {
        break;
      }
    }
    // Le carrefour : engagé, ou arrêté derrière sa ligne
    const next = v.ahead[0];
    if (v.now.is === "lane" && next?.is === "link" && v.holds !== next) {
      const room = v.now.track.length - v.s - v.spec.half;
      if (room < (v.speed * v.speed) / (2 * BRAKE) + 16) {
        const why = this.shut(v, next, room);
        if (why) {
          v.why = why;
          limit = Math.min(limit, stopIn(0, room));
        } else {
          this.hold(v, next);
        }
      }
    }
    // Ce qui est sur son chemin
    const gap = this.free(v, obstacles);
    if (gap < Infinity) {
      const slow = stopIn(0, gap - GAP);
      if (slow < limit) {
        limit = slow;
        v.why = "obstacle";
      }
    }
    if (v.wait > 0) {
      v.wait -= dt;
      limit = 0;
      v.why = "choc";
    }
    const before = v.speed;
    if (limit < v.speed) {
      const hard = gap < v.speed * 0.35 + GAP ? HARD_BRAKE : BRAKE * 1.6;
      v.speed = Math.max(limit, v.speed - hard * dt);
    } else {
      v.speed = Math.min(limit, v.speed + SPEED_UP * dt);
    }
    v.braking = v.speed < before - 0.05 || v.speed < 1.5;
    v.queued =
      v.why === "feu" ||
      (v.why === "obstacle" && (this.leader?.queued ?? false));
    v.stuck = v.speed > 2 || v.queued ? 0 : v.stuck + dt;
    this.advance(v, v.speed * dt);
  }

  private cruise(piece: Piece): number {
    if (piece.is === "lane") {
      return CRUISE[piece.kind];
    }
    return Math.min(TURN_SPEED[piece.turn], CRUISE[piece.to.kind]);
  }

  /** Pourquoi il ne peut pas entrer dans le carrefour ("" : il peut) */
  private shut(v: Vehicle, link: Link, room: number): Vehicle["why"] {
    const lane = link.from;
    const green = this.net.green(lane, this.time, this.signalHalf);
    // (rouge, ou trop tard pour passer au vert)
    if (green <= 0 || green < Math.max(0, room) / Math.max(v.speed, 20)) {
      return "feu";
    }
    for (const other of this.held.get(link.node) ?? []) {
      if (other !== v && other.holds && this.net.clash(link, other.holds)) {
        return "carrefour";
      }
    }
    for (const other of this.vehicles) {
      if (other === v) {
        continue;
      }
      // (pas de place en face : ne pas rester au milieu)
      if (
        other.now === link.to &&
        other.speed < 12 &&
        other.s - other.spec.half < 2 * v.spec.half + 6
      ) {
        return "carrefour";
      }
      // (une rue laisse passer le boulevard)
      if (
        lane.kind === ROAD.street &&
        v.stuck < 6 &&
        other.now.is === "lane" &&
        other.now.kind === ROAD.boulevard &&
        other.now.to === link.node &&
        other.speed > 12 &&
        other.now.track.length - other.s < 85
      ) {
        return "carrefour";
      }
    }
    return "";
  }

  private hold(v: Vehicle, link: Link) {
    v.holds = link;
    const list = this.held.get(link.node) ?? [];
    list.push(v);
    this.held.set(link.node, list);
  }

  private release(v: Vehicle) {
    if (!v.holds) {
      return;
    }
    const list = this.held.get(v.holds.node);
    if (list) {
      const k = list.indexOf(v);
      if (k >= 0) {
        list.splice(k, 1);
      }
    }
    v.holds = null;
  }

  /** px libres devant son pare-chocs, le long de son chemin (Infinity : rien) */
  private free(v: Vehicle, obstacles: readonly Obstacle[]): number {
    const look = (v.speed * v.speed) / (2 * BRAKE) + 16;
    const reach = v.spec.half + look + 24;
    let best = Infinity;
    this.leader = null;
    const scan = (x: number, y: number, r: number, who: Vehicle | null) => {
      if (Math.abs(x - v.x) > reach || Math.abs(y - v.y) > reach) {
        return;
      }
      const wide = v.spec.wide + SIDE + r;
      for (let d = 0; d <= look && d < best; d += LOOK) {
        const p = this.along(v, v.spec.half + d, this.point);
        const away = Math.hypot(p.x - x, p.y - y);
        if (away < wide) {
          best = Math.max(0, d - (wide - away) * 0.5);
          this.leader = who;
          return;
        }
      }
    };
    for (const { x, y, r } of obstacles) {
      scan(x, y, r, null);
    }
    for (const other of this.vehicles) {
      const far = reach + other.spec.half;
      if (
        other === v ||
        Math.abs(other.x - v.x) > far ||
        Math.abs(other.y - v.y) > far
      ) {
        continue;
      }
      // (une voiture : des disques de sa largeur le long d'elle)
      const { half, wide } = other.spec;
      const n = Math.max(1, Math.round((half - wide) / wide));
      for (let k = -n; k <= n; k++) {
        const along = ((half - wide) * k) / n;
        scan(
          other.x + other.ux * along,
          other.y + other.uy * along,
          wide,
          other
        );
      }
    }
    return best;
  }

  /** Le point de son chemin à `off` px de son milieu (devant : positif) */
  along(v: Vehicle, off: number, out: TrackPoint): TrackPoint {
    let s = v.s + off;
    if (s < 0) {
      return v.before
        ? v.before.track.at(Math.max(0, v.before.track.length + s), out)
        : v.now.track.at(s, out);
    }
    let piece: Piece = v.now;
    for (const next of v.ahead) {
      if (s <= piece.track.length) {
        break;
      }
      s -= piece.track.length;
      piece = next;
    }
    return piece.track.at(s, out);
  }

  private advance(v: Vehicle, by: number) {
    v.s += by;
    while (v.s > v.now.track.length && v.ahead.length > 0) {
      v.s -= v.now.track.length;
      v.before = v.now;
      v.now = v.ahead.shift() as Piece;
    }
    // (sorti du carrefour : la voie suivante, l'arrière passé)
    if (v.holds && v.now === v.holds.to && v.s > v.spec.half - 2) {
      this.release(v);
    }
    this.plan(v);
    this.place(v);
  }

  /** Ses deux prochains carrefours choisis */
  private plan(v: Vehicle) {
    while (v.ahead.length < 3) {
      const last = v.ahead.at(-1) ?? v.now;
      if (last.is === "link") {
        v.ahead.push(last.to);
        continue;
      }
      const link = this.choose(v.kind, last);
      if (!link) {
        return;
      }
      v.ahead.push(link, link.to);
    }
  }

  private choose(kind: VehicleKind, lane: Lane): Link | null {
    // (le bus : jamais dans une petite rue ; tout droit le plus souvent)
    const links =
      kind === "bus"
        ? lane.links.filter((link) => link.to.kind !== ROAD.street)
        : lane.links;
    const total = links.reduce((sum, link) => sum + this.weight(link), 0);
    let draw = this.random() * total;
    for (const link of links) {
      draw -= this.weight(link);
      if (draw <= 0) {
        return link;
      }
    }
    return links.at(-1) ?? null;
  }

  /** L'envie de prendre une rue (choose) */
  private weight(link: Link): number {
    const turn = { straight: 3, right: 1, left: 0.8, uturn: 0.2 }[link.turn];
    // (les grandes rues attirent : du monde sur les boulevards)
    const wide = link.to.kind === ROAD.street ? 1 : 1.8;
    // (celle qui va vers le joueur aussi : les voitures passent où il est, sans
    // s'éloigner toutes vers les bords)
    const { track } = link.to;
    const here = track.at(0, this.point);
    const from = Math.hypot(here.x - this.lastX, here.y - this.lastY);
    const there = track.at(track.length, this.point);
    const to = Math.hypot(there.x - this.lastX, there.y - this.lastY);
    return turn * wide * (from > 0.3 * this.reach && to < from ? 2.5 : 1);
  }

  private place(v: Vehicle) {
    const front = this.along(v, v.spec.axle, this.point);
    const back = this.along(v, -v.spec.axle, this.other);
    const dx = front.x - back.x;
    const dy = front.y - back.y;
    const d = Math.hypot(dx, dy) || 1;
    v.x = (front.x + back.x) / 2;
    v.y = (front.y + back.y) / 2;
    v.ux = dx / d;
    v.uy = dy / d;
  }

  // ---- Naître, partir ----

  /** Hors de la vue : loin, ou dans le dos de la caméra */
  private unseen(x: number, y: number, view: TrafficView): boolean {
    const dx = x - view.x;
    const dy = y - view.y;
    const d = Math.hypot(dx, dy);
    return (
      d > this.reach * FAR_SHARE ||
      (d > BEHIND && dx * view.dx + dy * view.dy < -0.25 * d)
    );
  }

  private retire(dt: number, view: TrafficView, open: boolean) {
    for (let k = this.vehicles.length - 1; k >= 0; k--) {
      const v = this.vehicles[k];
      const far =
        Math.hypot(v.x - view.x, v.y - view.y) > this.reach * 1.15 ||
        // (un bus au bout de sa ligne)
        (v.ahead.length === 0 && v.s > v.now.track.length);
      if (
        far ||
        !open ||
        (v.stuck > STUCK_AFTER &&
          (this.unseen(v.x, v.y, view) || behind(v.x, v.y, view)))
      ) {
        v.leaving = true;
      }
      v.size = Math.max(0, Math.min(1, v.size + (v.leaving ? -dt : dt) / FADE));
      if (v.leaving && v.size <= 0) {
        this.release(v);
        this.vehicles.splice(k, 1);
      }
    }
  }

  private populate(view: TrafficView) {
    // (les places autour : relues deux fois par seconde)
    if (this.fresh || this.seen-- <= 0) {
      this.net.spotsNear(view.x, view.y, this.reach, this.near);
      this.seen = 30;
    }
    const wanted = Math.min(
      this.most,
      Math.floor(this.near.length / SPOTS_EACH)
    );
    const tries = this.fresh ? 40 * this.most : 6;
    for (let k = 0; k < tries && this.vehicles.length < wanted; k++) {
      const spot = this.near[Math.floor(this.random() * this.near.length)];
      if (
        Math.hypot(spot.x - view.x, spot.y - view.y) < SPAWN_KART ||
        (!this.fresh && !this.unseen(spot.x, spot.y, view)) ||
        this.vehicles.some(
          (v) => Math.hypot(v.x - spot.x, v.y - spot.y) < SPAWN_CLEAR
        )
      ) {
        continue;
      }
      this.add(this.kindFor(spot.lane), spot.lane, spot.s, this.fresh);
    }
    this.fresh = false;
  }

  private kindFor(lane: Lane): VehicleKind {
    if (
      lane.kind !== ROAD.street &&
      !this.vehicles.some((v) => v.kind === "bus") &&
      lane.track.length > 90 &&
      this.random() < 0.35
    ) {
      return "bus";
    }
    let draw = this.random();
    for (const kind of KINDS) {
      draw -= VEHICLES[kind].share;
      if (draw <= 0) {
        return kind;
      }
    }
    return "hatch";
  }

  /** Un véhicule sur une voie (déjà là : sans apparaître) */
  add(kind: VehicleKind, lane: Lane, s: number, there = false): Vehicle {
    const spec = VEHICLES[kind];
    const v: Vehicle = {
      id: this.nextId++,
      kind,
      spec,
      paint: spec.paints[Math.floor(this.random() * spec.paints.length)],
      now: lane,
      before: null,
      ahead: [],
      s: Math.min(Math.max(s, spec.half), lane.track.length - spec.half - 2),
      speed: CRUISE[lane.kind] * 0.7,
      x: 0,
      y: 0,
      ux: 1,
      uy: 0,
      braking: false,
      size: there ? 1 : 0.05,
      leaving: false,
      stuck: 0,
      wait: 0,
      touching: 0,
      ghost: false,
      holds: null,
      queued: false,
      why: "",
    };
    this.plan(v);
    this.place(v);
    this.vehicles.push(v);
    return v;
  }

  // ---- Le contact ----

  /**
   * Un pas de la physique du kart (dt s) : repoussé hors des voitures qu'il touche.
   * Le véhicule heurté ce pas-ci (un coup de klaxon), ou null
   */
  contact(dt: number, kart: TrafficKart): Vehicle | null {
    let hit: Vehicle | null = null;
    for (const v of this.vehicles) {
      const dx = kart.x - v.x;
      const dy = kart.y - v.y;
      const long = v.spec.half + KART_RADIUS;
      const wide = v.spec.wide + KART_RADIUS;
      const u = dx * v.ux + dy * v.uy;
      const w = dy * v.ux - dx * v.uy;
      const apart =
        Math.abs(u) >= long ||
        Math.abs(w) >= wide ||
        kart.above > v.spec.high ||
        v.size < 0.9;
      if (apart) {
        v.touching = 0;
        v.ghost = false;
        continue;
      }
      if (v.ghost) {
        continue;
      }
      // (vers le côté le plus proche : le nez, l'arrière ou un flanc)
      const deepU = long - Math.abs(u);
      const deepW = wide - Math.abs(w);
      const side: [number, number] = [
        -v.uy * (w < 0 ? -1 : 1),
        v.ux * (w < 0 ? -1 : 1),
      ];
      const end: [number, number] = [
        v.ux * (u < 0 ? -1 : 1),
        v.uy * (u < 0 ? -1 : 1),
      ];
      const ways: [[number, number], number][] =
        deepU < deepW
          ? [
              [end, deepU],
              [side, deepW],
            ]
          : [
              [side, deepW],
              [end, deepU],
            ];
      const moved = ways.some(([n, deep]) => {
        const by = Math.min(PUSH_MAX, deep * 0.6 + 0.05);
        return kart.move(n[0] * by, n[1] * by);
      });
      const [nx, ny] = ways[0][0];
      // (droit derrière elle : il la contourne au lieu d'y rester collé)
      if (
        ways[0][0] === end &&
        kart.dx * nx + kart.dy * ny < -0.2 &&
        !kart.move(side[0] * SLIDE, side[1] * SLIDE)
      ) {
        kart.move(-side[0] * SLIDE, -side[1] * SLIDE);
      }
      const into = -(kart.dx * nx + kart.dy * ny);
      if (v.touching === 0) {
        hit = v;
        kart.slow(1 - (1 - HIT_KEEP) * Math.max(0.25, into));
      } else if (into > 0.2) {
        kart.slow(LEAN_KEEP);
      }
      v.touching += dt;
      v.speed = 0;
      v.wait = HIT_WAIT;
      if (!moved || v.touching > GHOST_AFTER) {
        v.ghost = true;
        v.wait = 0;
      }
    }
    return hit;
  }
}

/** Juste derrière la caméra (un kart arrêté sur la voie : sa file ne s'allonge pas) */
function behind(x: number, y: number, view: TrafficView): boolean {
  const dx = x - view.x;
  const dy = y - view.y;
  const d = Math.hypot(dx, dy);
  return d > 18 && dx * view.dx + dy * view.dy < -0.6 * d;
}

/** La vitesse d'où l'on peut encore freiner à `speed` en `room` px */
function stopIn(speed: number, room: number): number {
  return Math.sqrt(speed * speed + 2 * BRAKE * Math.max(0, room));
}

function mulberry(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d_2b_79_f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}
