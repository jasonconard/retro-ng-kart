/**
 * The drift's effects, painted like the configurator's (design/vehicles/index.html):
 * smoke puffs drawn as an ink painting (flat colours, a dark ink outline, a curl
 * of wind), then, as the mini-turbo heats up, blue and orange flames behind the rear
 * wheels and sparks flying off them.
 *
 * The puffs and sparks are sprites from small pools, in the scene (left behind
 * where the kart drifted); the flames are planes on the vehicle (Kart3d). `up` is
 * the scene's up (the island: z; the garage: y).
 */
import {
  CanvasTexture,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  Texture,
  Vector3,
} from "three";

const INK = "#2b2540";

function inkTex(
  w: number,
  h: number,
  draw: (x: CanvasRenderingContext2D) => void
) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  draw(cv.getContext("2d"));
  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** A cloud of five discs, inked, lit from the top left, a curl of wind in it */
function puffTex(k: number) {
  return inkTex(128, 128, (x) => {
    const j = (i: number) => Math.sin(k * 12.9 + i * 78.2) * 6;
    const C = [
      [64, 76, 30],
      [38, 74, 21],
      [90, 74, 21],
      [54, 50, 22],
      [80, 52, 19],
    ].map(([a, b, r], i) => [a + j(i), b + j(i + 5) * 0.6, r + j(i + 9) * 0.3]);
    const disc = (cx: number, cy: number, r: number) => {
      x.beginPath();
      x.arc(cx, cy, Math.max(1, r), 0, Math.PI * 2);
      x.fill();
    };
    x.fillStyle = INK;
    C.forEach(([a, b, r]) => disc(a, b, r + 4));
    x.fillStyle = "#b9c6e0";
    C.forEach(([a, b, r]) => disc(a, b, r));
    x.fillStyle = "#fbf8f0";
    C.forEach(([a, b, r]) => disc(a - 3, b - 4, r - 4));
    x.strokeStyle = "#8d95b8";
    x.lineWidth = 3;
    x.lineCap = "round";
    x.beginPath();
    for (let t = 0; t < 3 * Math.PI; t += 0.2) {
      const r = 2 + t * 3;
      const px = 62 + Math.cos(t + k * 2) * r;
      const py = 64 + Math.sin(t + k * 2) * r * 0.8;
      if (t) {
        x.lineTo(px, py);
      } else {
        x.moveTo(px, py);
      }
    }
    x.stroke();
  });
}

/** Three licks of fire from a round base (left) trailing to the right */
function flameTex(outer: string, mid: string) {
  return inkTex(128, 64, (x) => {
    const licks = [
      [112, -9, 17],
      [92, 11, 13],
      [72, -19, 9],
    ];
    const lick = ([len, dy, r]: number[], k: number, grow: number) => {
      const bx = 18;
      const by = 32;
      const L = len * k;
      const R = Math.max(1.5, r * k + grow);
      x.beginPath();
      x.moveTo(bx, by - R);
      x.bezierCurveTo(
        bx + L * 0.35,
        by - R * 1.25 + dy * 0.3,
        bx + L * 0.7,
        by + dy - R * 0.4,
        bx + L,
        by + dy
      );
      x.bezierCurveTo(
        bx + L * 0.7,
        by + dy + R * 0.5,
        bx + L * 0.35,
        by + R * 1.2 + dy * 0.3,
        bx,
        by + R
      );
      x.arc(bx, by, R, Math.PI / 2, (Math.PI * 3) / 2);
      x.fill();
    };
    for (const [col, k, grow] of [
      [INK, 1.05, 4],
      [outer, 1, 0],
      [mid, 0.68, -3],
      ["#ffffff", 0.38, -6],
    ] as const) {
      x.fillStyle = col;
      licks.forEach((l) => lick(l, k, grow));
    }
  });
}

function sparkTex(col: string) {
  return inkTex(32, 32, (x) => {
    const star = (r: number) => {
      x.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const q = i % 2 ? r * 0.35 : r;
        if (i) {
          x.lineTo(16 + Math.cos(a) * q, 16 + Math.sin(a) * q);
        } else {
          x.moveTo(16 + q, 16);
        }
      }
      x.fill();
    };
    x.fillStyle = INK;
    star(15);
    x.fillStyle = col;
    star(12);
    x.fillStyle = "#ffffff";
    star(5);
  });
}

let TEX: {
  puffs: Texture[];
  /** By fire level (1 blue, 2 orange; 0: the blue one) */
  flames: Texture[];
  sparks: Texture[];
  /** Les étoiles de la peinture « Météorite », semées dans les sauts */
  stars: Texture[];
} | null = null;

function textures() {
  if (!TEX) {
    const blue = {
      flame: flameTex("#2f7bff", "#7fd8ff"),
      spark: sparkTex("#59b8ff"),
    };
    const red = {
      flame: flameTex("#ff5a14", "#ffc23d"),
      spark: sparkTex("#ff9a2a"),
    };
    TEX = {
      puffs: [0, 1, 2].map(puffTex),
      flames: [blue.flame, blue.flame, red.flame],
      sparks: [blue.spark, blue.spark, red.spark],
      stars: ["#c9a2ff", "#ff8fd8", "#7cc4ff", "#ffd35c"].map(sparkTex),
    };
  }
  return TEX;
}

