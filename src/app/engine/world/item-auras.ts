import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Quaternion,
  Sprite,
  SpriteMaterial,
  Texture,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import {
  BubbleColors,
  FIRE_PUFFS,
  INK,
  SMOKE_PUFF,
  boltTexture,
  bubbleTexture,
  inkMaterial,
  puffTexture,
  scatter,
  sparkTexture,
  swell,
} from "./item-art";
import { ITEM_ORDER, inked } from "./item-models";

/**
 * What surrounds a kart while its object lasts (docs/nuit/2027-01-02-effets.html and
 * -boucliers.html: the player's choices): the shield's bubble and its cells, the elek
 * ball rolling at full speed, the comet's balls of fire, the rainbow's ribbon. Each is
 * made once and used again by the next kart; all share their drawings and materials.
 */
export type AuraKind = "shield" | "elek" | "comet" | "rainbow";

/** Where the kart is: its foot; its axes: x its right, y its up, z behind it */
export interface AuraPose {
  position: Vector3;
  quaternion: Quaternion;
  /** The kart's size (a shrunk one's: its aura's too) */
  size: number;
}

/** The bubble: its radius, its middle's height, how far to the camera it is drawn */
const BUBBLE = { radius: 5.7, height: 3.3, ahead: 5 } as const;
/** The shield's cells lit in turn: how many drawings, how many a second */
const CELLS = { looks: 4, rate: 5 } as const;
const STREAKS = 10;
const SPARKS = 12;
const PUFFS = 22;
/** The ribbon: its points, its length, its stripes' width (px) */
const RIBBON = {
  points: 22,
  start: 2,
  length: 22,
  stripe: 0.9,
  /** Over the roads' paint (1.7 px over the ground) */
  lift: 2.5,
} as const;
/** The way the kart came: so many points, one every so many px */
const PATH = { points: 22, step: 1.4, leap: 30 } as const;
const HUES = ["#ff5a5a", "#ff9f2e", "#ffdf3d", "#6fd63a", "#45b8ff", "#a86bff"];
const GOLD: BubbleColors = { rim: "#ffdf5e", light: "#fff8d0" };
const BLUE: BubbleColors = { rim: "#7ce6ff", light: "#e6fbff" };
const TAU = Math.PI * 2;

const clamp = (v: number, low = 0, high = 1) =>
  Math.min(high, Math.max(low, v));

/** The drawings: one set for every race (made with the first) */
let DRAWINGS: {
  cells: Texture[];
  gold: Texture;
  fire: Texture[];
  foam: Texture[];
  smoke: Texture[];
  spark: Texture;
  pink: Texture;
  bolt: Texture;
} | null = null;

function drawings() {
  DRAWINGS ??= {
    cells: Array.from({ length: CELLS.looks }, (_, i) =>
      bubbleTexture(BLUE, i)
    ),
    gold: bubbleTexture(GOLD),
    fire: FIRE_PUFFS.map((look, i) => puffTexture(4 + i * 3, look)),
    foam: [4, 7].map((k) =>
      puffTexture(k, { edge: "#5fcdf0", light: "#c9f6ff", curl: "#2f8fc0" })
    ),
    smoke: [0, 1].map((k) => puffTexture(k, SMOKE_PUFF)),
    spark: sparkTexture("#ffc23d"),
    pink: sparkTexture("#ff8ad0"),
    bolt: boltTexture(),
  };
  return DRAWINGS;
}

interface Aura {
  kind: AuraKind;
  root: Group;
  /** Turned and placed as the kart */
  kart: Group;
  step(seconds: number, pose: AuraPose): void;
  /** Taken by another kart: nothing left of the one before */
  reset?(): void;
}

export class Auras {
  private readonly worn = new Map<object, Aura>();
  private readonly idle: Aura[] = [];
  private readonly seen = new Set<object>();
  private readonly materials = new Map<Texture, SpriteMaterial>();
  private readonly shapes: BufferGeometry[] = [];
  private parts: {
    /** Flat colours by vertex, their ink with them */
    glow: MeshBasicMaterial;
    ribbon: MeshBasicMaterial;
    bands: BufferGeometry;
    streaks: BufferGeometry[];
  } | null = null;
  private readonly toEye = new Vector3();

