import { BufferAttribute, BufferGeometry, Mesh, Sphere, Vector3 } from "three";
import type { Racer } from "../../../models/racer";
import { DeepBuilder, type P3, type Rgb, rgb, shade } from "../deep-builder";
import { DEEP_ORIGIN, deepRandom } from "../deep-layout";
import type { DeepView } from "../deep-view";
import {
  CITY_BOOST,
  CITY_BOOSTS,
  CITY_GATES,
  CITY_HALF,
  CITY_HIGH,
  CITY_RING,
  CITY_TRACK,
  type CityPoint,
  FORK,
  cityWay,
} from "./city-course";

/**
 * Ce qui montre la route de la Cité engloutie : ses lampions amarrés au fond, ses portes
 * en anneau, ses flèches qui disent de monter ou de piquer ; pendant la course, un fil
 * de lumières qui file devant le kart, son ombre au fond, et la méduse qui ramène un
 * kart perdu. Tout se fait une fois, avec le fond (HubDeep.prepare), dans ses matières :
 * rien ne se crée ni ne se compile en course.
 */

const MAIN = [rgb("#57f0ff"), rgb("#ffcf5c")] as const;
const LOW = rgb("#5dff9e");
const HIGH = rgb("#ff8fd0");
const ROPE = rgb("#35606b");
const STONE = rgb("#d6d3b8");

/** Un lampion de chaque côté tous les tant de points du tracé */
const EVERY = 9;
/** Le tracé en morceaux, pour ne dessiner que ceux qu'on voit */
const PARTS = 6;
/** Plus loin (px) : rien de tout ça ne se dessine */
const SEEN = 900;
/** Le fil de lumières : combien, un tous les tant de points, sa vitesse (points/s) */
const FLOW = { count: 34, gap: 1.6, speed: 15 } as const;
/** Les méduses prêtes : autant de karts ramenés ensemble */
const JELLIES = 4;

/** Le tour d'un modèle dans le sens du tracé */
const facing = (track: readonly CityPoint[], k: number) => {
  const way = cityWay(track, k);
  return Math.atan2(-way.y, way.x);
};

/** Un lampion : une cloche de verre qui luit, amarrée au fond par un filin */
function lantern(
  b: DeepBuilder,
  at: { u: number; v: number; h: number },
  floor: number,
  tone: Rgb,
  turn: number
) {
  const { u, v, h } = at;
  b.at({ x: u, y: -v, z: h, turn }, () => {
    b.lit(1, () =>
      b.lathe(
        [
          [2.4, -4.2],
          [4.4, -1],
          [3.8, 2.6],
          [0, 5],
        ],
        6,
        (row, side) => shade(tone, 1.1 - row * 0.12 - (side % 2) * 0.1),
        false
      )
    );
    b.lathe(
      [
        [0, -6.4],
        [2.8, -4.4],
        [2.4, -4.2],
      ],
      6,
      shade(STONE, 0.7),
      false
    );
    const long = h - floor;
    const w = 0.55;
    for (const [x, y] of [
      [w, 0],
      [0, w],
    ]) {
      b.quad([-x, -y, -5], [x, y, -5], [x, y, -long], [-x, -y, -long], ROPE);
      b.quad([x, y, -5], [-x, -y, -5], [-x, -y, -long], [x, y, -long], ROPE);
    }
    b.ball(0, 0, -long, 3.4, 3, 2.6, 5, shade(ROPE, 0.8), 3);
  });
}

/** Une grande flèche de lumière dressée en travers de la route : monte, ou pique */
function sign(b: DeepBuilder, down: boolean, tone: Rgb, size: number) {
  const s = down ? -1 : 1;
  const w = size;
  b.lit(1, () => {
    for (let k = 0; k < 2; k++) {
      const z = s * (k * size * 0.62 - size * 0.4);
      const c = shade(tone, k ? 1.1 : 0.8);
      for (const x of [-1.2, 1.2]) {
        const tri = (p: P3, q: P3, r: P3) =>
          x * s > 0 ? b.tri(p, q, r, c) : b.tri(p, r, q, c);
        tri([x, -w, z], [x, 0, z + s * w * 0.62], [x, 0, z + s * w * 0.2]);
        tri([x, w, z], [x, 0, z + s * w * 0.2], [x, 0, z + s * w * 0.62]);
        tri([x, -w, z], [x, 0, z + s * w * 0.2], [x, -w, z - s * w * 0.42]);
        tri([x, w, z], [x, w, z - s * w * 0.42], [x, 0, z + s * w * 0.2]);
      }
    }
  });
}

