import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  Color,
  CurvePath,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LineCurve3,
  Material,
  Mesh,
  MeshBasicMaterial,
  NoColorSpace,
  Object3D,
  Quaternion,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TubeGeometry,
  Vector3,
} from "three";
import { INK, scatter } from "./item-art";
import { ITEM_ORDER, inked } from "./item-models";

/**
 * The lightning (docs/nuit/2027-01-02-eclair.html, the player's choice): a small storm
 * cloud gathers over the kart told, a thick bolt looks for its way down, lights up as
 * it touches the ground, flickers along nearly the same way, and a ring of sparks runs
 * out. An effect only (Powers strikes). A few kept and used again; each bolt's shape
 * is drawn once for every race.
 */
export const STORM = {
  /** The cloud's height over the ground (px) */
  height: 23,
  /** The bolt's way down before it strikes, all over after it (ms) */
  lead: 100,
  end: 1250,
  /** The ring of sparks: its radius (px), its time (ms) */
  ring: 17,
  ringLife: 550,
} as const;
/** The bolt: how wide (px), how broken, its branches, its halvings */
const BOLT = { width: 1.15, rough: 0.27, forks: 5, steps: 5 } as const;
/** What shows after the strike: from, to (ms), which shape, how bright */
const FLICKERS = [
  [0, 100, 1, 1],
  [100, 150, 2, 0.5],
  [200, 280, 3, 0.85],
  [280, 330, 4, 0.35],
  [400, 460, 1, 0.7],
  [460, 520, 2, 0.3],
] as const;
const COLORS = { rim: "#ffc62e", core: "#fffbe6", light: "#ffe9a0" };
const TAU = Math.PI * 2;
const POOL = 3;

const clamp = (v: number) => Math.min(1, Math.max(0, v));

type Spot = [number, number];
/** A branch: its points, its width along it (0..1) */
interface Arm {
  points: Spot[];
  width: (u: number) => number;
}

/** A way broken at random, its middles moved aside again and again */
function crack(a: Spot, b: Spot, rough: number, steps: number, seed: number) {
  let points = [a, b];
  for (let s = 0; s < steps; s++) {
    const next = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const [[ux, uy], [vx, vy]] = [points[i - 1], points[i]];
      const m = 0.5 + (scatter(seed + i * 7.3 + s * 31) - 0.5) * 0.36;
      const d = (scatter(seed + i * 3.1 + s * 17) - 0.5) * 2 * rough;
      next.push(
        [
          ux + (vx - ux) * m - (vy - uy) * d,
          uy + (vy - uy) * m + (vx - ux) * d,
        ],
        [vx, vy]
      );
    }
    points = next;
  }
  return points;
}

/** A bolt's channel and its branches, thinner and thinner */
function armsOf(seed: number, forks: number, wide: number): Arm[] {
  const { rough, steps } = BOLT;
  const width = BOLT.width * wide;
  const top: Spot = [(scatter(seed) - 0.5) * 5, STORM.height];
  const main = crack(top, [0, 0], rough, steps, seed);
  const arms: Arm[] = [
    { points: main, width: (u) => width * (1.1 - 0.35 * u) },
  ];
  const fork = (
    from: Spot,
    lean: number,
    length: number,
    w: number,
    k: number,
    last: boolean
  ) => {
    const end: Spot = [
      from[0] + Math.sin(lean) * length,
      from[1] - Math.cos(lean) * length,
    ];
    const points = crack(from, end, rough * 1.1, last ? 3 : 4, k);
    arms.push({ points, width: (u) => w * (1 - u) + 0.04 });
    for (let i = 0; i < 2 && !last; i++) {
      const share = 0.35 + 0.3 * i + 0.1 * scatter(k + i);
      fork(
        points[Math.floor(points.length * share)],
        lean + (scatter(k + i + 9) > 0.5 ? 0.55 : -0.45),
        length * (0.3 + 0.2 * scatter(k + i + 2)),
        w * 0.55,
        k + 40 + i,
        true
      );
    }
  };
  for (let i = 0; i < forks; i++) {
    const u = 0.08 + (0.72 * (i + scatter(seed + i + 70) * 0.8)) / forks;
    const at = main[Math.floor(u * (main.length - 1))];
    const side = (i + seed) % 2 ? 1 : -1;
    fork(
      at,
      side * (0.45 + 0.55 * scatter(seed + i + 80)),
      Math.min(
        at[1] * 0.8,
        STORM.height * (0.16 + 0.24 * scatter(seed + i + 90))
      ),
      width * 0.5,
      seed + 100 + i * 11,
      false
    );
  }
  return arms;
}