/**
 * The drift flames of one rear wheel: two crossed planes (seen from the side and
 * from above), the base at the wheel, the licks trailing back and a little up. In
 * the vehicle's space (y up, front +z).
 */
export function driftFlame(): Group {
  const g = new Group();
  const mat = new MeshBasicMaterial({
    map: textures().flames[1],
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  });
  const plane = () =>
    new PlaneGeometry(1, 0.5).translate(0.5, 0, 0).rotateY(Math.PI / 2);
  const fire = new Group();
  fire.add(new Mesh(plane(), mat), new Mesh(plane().rotateZ(Math.PI / 2), mat));
  fire.position.y = 0.09;
  fire.rotation.x = 0.28;
  g.add(fire);
  g.userData["mat"] = mat;
  g.visible = false;
  return g;
}

/** Shows a wheel's drift flame at this fire level (0: none), flickering */
export function setDriftFlame(g: Group, fire: number, time: number, i: number) {
  g.visible = fire > 0;
  if (!g.visible) {
    return;
  }
  (g.userData["mat"] as MeshBasicMaterial).map = textures().flames[fire];
  const k =
    (0.8 + Math.sin(time * 38 + i * 2.1) * 0.12 + Math.random() * 0.12) *
    (fire === 2 ? 1.3 : 1);
  g.children[0].scale.set(
    0.42 * k,
    0.42 * k,
    0.5 * k * (0.9 + Math.random() * 0.2)
  );
}

interface Particle {
  sprite: Sprite;
  life: number;
  max: number;
  v: Vector3;
  size: number;
}

/** The puffs and sparks of every drifting kart of a scene (pools, no new object a frame) */
export class DriftFx {
  readonly group = new Group();
  /** La nuit de la scène (0 … 1) : ce qui brille sur une carrosserie s'y allume */
  night = 0;
  private readonly puffs: Particle[];
  private readonly sparks: Particle[];

  constructor(
    parent: Object3D,
    /** The scene's up (gravity for the sparks, the puffs rising) */
    readonly up: Vector3
  ) {
    const tex = textures();
    const pool = (n: number, map: (i: number) => Texture) =>
      Array.from({ length: n }, (_, i) => {
        const sprite = new Sprite(
          new SpriteMaterial({
            map: map(i),
            transparent: true,
            depthWrite: false,
            fog: false,
          })
        );
        sprite.visible = false;
        this.group.add(sprite);
        return { sprite, life: 0, max: 1, v: new Vector3(), size: 0.5 };
      });
    this.puffs = pool(64, (i) => tex.puffs[i % 3]);
    for (const p of this.puffs) {
      // (their foot on the ground, swelling up)
      p.sprite.center.set(0.5, 0.18);
    }
    this.sparks = pool(48, () => tex.sparks[1]);
    parent.add(this.group);
  }

  /** A smoke puff at `at` (world) moving at `v` (world units/s) */
  puff(at: Vector3, v: Vector3, life: number, size: number) {
    this.spawn(this.puffs, at, v, life, size);
  }

  /** A spark of this fire level */
  spark(at: Vector3, v: Vector3, life: number, size: number, fire: number) {
    const p = this.spawn(this.sparks, at, v, life, size);
    p.sprite.material.map = textures().sparks[fire];
  }

  /** Une étoile, la `k`-ième : sa couleur */
  star(at: Vector3, v: Vector3, life: number, size: number, k: number) {
    const { stars } = textures();
    const p = this.spawn(this.sparks, at, v, life, size);
    p.sprite.material.map = stars[k % stars.length];
  }

  /** One frame: the puffs swell then shrink away; the sparks fly and fall */
  update(dt: number, scale = 1) {
    for (const p of this.puffs) {
      if (!p.sprite.visible) {
        continue;
      }
      p.life += dt;
      const t = p.life / p.max;
      if (t >= 1) {
        p.sprite.visible = false;
        continue;
      }
      p.sprite.position.addScaledVector(p.v, dt);
      p.v.multiplyScalar(1 - dt * 1.5);
      const s =
        p.size * (t < 0.25 ? 0.5 + t * 2 : 1 - ((t - 0.25) / 0.75) ** 2 * 0.95);
      p.sprite.scale.set(s, s, 1);
    }
    for (const p of this.sparks) {
      if (!p.sprite.visible) {
        continue;
      }
      p.life += dt;
      if (p.life >= p.max) {
        p.sprite.visible = false;
        continue;
      }
      p.v.addScaledVector(this.up, -6 * scale * dt);
      p.sprite.position.addScaledVector(p.v, dt);
      const s = p.size * (1 - p.life / p.max);
      p.sprite.scale.set(s, s, 1);
    }
  }

  dispose() {
    this.group.removeFromParent();
    for (const p of [...this.puffs, ...this.sparks]) {
      p.sprite.material.dispose();
    }
  }

  private spawn(
    list: Particle[],
    at: Vector3,
    v: Vector3,
    life: number,
    size: number
  ) {
    const p = list.find((q) => !q.sprite.visible) ?? list[0];
    p.sprite.visible = true;
    p.sprite.position.copy(at);
    p.sprite.scale.set(0.01, 0.01, 1);
    p.life = 0;
    p.max = life;
    p.size = size;
    p.v.copy(v);
    return p;
  }
}