/** Une porte : un cercle de pierre rongé, ses perles de lumière */
function ring(glow: number, pearl: Rgb): BufferGeometry {
  const b = new DeepBuilder();
  const n = 22;
  const p = (k: number, r: number, x: number): P3 => {
    const a = (k / n) * Math.PI * 2;
    return [x, Math.cos(a) * r, Math.sin(a) * r];
  };
  const dice = deepRandom(640);
  for (let k = 0; k < n; k++) {
    const thick = 4.4 + dice() * 2.4;
    const inner = CITY_RING;
    const outer = CITY_RING + 6 + dice() * 3.5;
    const c = shade(STONE, 0.78 + dice() * 0.3);
    const [i, j] = [k + 0.05, k + 0.95];
    const h = thick / 2;
    b.quad(
      p(i, inner, -h),
      p(i, outer, -h),
      p(j, outer, -h),
      p(j, inner, -h),
      c
    );
    b.quad(p(j, inner, h), p(j, outer, h), p(i, outer, h), p(i, inner, h), c);
    b.quad(
      p(i, outer, -h),
      p(i, outer, h),
      p(j, outer, h),
      p(j, outer, -h),
      shade(c, 1.1)
    );
    b.quad(
      p(j, inner, -h),
      p(j, inner, h),
      p(i, inner, h),
      p(i, inner, -h),
      shade(c, 0.7)
    );
    if (k % 2 === 0) {
      b.lit(glow, () => {
        const [x, y, z] = p(k + 0.5, inner - 1.4, 0);
        b.ball(x, y, z, 2.7, 2.7, 2.7, 6, pearl, 4);
      });
    }
  }
  return b.take()!;
}

/** Un cercle de vitesse : un anneau de feu clair, trois pointes qui disent d'y entrer */
function boostRing(): BufferGeometry {
  const b = new DeepBuilder();
  const hot = rgb("#ff7a3c");
  const n = 20;
  const p = (k: number, r: number, x: number): P3 => {
    const a = (k / n) * Math.PI * 2;
    return [x, Math.cos(a) * r, Math.sin(a) * r];
  };
  b.lit(1, () => {
    const ring = Array.from({ length: n + 1 }, (_, k) =>
      p(k, CITY_BOOST.radius + 1.6, 0)
    );
    b.tube(
      ring,
      ring.map(() => 1.5),
      6,
      hot
    );
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * n + n / 12;
      const c = rgb("#ffe9a0");
      const [q, r, s] = [
        p(a - 1.5, CITY_BOOST.radius - 0.6, 0),
        p(a + 1.5, CITY_BOOST.radius - 0.6, 0),
        p(a, CITY_BOOST.radius - 6.5, 5),
      ];
      b.tri(q, r, s, c);
      b.tri(q, s, r, c);
    }
  });
  return b.take()!;
}

/** La méduse qui ramène : sa cloche rose au-dessus du kart, ses bras autour */
function jelly(): BufferGeometry {
  const b = new DeepBuilder();
  const pink = rgb("#ff9fd8");
  b.lit(0.75, () => {
    b.lathe(
      [
        [15, 17],
        [17.5, 21],
        [15.5, 28],
        [9, 33.5],
        [0, 35.5],
      ],
      12,
      (row, side) => shade(pink, 0.82 + (side % 2) * 0.16 + row * 0.05),
      false
    );
    b.lathe(
      [
        [0, 24],
        [9, 20],
        [15, 17],
      ],
      12,
      (_row, side) => shade(rgb("#c56fd8"), side % 2 ? 0.8 : 1),
      false
    );
    b.ball(0, 0, 25, 5, 5, 4, 7, rgb("#fff0a8"), 4);
  });
  b.swaying(
    (_x, _y, z) => Math.max(0, (17 - z) / 34) * 0.4,
    () => {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const at = (r: number, z: number): P3 => [
          Math.cos(a) * r,
          Math.sin(a) * r,
          z,
        ];
        b.lit(0.6, () =>
          b.tube(
            [at(13, 18), at(12.5, 9), at(10, 1), at(6, -4)],
            [1.3, 1.1, 0.9, 0.5],
            4,
            shade(pink, k % 2 ? 0.9 : 1.1)
          )
        );
      }
    }
  );
  return b.take()!;
}

