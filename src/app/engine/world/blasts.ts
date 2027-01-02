import {
  CustomBlending,
  Group,
  Object3D,
  OneMinusSrcAlphaFactor,
  Sprite,
  SpriteMaterial,
  SrcAlphaFactor,
  Texture,
  ZeroFactor,
} from "three";
import {
  PuffColors,
  WORD,
  puffTexture,
  sparkTexture,
  wordTexture,
} from "./item-art";

/** The fire's colours: a missile's, a rock's; the UFO's own (violet and green) */
export type BlastLook = "fire" | "ray";
export type BlastWord = "BOOM" | "KA-BOOM";

export interface Blast {
  /** Its word; none: a kart knocked out */
  word: BlastWord | null;
  look?: BlastLook;
  /** The cloud's radius (px) */
  size: number;
  /** How far it hits (px): the smoke running along the ground goes that far */
  reach: number;
}

/**
 * Where it goes off: its middle on the ground, the ground's two ways and its normal
 * (an anti-gravity section's surface; else flat), and the ground's height round it
 */
export interface BlastGround {
  x: number;
  y: number;
  z: number;
  along: { x: number; y: number; z: number };
  across: { x: number; y: number; z: number };
  up: { x: number; y: number; z: number };
  /** How much higher than its middle the ground is there (px along, px across) */
  rise(along: number, across: number): number;
}

const SMOKE: PuffColors = {
  edge: "#b9c6e0",
  light: "#fbf8f0",
  curl: "#8d95b8",
};
const LOOKS: Record<
  BlastLook,
  { warm: PuffColors; hot: PuffColors; spark: string }
> = {
  fire: {
    warm: { edge: "#ff9a2a", light: "#ffd85c", curl: "#e0601a" },
    hot: { edge: "#ff5a14", light: "#ff9a2a", curl: "#a8300c" },
    spark: "#ffc23d",
  },
  ray: {
    warm: { edge: "#b25cff", light: "#f0b8ff", curl: "#7a2bd0" },
    hot: { edge: "#6a35e0", light: "#a67bff", curl: "#3b1a94" },
    spark: "#8dffb0",
  },
};

/** How many at once (the oldest gives its place), and what each is made of */
const POOL = 4;
const DOME = 10;
const RING = 16;
const FIRE = 7;
const SPARKS = 6;
/** Times (ms): a short word's blast, KA-BOOM's; the ground's smoke, from its start */
const SHORT = 950;
const LONG = 1150;
const RING_START = 90;
const RING_LIFE = 950;
/** The ground's height followed by the running smoke, at most (px: a cliff's edge) */
const RING_RISE = 8;
/**
 * The running smoke near the camera (px): none at the first, whole from the second
 * (the player's kart, some 14 px ahead, stays in sight)
 */
const EYE_NEAR = [13, 30] as const;
/**
 * The cloud and its word, going off this near the camera (on the player's own kart):
 * this share of their size, this much higher (px): over the kart, not over the screen
 */
const CLOSE = { from: 16, to: 32, share: 0.34, lift: 7 } as const;
/** Drawn in this order: the smoke, the fire on it, the sparks, the word */
const ORDER = 30;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const eased = (t: number) => 1 - (1 - t) ** 3;
/** Past its size, then back to it */
const pop = (t: number) =>
  t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
/** Swelling then shrinking away, as the drift's smoke does */
const swell = (t: number) =>
  t <= 0 || t >= 1
    ? 0
    : t < 0.25
      ? 0.35 + t * 2.6
      : 1 - ((t - 0.25) / 0.75) ** 2;
const scatter = (k: number) => {
  const s = Math.sin(k * 127.1 + 11.7) * 43_758.5453;
  return s - Math.floor(s);
};

/** The drawings: one set for every race (made with the first) */
let DRAWINGS: {
  smoke: Texture[];
  looks: Record<
    BlastLook,
    { fire: Texture[]; spark: Texture; ka: Texture; boom: Texture }
  >;
} | null = null;

function drawings() {
  if (!DRAWINGS) {
    const look = (name: BlastLook) => {
      const { warm, hot, spark } = LOOKS[name];
      return {
        fire: [puffTexture(20, warm), puffTexture(23, hot)],
        spark: sparkTexture(spark),
        ka: wordTexture("KA-", spark, 0.14),
        boom: wordTexture("BOOM", spark, -0.08),
      };
    };
    DRAWINGS = {
      smoke: [0, 1, 2].map((k) => puffTexture(k, SMOKE)),
      looks: { fire: look("fire"), ray: look("ray") },
    };
  }
  return DRAWINGS;
}

interface Going {
  at: number;
  life: number;
  blast: Blast;
  /** Its cloud's radius and its height, seen from where the camera was */
  size: number;
  lift: number;
  group: Group;
  ground: BlastGround;
  dome: Sprite[];
  ring: Sprite[];
  /** The ground's height where each puff of the ring ends */
  rises: Float32Array;
  fire: Sprite[];
  sparks: Sprite[];
  ka: Sprite;
  boom: Sprite;
}