  constructor(
    private readonly scene: Object3D,
    private readonly eye: () => { x: number; y: number; z: number } | null,
    /** Under the water: foam instead of fire */
    private readonly water = false
  ) {}

  /** The flat inked colours' material (the UFO's rings too) */
  get glow(): MeshBasicMaterial {
    return this.partsOf().glow;
  }

  /** The kart's aura this frame, until `end` finds it not shown again */
  show(kart: object, kind: AuraKind, now: number, pose: AuraPose) {
    let aura = this.worn.get(kart);
    if (aura && aura.kind !== kind) {
      this.putAway(kart, aura);
      aura = undefined;
    }
    if (!aura) {
      const at = this.idle.findIndex((one) => one.kind === kind);
      aura = at < 0 ? this.make(kind) : this.idle.splice(at, 1)[0];
      aura.reset?.();
      this.worn.set(kart, aura);
      this.scene.add(aura.root);
    }
    this.seen.add(kart);
    aura.kart.position.copy(pose.position);
    aura.kart.quaternion.copy(pose.quaternion);
    aura.kart.scale.setScalar(pose.size);
    aura.step(now / 1000, pose);
  }

  /** The frame done: the auras not shown in it are over */
  end() {
    for (const [kart, aura] of this.worn) {
      if (!this.seen.has(kart)) {
        this.putAway(kart, aura);
      }
    }
    this.seen.clear();
  }

  /** What the kart wears now */
  of(kart: object): AuraKind | null {
    return this.worn.get(kart)?.kind ?? null;
  }

  /** One of each drawing and material, ready before the first is used */
  samples(): (Sprite | Mesh)[] {
    const { cells, gold, fire, foam, smoke, spark, pink, bolt } = drawings();
    const { glow, bands } = this.partsOf();
    const ribbon = this.ribbonMesh();
    return [
      ...[
        ...cells,
        gold,
        ...(this.water ? foam : fire),
        ...smoke,
        spark,
        pink,
        bolt,
      ].map((map) => new Sprite(this.material(map))),
      new Mesh(bands, glow),
      ribbon,
    ];
  }

  /** (the drawings are every race's: kept) */
  dispose() {
    for (const aura of this.worn.values()) {
      aura.root.removeFromParent();
    }
    this.worn.clear();
    this.idle.length = 0;
    for (const material of this.materials.values()) {
      material.dispose();
    }
    this.materials.clear();
    this.parts?.glow.dispose();
    this.parts?.ribbon.dispose();
    this.parts = null;
    for (const shape of this.shapes) {
      shape.dispose();
    }
    this.shapes.length = 0;
  }

  private putAway(kart: object, aura: Aura) {
    aura.root.removeFromParent();
    this.worn.delete(kart);
    this.idle.push(aura);
  }

  private make(kind: AuraKind): Aura {
    const root = new Group();
    const kart = new Group();
    root.add(kart);
    const made = {
      shield: () => this.shield(root),
      elek: () => this.elek(root, kart),
      comet: () => this.comet(kart),
      rainbow: () => this.rainbow(root, kart),
    }[kind]();
    return { kind, root, kart, ...made };
  }

  private material(map: Texture): SpriteMaterial {
    let material = this.materials.get(map);
    if (!material) {
      material = inkMaterial(map);
      this.materials.set(map, material);
    }
    return material;
  }

  private partsOf() {
    if (!this.parts) {
      const bands = bandsShape();
      const streaks = ["#ffdf5e", "#fffdf0"].map(streakShape);
      this.shapes.push(bands, ...streaks);
      this.parts = {
        glow: new MeshBasicMaterial({ vertexColors: true, transparent: true }),
        ribbon: new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
        bands,
        streaks,
      };
    }
    return this.parts;
  }