/** L'ombre du kart au fond : une tache sombre, un liseré clair */
function shadow(): BufferGeometry {
  const b = new DeepBuilder();
  const n = 14;
  const p = (k: number, r: number, z: number): P3 => {
    const a = (k / n) * Math.PI * 2;
    return [Math.cos(a) * r, Math.sin(a) * r, z];
  };
  b.lit(1, () => {
    for (let k = 0; k < n; k++) {
      b.tri([0, 0, 0.6], p(k, 6.4, 0.6), p(k + 1, 6.4, 0.6), rgb("#12303d"));
      if (k % 2 === 0) {
        b.quad(
          p(k, 8, 0.6),
          p(k, 9.2, 0.6),
          p(k + 1, 9.2, 0.6),
          p(k + 1, 8, 0.6),
          rgb("#bff6ff")
        );
      }
    }
  });
  return b.take()!;
}

/** Le fil de lumières : des halos dont on ne change que la place */
function flowGeometry(): BufferGeometry {
  const geometry = new BufferGeometry();
  const n = FLOW.count * 6;
  const corners = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1];
  const spots = new Float32Array(n * 3);
  const colors = new Uint8Array(n * 4);
  const swim = new Float32Array(n * 4);
  for (let k = 0; k < n; k++) {
    spots[k * 3] = corners[(k % 6) * 2];
    spots[k * 3 + 1] = corners[(k % 6) * 2 + 1];
    colors.set([255, 226, 130, 200], k * 4);
    swim.set([4.6, 1, 0, 2], k * 4);
  }
  geometry.setAttribute("position", new BufferAttribute(spots, 3));
  geometry.setAttribute("deepColor", new BufferAttribute(colors, 4, true));
  geometry.setAttribute(
    "deepHome",
    new BufferAttribute(new Float32Array(n * 4), 4)
  );
  geometry.setAttribute("deepSwim", new BufferAttribute(swim, 4));
  geometry.boundingSphere = new Sphere(new Vector3(), 1e6);
  return geometry;
}

/** Ce que la scène montre de la course, à chaque image */
export interface CitySight {
  player: Racer;
  /** Où en est le joueur sur le tracé ; son chemin est celui du canal */
  playerIndex: number;
  playerHigh: boolean;
  /** Les karts ramenés, chacun sa méduse */
  carried: readonly Racer[];
  /** Le dernier cercle de vitesse passé (-1 : aucun), et combien en tout */
  lastRing: number;
  ringsPassed: number;
}

export class CityStage {
  private readonly parts: { mesh: Mesh; u: number; v: number }[] = [];
  private readonly rings: { mesh: Mesh; gate: number }[] = [];
  private readonly boosts: { mesh: Mesh; pop: number }[] = [];
  private ringsPassed = 0;
  private wait!: BufferGeometry;
  private next!: BufferGeometry;
  private flow!: Mesh;
  private shade!: Mesh;
  private jellies: Mesh[] = [];
  private run = 0;
  private step = 0;
  private readonly dice = deepRandom(610);

  constructor(private readonly view: DeepView) {}

  get ready(): boolean {
    return this.step > PARTS + 1;
  }

  /** Une étape de sa préparation (HubDeep.prepare) ; vrai : tout est là */
  build(): boolean {
    if (this.step < PARTS) {
      this.lanterns(this.step);
    } else if (this.step === PARTS) {
      this.gates();
    } else if (this.step === PARTS + 1) {
      this.raceOnly();
    }
    this.step++;
    return this.ready;
  }

  private gates() {
    const { view } = this;
    this.wait = ring(0.75, rgb("#7fe6ff"));
    this.next = ring(1, rgb("#ffe27a"));
    for (const [k, gate] of CITY_GATES.entries()) {
      if (gate.ring) {
        const p = CITY_TRACK[gate.index];
        const mesh = view.addModel(this.wait);
        mesh.position.set(p.u, -p.v, p.h + 4);
        mesh.rotation.z = facing(CITY_TRACK, gate.index);
        this.rings.push({ mesh, gate: k });
      }
    }
    const boost = boostRing();
    for (const { u, v, h, way } of CITY_BOOSTS) {
      const mesh = view.addModel(boost);
      mesh.position.set(u, -v, h);
      // (il tourne sur lui-même, puis fait face à la route)
      mesh.rotation.order = "ZYX";
      mesh.rotation.z = Math.atan2(-way.y, way.x);
      this.boosts.push({ mesh, pop: 0 });
    }
  }