/** One layer of a bolt (x aside, z up), its pieces from the highest to the lowest */
interface Layer {
  shape: BufferGeometry;
  /** The height each piece starts at */
  heights: number[];
}

function layer(arms: Arm[], scale: number, grow: number, color: string): Layer {
  const pieces: { top: number; corners: Spot[] }[] = [];
  for (const { points, width } of arms) {
    const last = points.length - 1;
    const sides = points.map(([x, y], i): [Spot, Spot] => {
      const [ax, ay] = points[Math.max(0, i - 1)];
      const [bx, by] = points[Math.min(last, i + 1)];
      const [dx, dy] = [bx - ax, by - ay];
      const half =
        (width(i / last) * scale + grow) / 2 / (Math.hypot(dx, dy) || 1);
      return [
        [x - dy * half, y + dx * half],
        [x + dy * half, y - dx * half],
      ];
    });
    for (let i = 1; i <= last; i++) {
      pieces.push({
        top: points[i][1],
        corners: [...sides[i - 1], ...sides[i]],
      });
    }
  }
  pieces.sort((a, b) => b.top - a.top);
  const at: number[] = [];
  const colors: number[] = [];
  const tint = new Color(color);
  for (const { corners } of pieces) {
    for (const k of [0, 1, 2, 1, 3, 2]) {
      at.push(corners[k][0], 0, corners[k][1]);
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute("position", new Float32BufferAttribute(at, 3));
  shape.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return { shape, heights: pieces.map(({ top }) => top) };
}

/** The ring of sparks' zigzag, one px wide round its middle */
function zigzag(): BufferGeometry {
  const count = 22;
  const points = Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * TAU;
    const up = (i % 2 ? 1 : -1) * 0.12 * (0.6 + 0.7 * scatter(i));
    return new Vector3(Math.cos(angle), Math.sin(angle), up);
  });
  const way = new CurvePath<Vector3>();
  for (const [i, point] of points.entries()) {
    way.add(new LineCurve3(point, points[(i + 1) % count]));
  }
  return inked(
    [
      {
        shape: new TubeGeometry(way, count * 3, 0.03, 5, true),
        color: "#fff3b8",
      },
    ],
    0.018
  );
}

function cloud(): BufferGeometry {
  const balls: [number, number, number, number, string][] = [
    [0, 0, 0, 3.4, "#5d6690"],
    [-3.4, -0.3, -0.5, 2.5, "#4c5480"],
    [3.4, -0.2, -0.4, 2.6, "#4c5480"],
    [-1.5, 0.2, 1.8, 2.6, "#7680ab"],
    [1.9, 0, 1.7, 2.4, "#7680ab"],
    [-5.4, 0, -0.9, 1.6, "#5d6690"],
    [5.5, 0, -0.9, 1.7, "#5d6690"],
  ];
  return inked(
    balls.map(([x, y, z, r, color]) => ({
      shape: new SphereGeometry(r, 14, 10).translate(x, y, z),
      color,
    })),
    0.22
  );
}

function lightTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const c = canvas.getContext("2d");
  if (c) {
    const light = c.createRadialGradient(32, 32, 0, 32, 32, 31);
    light.addColorStop(0, COLORS.light + "cc");
    light.addColorStop(0.4, COLORS.light + "55");
    light.addColorStop(1, COLORS.light + "00");
    c.fillStyle = light;
    c.fillRect(0, 0, 64, 64);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = NoColorSpace;
  return texture;
}

/** The shapes: one set for every race (made with the first) */
let SHAPES: {
  /** The way down, the strike, then its flickers (FLICKERS): three layers each */
  bolts: Layer[][];
  cloud: BufferGeometry;
  ring: BufferGeometry;
  light: CanvasTexture;
} | null = null;