  /** So many sprites, hidden; `put` shows the i-th (x right, y up, z behind: px) */
  private bits(parent: Object3D, count: number) {
    const all = Array.from({ length: count }, () => {
      const sprite = new Sprite(this.material(drawings().spark));
      sprite.renderOrder = ITEM_ORDER + 2;
      sprite.visible = false;
      parent.add(sprite);
      return sprite;
    });
    return (
      i: number,
      map: Texture,
      x: number,
      y: number,
      z: number,
      size: number
    ) => {
      const sprite = all[i];
      sprite.visible = size > 0.05;
      sprite.material = this.material(map);
      sprite.position.set(x, y, z);
      sprite.scale.setScalar(Math.max(size, 0.01));
    };
  }

  /**
   * A bubble round the kart, drawn between it and the camera (its near half over the
   * kart), as wide on the screen as round the kart
   */
  private bubble(root: Group, map: Texture) {
    const sprite = new Sprite(this.material(map));
    sprite.renderOrder = ITEM_ORDER + 1;
    root.add(sprite);
    return {
      sprite,
      place: (seconds: number, { position, quaternion, size }: AuraPose) => {
        const { radius, height, ahead } = BUBBLE;
        sprite.position
          .set(0, height * size, 0)
          .applyQuaternion(quaternion)
          .add(position);
        let share = 1;
        const eye = this.eye();
        if (eye) {
          const way = this.toEye.copy(eye).sub(sprite.position);
          const far = way.length();
          const step = Math.min(ahead * size, far / 2);
          sprite.position.addScaledVector(way, step / (far || 1));
          share = far ? (far - step) / far : 1;
        }
        const wobble = 0.022 * Math.sin(seconds * 7);
        const wide = radius * 2 * size * share;
        sprite.scale.set(wide * (1 + wobble), wide * (1 - wobble), 1);
      },
    };
  }

  private shield(root: Group) {
    const { cells } = drawings();
    const { sprite, place } = this.bubble(root, cells[0]);
    return {
      step: (seconds: number, pose: AuraPose) => {
        place(seconds, pose);
        const look = Math.floor(seconds * CELLS.rate) % CELLS.looks;
        sprite.material = this.material(cells[look]);
      },
    };
  }

  /** The bubble rolls: its bands over the kart, the air rushing by, sparks behind */
  private elek(root: Group, kart: Group) {
    const { gold, spark, bolt } = drawings();
    const { glow, bands, streaks } = this.partsOf();
    const { place } = this.bubble(root, gold);
    const roll = new Mesh(bands, glow);
    roll.renderOrder = ITEM_ORDER;
    roll.position.y = BUBBLE.height;
    kart.add(roll);
    const air = Array.from({ length: STREAKS }, (_, i) => {
      const streak = new Mesh(streaks[i % streaks.length], glow);
      streak.renderOrder = ITEM_ORDER;
      kart.add(streak);
      return streak;
    });
    const put = this.bits(kart, SPARKS);
    return {
      step: (seconds: number, pose: AuraPose) => {
        place(seconds * 3, pose);
        roll.rotation.x = (-seconds * 15) % TAU;
        air.forEach((streak, i) => {
          const q = seconds * 2.6 + (i / STREAKS) * 3.7;
          const u = q % 1;
          const k = (Math.floor(q) % 997) * 13 + i;
          // (on both sides, never over the road ahead)
          const side = i % 2 ? 0 : Math.PI;
          const angle = side + (scatter(k) - 0.5) * 1.3;
          const out = 6.4 * (0.95 + 0.5 * scatter(k + 5));
          const z = -20 + u * 28;
          streak.position.set(
            Math.cos(angle) * out,
            Math.max(0.5, 2.4 + Math.sin(angle) * out * 0.8),
            z
          );
          // (thinner as it passes the camera)
          const thin = clamp(1 - z / 11, 0.25, 1);
          streak.scale.set(thin, thin, 0.5 + Math.sin(u * Math.PI));
        });
        for (let i = 0; i < SPARKS; i++) {
          const q = seconds * 3 + i / SPARKS;
          const u = q % 1;
          const k = (Math.floor(q) % 997) * SPARKS + i;
          put(
            i,
            i % 4 ? spark : bolt,
            (scatter(k) - 0.5) * (7 + u * 9),
            0.6 + 18 * scatter(k + 2) * u * (1 - u),
            4 + u * 12,
            2.4 * (1 - u)
          );
        }
      },
    };
  }