  /** Le fil, l'ombre, les méduses : cachés hors de la course */
  private raceOnly() {
    const { view } = this;
    this.flow = view.addLight(flowGeometry());
    this.shade = view.addModel(shadow());
    const one = jelly();
    this.jellies = Array.from({ length: JELLIES }, () => view.addModel(one));
    this.flow.visible = false;
    this.shade.visible = false;
    for (const mesh of this.jellies) {
      mesh.visible = false;
    }
  }

  /** Les lampions et les flèches d'un morceau du tracé */
  private lanterns(part: number) {
    const n = CITY_TRACK.length;
    const { dice } = this;
    const b = new DeepBuilder();
    const from = Math.round((part * n) / PARTS);
    const to = Math.round(((part + 1) * n) / PARTS);
    for (let k = from; k < to; k++) {
      if (k % EVERY === 0) {
        const split = k > FORK.from + 14 && k < FORK.to - 6;
        const tone = split ? LOW : MAIN[(k / EVERY) % 2];
        this.pair(b, CITY_TRACK, k, tone, dice);
        if (split) {
          this.pair(b, CITY_HIGH, k, HIGH, dice);
        }
      }
      this.signAt(b, k);
    }
    const geometry = b.take();
    if (geometry) {
      const p = CITY_TRACK[Math.round((from + to) / 2) % n];
      this.parts.push({ mesh: this.view.addModel(geometry), u: p.u, v: p.v });
    }
  }

  private pair(
    b: DeepBuilder,
    track: readonly CityPoint[],
    k: number,
    tone: Rgb,
    dice: () => number
  ) {
    const ground = this.view.ground;
    const p = track[k];
    const way = cityWay(track, k);
    for (const side of [-1, 1]) {
      const off = side * (CITY_HALF + 7 + dice() * 5);
      const at = {
        u: p.u - way.y * off,
        v: p.v + way.x * off,
        h: p.h + 3 + (dice() - 0.5) * 7,
      };
      const floor = ground.floorAt(at.u, at.v);
      // (pas dans un mur, ni sur un autre bout de la route)
      const crossing = CITY_TRACK.some(
        (o) =>
          Math.hypot(o.u - at.u, o.v - at.v) < CITY_HALF + 5 && o.h < at.h + 14
      );
      const inWall = [-14, 0, 12].some((z) => ground.hit(at.u, at.v, at.h + z));
      if (!inWall && !crossing && at.h > floor + 8) {
        // (le filin s'arrête sur ce qu'il y a dessous)
        let low = at.h - 8;
        while (low > floor && !ground.hit(at.u, at.v, low)) {
          low -= 6;
        }
        lantern(b, at, Math.max(floor, low), tone, dice() * 6);
      }
    }
  }

  private signAt(b: DeepBuilder, k: number) {
    const found = SIGNS.find((one) => one.at === k);
    if (!found) {
      return;
    }
    const track = found.high ? CITY_HIGH : CITY_TRACK;
    const p = track[k];
    const way = cityWay(track, k);
    b.at(
      {
        x: p.u - way.y * found.side,
        y: -(p.v + way.x * found.side),
        z: p.h + found.up,
        turn: facing(track, k),
      },
      () => sign(b, found.down, found.tone, found.size)
    );
  }

  /** Une image : `sight` null hors de la course */
  update(camera: Vector3, dt: number, time: number, sight: CitySight | null) {
    if (!this.ready) {
      return;
    }
    const cu = camera.x - DEEP_ORIGIN.x;
    const cv = -camera.y - DEEP_ORIGIN.y;
    for (const { mesh, u, v } of this.parts) {
      mesh.visible = Math.hypot(u - cu, v - cv) < SEEN;
    }
    const wanted = sight
      ? ((sight.player.nbCheckpoint % CITY_GATES.length) + CITY_GATES.length) %
        CITY_GATES.length
      : -1;
    for (const { mesh, gate } of this.rings) {
      const { x, y } = mesh.position;
      mesh.visible = Math.hypot(x - cu, -y - cv) < SEEN;
      const mine = gate === wanted;
      mesh.geometry = mine ? this.next : this.wait;
      mesh.scale.setScalar(mine ? 1 + Math.sin(time * 5) * 0.03 : 1);
    }
    const passed = sight?.ringsPassed ?? 0;
    if (sight && passed > this.ringsPassed) {
      this.boosts[sight.lastRing].pop = 1;
    }
    this.ringsPassed = passed;
    for (const [k, one] of this.boosts.entries()) {
      const { mesh } = one;
      const { x, y } = mesh.position;
      mesh.visible = Math.hypot(x - cu, -y - cv) < SEEN;
      one.pop = Math.max(0, one.pop - dt * 2.2);
      mesh.scale.setScalar(1 + Math.sin(time * 4 + k) * 0.04 + one.pop * 0.5);
      mesh.rotation.x = time * 0.9;
    }
    // (rien d'autre à cacher : montrés par la course seulement)
    this.flow.visible = sight !== null;
    this.shade.visible = false;
    for (const one of this.jellies) {
      one.visible = false;
    }
    if (sight) {
      this.moveFlow(dt, sight);
      this.moveShade(sight.player);
      this.moveJellies(sight.carried, time);
    }
  }