/**
 * The items' explosions, in the drift smoke's ink: clouds of fire opening in a cloud of
 * smoke, the word in it, and a ring of smoke running along the ground as far as the
 * explosion hits. A few kept and used again: nothing made as the race goes.
 */
export class Blasts {
  private readonly pool: Going[] = [];
  private readonly materials = new Map<Texture, SpriteMaterial>();

  constructor(
    private readonly scene: Object3D,
    /** Where it is seen from (the camera); null: not known */
    private readonly eye: () => {
      x: number;
      y: number;
      z: number;
    } | null = () => null
  ) {}

  /** One goes off */
  add(now: number, blast: Blast, ground: BlastGround) {
    const going = this.free();
    going.at = now;
    going.blast = blast;
    going.ground = ground;
    const eye = this.eye();
    const { x, y, z } = ground;
    const far = eye ? Math.hypot(x - eye.x, y - eye.y, z - eye.z) : Infinity;
    const near = 1 - clamp((far - CLOSE.from) / (CLOSE.to - CLOSE.from));
    going.size = blast.size * (1 - (1 - CLOSE.share) * near);
    going.lift = CLOSE.lift * near;
    going.life = blast.word === "KA-BOOM" ? LONG : SHORT;
    for (let i = 0; i < RING; i++) {
      const angle = (i / RING) * Math.PI * 2;
      const rise = ground.rise(
        Math.cos(angle) * blast.reach,
        Math.sin(angle) * blast.reach
      );
      going.rises[i] = Math.min(RING_RISE, Math.max(-RING_RISE, rise));
    }
    const look = drawings().looks[blast.look ?? "fire"];
    going.fire.forEach((puff, i) => {
      puff.material = this.material(look.fire[i % 2]);
    });
    for (const spark of going.sparks) {
      spark.material = this.material(look.spark);
    }
    going.ka.material = this.material(look.ka);
    going.boom.material = this.material(look.boom);
    this.scene.add(going.group);
    this.step(going, now);
  }

  update(now: number) {
    for (const going of this.pool) {
      if (going.group.parent) {
        this.step(going, now);
      }
    }
  }

  /** A pause over (`waited` ms) */
  shift(waited: number) {
    for (const going of this.pool) {
      going.at += waited;
    }
  }

  /** How many are going off */
  get count(): number {
    return this.pool.filter((going) => going.group.parent).length;
  }

  /** One sprite of each drawing, their programs and images ready before the first */
  samples(): Sprite[] {
    const { smoke, looks } = drawings();
    return [
      ...smoke,
      ...Object.values(looks).flatMap((look) => [
        ...look.fire,
        look.spark,
        look.ka,
        look.boom,
      ]),
    ].map((texture) => new Sprite(this.material(texture)));
  }

  /** (the drawings are every race's: kept) */
  dispose() {
    for (const going of this.pool) {
      going.group.removeFromParent();
    }
    this.pool.length = 0;
    for (const material of this.materials.values()) {
      material.dispose();
    }
    this.materials.clear();
  }

  private material(map: Texture): SpriteMaterial {
    let material = this.materials.get(map);
    if (!material) {
      material = new SpriteMaterial({
        map,
        transparent: true,
        depthWrite: false,
        fog: false,
        // (the usual blending, but no alpha left in the image: the ink outlines of
        // what is behind are not drawn over the smoke — render/outline.ts, as the water)
        blending: CustomBlending,
        blendSrc: SrcAlphaFactor,
        blendDst: OneMinusSrcAlphaFactor,
        blendSrcAlpha: ZeroFactor,
        blendDstAlpha: OneMinusSrcAlphaFactor,
      });
      this.materials.set(map, material);
    }
    return material;
  }

  private free(): Going {
    const idle = this.pool.find((going) => !going.group.parent);
    if (idle) {
      return idle;
    }
    if (this.pool.length >= POOL) {
      return this.pool.reduce((a, b) => (a.at <= b.at ? a : b));
    }
    const { smoke, looks } = drawings();
    const group = new Group();
    const sprites = (
      count: number,
      map: (i: number) => Texture,
      order: number
    ) =>
      Array.from({ length: count }, (_, i) => {
        const sprite = new Sprite(this.material(map(i)));
        sprite.renderOrder = ORDER + order;
        group.add(sprite);
        return sprite;
      });
    const puff = (i: number) => smoke[i % smoke.length];
    const ring = sprites(RING, puff, 0);
    for (const one of ring) {
      // (their foot on the ground, swelling up)
      one.center.set(0.5, 0.2);
    }
    const [ka] = sprites(1, () => looks.fire.ka, 3);
    const [boom] = sprites(1, () => looks.fire.boom, 3);
    const going: Going = {
      at: 0,
      life: 0,
      blast: { word: null, size: 1, reach: 1 },
      size: 1,
      lift: 0,
      ground: FLAT,
      group,
      dome: sprites(DOME, puff, 0),
      ring,
      rises: new Float32Array(RING),
      fire: sprites(FIRE, () => looks.fire.fire[0], 1),
      sparks: sprites(SPARKS, () => looks.fire.spark, 2),
      ka,
      boom,
    };
    this.pool.push(going);
    return going;
  }