  /** Balls of fire born ahead of the kart, running back round it */
  private comet(kart: Group) {
    const { fire, foam, smoke } = drawings();
    const hot = this.water ? foam : fire;
    const put = this.bits(kart, PUFFS);
    return {
      step: (seconds: number) => {
        for (let i = 0; i < PUFFS; i++) {
          const q = seconds * 2.1 + i / PUFFS;
          const u = q % 1;
          const k = (Math.floor(q) % 997) * PUFFS + i;
          const angle = i * 2.4;
          const out = 4.1 + 0.5 * u;
          put(
            i,
            u > 0.62 ? smoke[i % 2] : hot[i % 2],
            Math.cos(angle) * out,
            2.2 + Math.sin(angle) * out * 0.72,
            -5 + u * 11 + scatter(k),
            (3.6 - u) * swell(0.08 + u * 0.9)
          );
        }
      },
    };
  }

  /** Six colours and their ink, one shape: its points moved each frame */
  private ribbonMesh(): Mesh {
    const stripes = [INK, ...HUES, INK];
    const { points } = RIBBON;
    const shape = new BufferGeometry();
    const size = stripes.length * points * 2;
    const colors = new Float32Array(size * 3);
    const index: number[] = [];
    stripes.forEach((stripe, s) => {
      const tint = new Color(stripe);
      for (let i = 0; i < points * 2; i++) {
        tint.toArray(colors, (s * points * 2 + i) * 3);
      }
      for (let i = 0; i < points - 1; i++) {
        const a = (s * points + i) * 2;
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    });
    shape.setAttribute(
      "position",
      new BufferAttribute(new Float32Array(size * 3), 3)
    );
    shape.setAttribute("color", new BufferAttribute(colors, 3));
    shape.setIndex(index);
    this.shapes.push(shape);
    const mesh = new Mesh(shape, this.partsOf().ribbon);
    // (its points move: never culled by the sphere of its first shape)
    mesh.frustumCulled = false;
    return mesh;
  }

  /** The ribbon lies on the way the kart came: round the bends, over the hills */
  private rainbow(root: Group, kart: Group) {
    const { spark, pink } = drawings();
    const mesh = this.ribbonMesh();
    root.add(mesh);
    const at = mesh.geometry.getAttribute("position") as BufferAttribute;
    const path = new Path();
    const put = this.bits(kart, 7);
    const { points, start, length, stripe } = RIBBON;
    const edges = [-3.05, -2.7];
    for (let i = 1; i <= HUES.length; i++) {
      edges.push(-2.7 + i * stripe);
    }
    edges.push(3.05);
    const { middle, right, up } = path;
    return {
      reset: () => path.clear(),
      step: (seconds: number, pose: AuraPose) => {
        path.add(pose);
        for (let i = 0; i < points; i++) {
          const u = i / (points - 1);
          path.find((start + u * length) * pose.size);
          const wide = (1 - u * u * 0.75) * pose.size;
          const sway = Math.sin(u * 6 - seconds * 7) * u * 1.3 * pose.size;
          const lift =
            (RIBBON.lift +
              Math.sin(u * 9 - seconds * 11) * (0.2 + u * 0.9) +
              u * 1.4) *
            pose.size;
          for (let s = 0; s < edges.length - 1; s++) {
            for (let side = 0; side < 2; side++) {
              const x = edges[s + side] * wide + sway;
              at.setXYZ(
                (s * points + i) * 2 + side,
                middle.x + right.x * x + up.x * lift,
                middle.y + right.y * x + up.y * lift,
                middle.z + right.z * x + up.z * lift
              );
            }
          }
        }
        at.needsUpdate = true;
        for (let i = 0; i < 7; i++) {
          const u = (seconds * 1.3 + i / 7) % 1;
          put(
            i,
            i % 2 ? spark : pink,
            (scatter(i) - 0.5) * 8,
            1 + scatter(i + 4) * 4,
            2 + u * 11,
            2 * swell(u)
          );
        }
      },
    };
  }
}

/** The last stretch of a kart's way: where it was, its right, its up */
class Path {
  readonly middle = new Vector3();
  readonly right = new Vector3();
  readonly up = new Vector3();
  private readonly data = new Float32Array(PATH.points * 9);
  private readonly way = new Vector3();
  private readonly now = new Vector3();
  private head = 0;
  private count = 0;