  /** Les lumières filent devant le kart, sur la route qu'il a prise */
  private moveFlow(
    dt: number,
    { playerIndex: index, playerHigh: high }: CitySight
  ) {
    const track = high ? CITY_HIGH : CITY_TRACK;
    const n = track.length;
    this.run = (this.run + dt * FLOW.speed) % FLOW.gap;
    const home = this.flow.geometry.getAttribute("deepHome") as BufferAttribute;
    const last = FLOW.count * FLOW.gap;
    for (let k = 0; k < FLOW.count; k++) {
      const s = index + 3 + ((k * FLOW.gap + this.run) % last);
      const i = Math.floor(s);
      const t = s - i;
      const a = track[i % n];
      const b = track[(i + 1) % n];
      const u = a.u + (b.u - a.u) * t;
      const v = a.v + (b.v - a.v) * t;
      const h = a.h + (b.h - a.h) * t + 2;
      for (let c = 0; c < 6; c++) {
        home.setXYZW(k * 6 + c, u, -v, h, 0);
      }
    }
    home.needsUpdate = true;
  }

  private moveShade(player: Racer) {
    const at = player.design?.obj.position;
    if (!at) {
      return;
    }
    const ground = this.view.ground;
    const u = at.x - DEEP_ORIGIN.x;
    const v = -at.y - DEEP_ORIGIN.y;
    let floor = ground.floorAt(u, v);
    // (sur un toit, un pont : là où il se poserait)
    for (let h = player.h - 3; h > floor; h -= 7) {
      const under = ground.hit(u, v, h);
      if (under) {
        floor = Math.min(player.h, under.z1);
        break;
      }
    }
    const high = player.h - floor;
    this.shade.visible = high > 10;
    this.shade.position.set(u, -v, floor + 0.5);
    this.shade.scale.setScalar(Math.max(0.5, 1.15 - high / 260));
  }

  private moveJellies(carried: readonly Racer[], time: number) {
    for (const [k, racer] of carried.entries()) {
      const mesh = this.jellies[k];
      const at = racer.design?.obj.position;
      if (!mesh || !at) {
        continue;
      }
      mesh.visible = true;
      mesh.position.set(at.x - DEEP_ORIGIN.x, at.y + DEEP_ORIGIN.y, at.z);
      const beat = Math.sin(time * 6 + k);
      mesh.scale.set(1 + beat * 0.06, 1 + beat * 0.06, 1 - beat * 0.05);
      mesh.rotation.z = time * 0.7;
    }
  }

  dispose() {
    this.wait?.dispose();
    this.next?.dispose();
  }
}

/** Les flèches : au-dessus de la route, juste avant de monter ou de piquer */
const SIGNS: readonly {
  at: number;
  down: boolean;
  tone: Rgb;
  size: number;
  side: number;
  up: number;
  high?: boolean;
}[] = [
  { at: 32, down: false, tone: MAIN[1], size: 20, side: 0, up: 46 },
  { at: 146, down: true, tone: MAIN[0], size: 20, side: 0, up: 44 },
  { at: 192, down: false, tone: MAIN[1], size: 20, side: 0, up: 66 },
  { at: 247, down: true, tone: MAIN[0], size: 18, side: 0, up: 44 },
  // le choix : la nef par le bas, le canal par le haut
  { at: FORK.from + 16, down: true, tone: LOW, size: 15, side: 0, up: 14 },
  {
    at: FORK.from + 16,
    down: false,
    tone: HIGH,
    size: 17,
    side: 0,
    up: 58,
    high: true,
  },
];