function shapes() {
  if (!SHAPES) {
    const bolt = (seed: number, forks: number, wide: number) => {
      const arms = armsOf(seed, forks, wide);
      return [
        layer(arms, 1, 0.34, INK),
        layer(arms, 1, 0, COLORS.rim),
        layer(arms, 0.55, 0, COLORS.core),
      ];
    };
    const { forks } = BOLT;
    SHAPES = {
      bolts: [
        bolt(3, forks, 0.5),
        bolt(3, forks, 1.5),
        bolt(3, 3, 0.95),
        bolt(21, forks - 2, 1.15),
        bolt(21, 2, 0.6),
      ],
      cloud: cloud(),
      ring: zigzag(),
      light: lightTexture(),
    };
  }
  return SHAPES;
}

interface Storm {
  root: Group;
  cloud: Mesh;
  bolt: Group;
  layers: Mesh[];
  ring: Mesh;
  /** The light in the cloud, on the ground */
  glows: [Sprite, Sprite];
  /** Whose it is; when it gathers, when it strikes */
  key: object | null;
  from: number;
  at: number;
  struck: boolean;
}

export class Storms {
  private readonly pool: Storm[] = [];
  private looks: { bolt: MeshBasicMaterial; glow: SpriteMaterial } | null =
    null;
  private readonly glows: SpriteMaterial[] = [];
  private readonly toEye = new Vector3();
  private readonly turn = new Quaternion();

  constructor(
    private readonly scene: Object3D,
    private readonly eye: () => { x: number; y: number; z: number } | null,
    /** The cloud's material (the items'), the ring's (flat colours by vertex) */
    private readonly materials: () => { cloud: Material; ring: Material }
  ) {}

  /**
   * One gathers from `from`, to strike at `at` (the same: strikes at once); what it
   * returns is placed by its owner, its z up, its foot on the ground
   */
  gather(key: object, from: number, at: number): Object3D {
    const storm = this.free();
    Object.assign(storm, { key, from, at, struck: at <= from });
    this.scene.add(storm.root);
    this.step(storm, from);
    return storm.root;
  }

  /** Where the one of `key` is placed (null: none) */
  rootOf(key: object): Object3D | null {
    return this.pool.find((storm) => storm.key === key)?.root ?? null;
  }

  /** It strikes now */
  strike(key: object, now: number) {
    const storm = this.pool.find((one) => one.key === key);
    if (storm) {
      storm.at = now;
      storm.struck = true;
    }
  }

  /** Its prey gone: it goes, without a bolt */
  drop(key: object) {
    const storm = this.pool.find((one) => one.key === key);
    if (storm) {
      this.putAway(storm);
    }
  }

  update(now: number) {
    for (const storm of this.pool) {
      if (storm.key) {
        this.step(storm, now);
      }
    }
  }

  shift(waited: number) {
    for (const storm of this.pool) {
      storm.from += waited;
      storm.at += waited;
    }
  }

  get count(): number {
    return this.pool.filter((storm) => storm.key).length;
  }

  /** One of each, their programs ready before the first */
  samples(): (Mesh | Sprite)[] {
    const { bolt, glow } = this.looksOf();
    const { cloud: look, ring } = this.materials();
    const { bolts, cloud: shape, ring: round } = shapes();
    return [
      ...bolts.flat().map((one) => new Mesh(one.shape, bolt)),
      new Mesh(shape, look),
      new Mesh(round, ring),
      new Sprite(glow),
    ];
  }

  /** (the shapes are every race's: kept) */
  dispose() {
    for (const storm of this.pool) {
      storm.root.removeFromParent();
    }
    this.pool.length = 0;
    for (const glow of this.glows) {
      glow.dispose();
    }
    this.glows.length = 0;
    this.looks?.bolt.dispose();
    this.looks?.glow.dispose();
    this.looks = null;
  }