  clear() {
    this.count = 0;
  }

  add({ position, quaternion }: AuraPose) {
    const { points, step, leap } = PATH;
    if (this.count > 0) {
      // (the newest point goes with the kart until a step from the one before)
      const before = this.count > 1 ? 1 : 0;
      const gone = this.at(before, this.now).distanceTo(position);
      if (gone > leap) {
        this.count = 0;
      } else if (this.count === 1 || gone > step) {
        this.head = (this.head + 1) % points;
        this.count = Math.min(points, this.count + 1);
      }
    }
    this.count = Math.max(1, this.count);
    const i = this.head * 9;
    position.toArray(this.data, i);
    this.way
      .set(1, 0, 0)
      .applyQuaternion(quaternion)
      .toArray(this.data, i + 3);
    this.way
      .set(0, 1, 0)
      .applyQuaternion(quaternion)
      .toArray(this.data, i + 6);
  }

  /** `middle`, `right`, `up`: this far back along the way (px), or its oldest end */
  find(far: number) {
    let left = far;
    for (let back = 0; back < this.count - 1; back++) {
      this.at(back, this.middle);
      this.at(back + 1, this.now);
      const length = this.middle.distanceTo(this.now);
      if (length >= left) {
        const share = length ? left / length : 0;
        this.middle.lerp(this.now, share);
        this.at(back, this.right, 3).lerp(
          this.at(back + 1, this.way, 3),
          share
        );
        this.at(back, this.up, 6).lerp(this.at(back + 1, this.way, 6), share);
        return;
      }
      left -= length;
    }
    const last = Math.max(0, this.count - 1);
    this.at(last, this.middle);
    this.at(last, this.right, 3);
    this.at(last, this.up, 6);
  }

  private at(back: number, out: Vector3, part = 0): Vector3 {
    const i = (this.head - back + PATH.points) % PATH.points;
    return out.fromArray(this.data, i * 9 + part);
  }
}

/** Three bands round the rolling bubble (about x), each in two arcs */
function bandsShape(): BufferGeometry {
  const radius = BUBBLE.radius * 0.93;
  return inked(
    [-0.62, 0, 0.62].flatMap((lean, i) =>
      [0, Math.PI].map((half) => ({
        shape: new TorusGeometry(
          Math.cos(lean) * radius,
          lean ? 0.22 : 0.12,
          6,
          16,
          1.5
        )
          .rotateY(Math.PI / 2)
          .rotateX(half + i * 0.5)
          .translate(Math.sin(lean) * radius, 0, 0),
        color: half ? "#ffc040" : lean ? "#ffdf5e" : "#fff8d0",
      }))
    ),
    0.12
  );
}

/** A stroke of speed: a long thin drop along z */
const streakShape = (color: string) =>
  inked(
    [
      {
        shape: new LatheGeometry(
          [
            [0, -0.5],
            [0.14, -0.3],
            [0.2, 0.2],
            [0.144, 3.15],
            [0.056, 5.6],
            [0, 7],
          ].map(([x, y]) => new Vector2(x, y)),
          6
        ).rotateX(Math.PI / 2),
        color,
      },
    ],
    0.09
  );