  /** `sprite` there on the ground's own ways (px), `size` wide; 0: hidden */
  private put(
    { ground }: Going,
    sprite: Sprite,
    along: number,
    across: number,
    height: number,
    size: number,
    tall = size
  ) {
    sprite.visible = size > 0.05;
    if (!sprite.visible) {
      return;
    }
    const { along: a, across: b, up } = ground;
    sprite.position.set(
      ground.x + a.x * along + b.x * across + up.x * height,
      ground.y + a.y * along + b.y * across + up.y * height,
      ground.z + a.z * along + b.z * across + up.z * height
    );
    sprite.scale.set(size, tall, 1);
  }

  private step(going: Going, now: number) {
    const age = now - going.at;
    const { blast, life } = going;
    if (age > Math.max(life, RING_START + RING_LIFE)) {
      going.group.removeFromParent();
      return;
    }
    const { reach, word } = blast;
    const { size, lift } = going;
    const middle = size * 0.75 + lift;
    const eye = this.eye();
    going.dome.forEach((sprite, i) => {
      const t = clamp((age - 30 - scatter(i + 4) * 80) / life);
      const high = i >= DOME * 0.6;
      const angle =
        (i / (high ? DOME * 0.4 : DOME * 0.6)) * Math.PI * 2 + i * 0.3;
      const out = size * (0.35 + 0.6 * eased(t)) * (high ? 0.62 : 1);
      this.put(
        going,
        sprite,
        Math.cos(angle) * out,
        Math.sin(angle) * out,
        (high ? middle + size * 0.55 * eased(t) : middle * 0.75) +
          size * 0.2 * t,
        size * 1.28 * swell(t)
      );
    });
    going.fire.forEach((sprite, i) => {
      const t = clamp((age - scatter(i + 8) * 50) / (life * 0.72));
      const angle = (i / FIRE) * Math.PI * 2 + 0.5;
      const out = size * 0.42 * eased(t);
      this.put(
        going,
        sprite,
        Math.cos(angle) * out,
        Math.sin(angle) * out,
        middle + Math.sin(angle * 2) * size * 0.25 * eased(t) + size * 0.1 * t,
        size * 1.34 * swell(t)
      );
    });
    going.ring.forEach((sprite, i) => {
      const t = clamp((age - RING_START) / RING_LIFE);
      const angle = (i / RING) * Math.PI * 2;
      const share = 0.2 + 0.8 * eased(t);
      this.put(
        going,
        sprite,
        Math.cos(angle) * reach * share,
        Math.sin(angle) * reach * share,
        going.rises[i] * share,
        (6 + reach * (0.26 + 0.08 * scatter(i + 30))) * swell(t)
      );
      if (eye && sprite.visible) {
        const { x, y, z } = sprite.position;
        const far = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
        const k = clamp((far - EYE_NEAR[0]) / (EYE_NEAR[1] - EYE_NEAR[0]));
        sprite.visible = k > 0;
        sprite.scale.multiplyScalar(Math.max(k, 0.01));
      }
    });
    going.sparks.forEach((sprite, i) => {
      const t = clamp(age / 600);
      const angle = (i / SPARKS) * Math.PI * 2 + 0.2;
      const out = size * 1.5 * t;
      this.put(
        going,
        sprite,
        Math.cos(angle) * out,
        Math.sin(angle) * out,
        middle + size * (2.4 * t * (1 - t) + (i % 2) * 0.5 * t),
        t < 0.2 ? 0 : size * 0.4 * (1 - t)
      );
    });
    this.words(going, word, age, middle);
  }

  /**
   * The word in the cloud: BOOM; or KA- on its upper left, then BOOM under it (moved on
   * the screen, by their sprites' centres)
   */
  private words(
    going: Going,
    word: BlastWord | null,
    age: number,
    middle: number
  ) {
    const { size } = going;
    const out = clamp((going.life * 0.84 - age) / 150);
    const show = (
      sprite: Sprite,
      letter: number,
      start: number,
      dx: number,
      dy: number
    ) => {
      const wide = (WORD.width / WORD.letter) * letter * size;
      const shown = wide * pop((age - start) / 200) * out;
      sprite.center.set(
        0.5 - (dx * size) / wide,
        0.5 - (dy * size) / (wide / 2)
      );
      this.put(going, sprite, 0, 0, middle + size * 0.12, shown, shown / 2);
    };
    if (word === "KA-BOOM") {
      show(going.ka, 0.35, 50, -0.43, 0.3);
      show(going.boom, 0.49, 250, 0.05, -0.19);
    } else {
      going.ka.visible = false;
      show(going.boom, word ? 0.5 : 0, 50, 0, 0);
    }
  }
}

const FLAT: BlastGround = {
  x: 0,
  y: 0,
  z: 0,
  along: { x: 1, y: 0, z: 0 },
  across: { x: 0, y: 1, z: 0 },
  up: { x: 0, y: 0, z: 1 },
  rise: () => 0,
};