  private looksOf() {
    this.looks ??= {
      bolt: new MeshBasicMaterial({
        vertexColors: true,
        side: DoubleSide,
        transparent: true,
        depthWrite: false,
        fog: false,
      }),
      glow: new SpriteMaterial({
        map: shapes().light,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    };
    return this.looks;
  }

  private putAway(storm: Storm) {
    storm.key = null;
    storm.root.removeFromParent();
  }

  /** One not in use (else the oldest gives its place) */
  private free(): Storm {
    const idle = this.pool.find((storm) => !storm.key);
    if (idle) {
      return idle;
    }
    if (this.pool.length >= POOL) {
      return this.pool.reduce((a, b) => (a.from <= b.from ? a : b));
    }
    const { bolt: boltLook, glow } = this.looksOf();
    const { cloud: cloudLook, ring: ringLook } = this.materials();
    const { bolts, cloud: cloudShape, ring: ringShape } = shapes();
    const bolt = new Group();
    const layers = bolts[0].map(({ shape }, i) => {
      // (its own range drawn: its own view of the shared points)
      const mesh = new Mesh(shape, boltLook);
      mesh.renderOrder = ITEM_ORDER + 1 + i;
      bolt.add(mesh);
      return mesh;
    });
    const light = () => {
      const material = glow.clone();
      this.glows.push(material);
      const sprite = new Sprite(material);
      sprite.renderOrder = ITEM_ORDER + 4;
      return sprite;
    };
    const storm: Storm = {
      root: new Group(),
      cloud: new Mesh(cloudShape, cloudLook),
      bolt,
      layers,
      ring: new Mesh(ringShape, ringLook),
      glows: [light(), light()],
      key: null,
      from: 0,
      at: 0,
      struck: false,
    };
    storm.cloud.renderOrder = ITEM_ORDER;
    storm.ring.renderOrder = ITEM_ORDER;
    storm.ring.position.z = 1.4;
    storm.glows[0].position.z = STORM.height - 0.5;
    storm.glows[1].position.z = 2;
    storm.glows[1].scale.setScalar(26);
    storm.root.add(storm.cloud, bolt, storm.ring, ...storm.glows);
    this.pool.push(storm);
    return storm;
  }

  private step(storm: Storm, now: number) {
    const age = now - storm.at;
    if (age >= STORM.end) {
      this.putAway(storm);
      return;
    }
    const since = now - storm.from;
    // (its flat bolt turned to the camera, round its own up)
    const eye = this.eye();
    let heading = 0;
    if (eye) {
      this.toEye
        .set(eye.x, eye.y, eye.z)
        .sub(storm.root.position)
        .applyQuaternion(this.turn.copy(storm.root.quaternion).invert());
      heading = Math.atan2(this.toEye.y, this.toEye.x) + Math.PI / 2;
    }
    storm.bolt.rotation.z = storm.cloud.rotation.z = heading;
    // The cloud: swells, shivers, gathers itself, then goes
    const grown =
      storm.struck && storm.at === storm.from ? 1 : clamp(since / 550);
    const size = grown * (1 - clamp((age - 750) / 500)) + 1e-3;
    const wide = age > -160 && age < -40 ? 1.16 : 1;
    storm.cloud.scale.set(size * wide, size, size / wide);
    storm.cloud.position.z = STORM.height + 1.4 + Math.sin(since / 330) * 0.4;
    // The bolt: on its way down, then flickering
    let shape = -1;
    let lit = 0;
    if (storm.struck) {
      for (const [from, to, which, bright] of FLICKERS) {
        if (age >= from && age < to) {
          [shape, lit] = [which, bright];
        }
      }
    } else if (age > -STORM.lead) {
      [shape, lit] = [0, 0.25];
    } else if (since > 500 && scatter(Math.floor(since / 83)) > 0.72) {
      lit = 0.3;
    }
    storm.bolt.visible = shape >= 0;
    if (shape >= 0) {
      const down = storm.struck
        ? 0
        : STORM.height * (1 - clamp((age + STORM.lead) / STORM.lead) ** 1.4);
      this.lay(storm, shape, down);
    }
    const [high, low] = storm.glows;
    high.visible = lit > 0;
    high.material.opacity = lit;
    high.scale.setScalar(20 * (0.6 + 0.4 * lit));
    low.visible = lit > 0 && storm.struck;
    low.material.opacity = lit;
    // The ring of sparks
    const t = age / STORM.ringLife;
    storm.ring.visible = storm.struck && t < 1;
    if (storm.ring.visible) {
      const reach = 4 + (STORM.ring - 4) * (1 - (1 - t) ** 3);
      const thin = 1 - t ** 3;
      storm.ring.scale.set(reach, reach, 7 * thin + 1e-3);
      storm.ring.rotation.z = age / 200;
    }
  }

  /** The bolt's shape `which`, drawn down to this height */
  private lay(storm: Storm, which: number, down: number) {
    for (const [i, { shape, heights }] of shapes().bolts[which].entries()) {
      storm.layers[i].geometry = shape;
      if (which === 0) {
        let count = heights.findIndex((top) => top < down);
        if (count < 0) {
          count = heights.length;
        }
        shape.setDrawRange(0, count * 6);
      }
    }
  }
}
