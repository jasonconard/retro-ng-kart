import {
  BufferGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
} from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  BLADES,
  BODY_HALF,
  HEADER_FROM,
  HEADER_HALF,
  Moissonneuse,
  MOISSONNEUSE_TALL,
  NOSE,
  TAIL,
} from "./moissonneuse";

/**
 * Le corps de la Moissonneuse : ses pièces rigides (assets/models/boss-moissonneuse.glb, et
 * -far de loin), chacune à son articulation. Le repère est celui du modèle (devant +Z, haut
 * +Y) ; `root` le couche dans celui de l'île (haut en z). Ses roues restent au sol, le reste
 * se cabre, tremble, penche sur elles (`hull`).
 */

/** La caméra d'aussi près d'elle (px) : comme dedans */
const VIEW_ROOM = 8;
/** Sa barre se relève et ses dents dépassent : plus de marge devant et de côté (px) */
const HEADER_ROOM = 24;

/** Ses rangs de lames (Lames0 à Lames2) */
const RANKS = 3;
/** Ce qui brille : ni ombre ni nuit dessus */
const LIT = new Set(["Moteur", "Oeil_d", "Oeil_g"]);
/** Ce que porte sa barre (elle bouge avec) */
const ON_HEADER = ["Barre", "Rabatteur", "Lames0", "Lames1", "Lames2"];
const ON_HULL = [
  "Corps",
  "Capot",
  "Moteur",
  "Ventilateur",
  "Vis",
  "Oeil_d",
  "Oeil_g",
  "Pupille_d",
  "Pupille_g",
  "Visiere_d",
  "Visiere_g",
];
/** Ses roues : le rayon dit de combien elles tournent */
const WHEELS = [
  ["Roue_avant", 18],
  ["Roue_arriere", 11],
] as const;

interface Piece {
  joint: Group;
  near: Mesh;
  far: Mesh;
}

/** Sa posture : lissée d'une image à l'autre */
interface Stance {
  /** Le nez vers le bas, penchée sur le côté, plus haut (px) */
  pitch: number;
  bank: number;
  lift: number;
  /** Sa barre relevée ; sa vis dressée ; ses paupières tombées (0 : en colère … 1) */
  jaw: number;
  tail: number;
  lids: number;
}

const calm = (): Stance => ({
  pitch: 0,
  bank: 0,
  lift: 0,
  jaw: 0,
  tail: 0,
  lids: 0,
});
const STANCE_KEYS = Object.keys(calm()) as (keyof Stance)[];

export class MoissonneuseRig {
  readonly root = new Group();
  private readonly hull = new Group();
  private readonly header = new Group();
  private readonly pieces = new Map<string, Piece>();
  private readonly wheels: { piece: Piece; radius: number }[] = [];
  private readonly now = calm();
  private readonly want = calm();
  private spun = 0;
  private fan = 0;
  private distant: boolean | null = null;

  constructor(
    parent: Group,
    near: GLTF,
    far: GLTF,
    private readonly cloth: MeshToonMaterial,
    private readonly lit: MeshBasicMaterial
  ) {
    // (« YXZ » et la mise debout : le cap autour de la verticale de l'île)
    const upright = new Group();
    upright.rotation.x = Math.PI / 2;
    this.root.add(upright);
    upright.add(this.hull);
    this.hull.add(this.header);
    for (const name of ON_HULL) {
      this.piece(name, near, far, this.hull);
    }
    // (sa barre pivote sur son attache : les pièces qu'elle porte, dans son repère)
    const hinge = near.scene.getObjectByName("Barre")?.position;
    if (hinge) {
      this.header.position.copy(hinge);
    }
    for (const name of ON_HEADER) {
      const { joint } = this.piece(name, near, far, this.header);
      joint.position.sub(this.header.position);
    }
    for (const [name, radius] of WHEELS) {
      for (const side of [1, -1]) {
        const piece = this.piece(name, near, far, upright);
        piece.joint.position.x *= side;
        this.wheels.push({ piece, radius });
      }
    }
    parent.add(this.root);
    this.show(false);
  }

  private piece(name: string, near: GLTF, far: GLTF, parent: Group): Piece {
    const model = (gltf: GLTF) =>
      gltf.scene.getObjectByName(name) as Mesh | undefined;
    const joint = new Group();
    const from = model(near);
    if (from) {
      joint.position.copy(from.position);
    }
    const mesh = (gltf: GLTF) => {
      const one = new Mesh(
        model(gltf)?.geometry ?? new BufferGeometry(),
        LIT.has(name) ? this.lit : this.cloth
      );
      one.name = name;
      joint.add(one);
      return one;
    };
    const piece = { joint, near: mesh(near), far: mesh(far) };
    parent.add(joint);
    this.pieces.set(name, piece);
    return piece;
  }

  private joint(name: string): Group {
    return (this.pieces.get(name) as Piece).joint;
  }

  private show(far: boolean) {
    if (this.distant === far) {
      return;
    }
    this.distant = far;
    this.root.traverse((child) => {
      const [near, distant] = child.children;
      if (near instanceof Mesh && distant instanceof Mesh) {
        near.visible = !far;
        distant.visible = far;
      }
    });
  }

  /**
   * La caméra (dans son repère : devant, de côté ; en px au-dessus du sol) est en elle,
   * derrière un kart collé à sa barre : la barre, ou tout le corps, ne cache plus la vue
   */
  clearView(ahead: number, side: number, up: number) {
    const beside = Math.abs(side);
    const low = up < MOISSONNEUSE_TALL && ahead > TAIL - VIEW_ROOM;
    const inBody = low && ahead < HEADER_FROM && beside < BODY_HALF + VIEW_ROOM;
    const inHeader =
      low &&
      ahead >= HEADER_FROM - VIEW_ROOM &&
      ahead < NOSE + HEADER_ROOM &&
      beside < HEADER_HALF + HEADER_ROOM;
    this.root.visible = !inBody;
    this.header.visible = !inHeader;
  }

  render(
    foe: Moissonneuse,
    now: number,
    dt: number,
    ground: number,
    far: boolean
  ) {
    this.show(far);
    const rate = this.pose(foe, now);
    const k = 1 - Math.exp(-rate * dt);
    for (const key of STANCE_KEYS) {
      this.now[key] += (this.want[key] - this.now[key]) * k;
    }
    const { pitch, bank, lift, jaw, tail, lids } = this.now;
    const dead = foe.state === "dead";
    const t = dead ? foe.progress(now) : 0;
    this.root.position.set(foe.x, -foe.y, ground);
    this.root.rotation.z = foe.facing;
    // (son moteur la secoue ; touchée, elle sursaute)
    const hurt = Math.exp(-Math.max(0, now - foe.hurtAt) / 170);
    const shake = this.shake(foe) * (dead ? 1 - t : 1);
    this.hull.position.y = lift + shake * Math.sin(now / 17) + 3.4 * hurt;
    this.hull.position.x = shake * 0.7 * Math.sin(now / 23);
    this.hull.rotation.set(
      pitch - 0.09 * hurt + shake * 0.007 * Math.sin(now / 29),
      0,
      bank
    );
    this.header.rotation.x = -jaw + shake * 0.012 * Math.sin(now / 13);
    this.joint("Vis").rotation.x = -tail;
    this.joint("Capot").rotation.x = 1.95 * bounce(foe.hood(now));
    this.eyes(foe, now, lids);
    this.turn(foe, now, dt);
    // (trois rangs de lames pour deux chocs : le premier en emporte deux)
    const lost = Math.ceil((foe.bladesLost * RANKS) / BLADES);
    for (let rank = 0; rank < RANKS; rank++) {
      this.joint(`Lames${rank}`).visible = rank >= lost;
    }
  }

  /** Ce qu'elle fait dit sa posture ; rend à quelle vitesse elle la prend */
  private pose(foe: Moissonneuse, now: number): number {
    const { want } = this;
    Object.assign(want, CALM);
    const t = foe.progress(now);
    switch (foe.state) {
      case "load":
      case "spit": {
        // (sa vis se dresse, elle s'assoit ; puis elle crache)
        const spitting = foe.state === "spit";
        want.pitch = spitting ? 0.05 : -0.07;
        want.tail = spitting ? 0.1 : 0.75;
        want.jaw = 0.12;
        return spitting ? 22 : 7;
      }
      case "roll": {
        want.pitch = t > 0.8 ? -0.13 : 0.03;
        want.tail = -0.42;
        return t > 0.8 ? 22 : 7;
      }
      case "aim": {
        // (tête basse, comme un taureau, elle racle le sol de sa barre)
        want.pitch = 0.075 + 0.04 * t;
        want.jaw = -0.03 + 0.05 * Math.sin(now / 90) * t;
        want.tail = 0.35;
        return 9;
      }
      case "charge": {
        want.pitch = -0.045;
        want.jaw = 0.06;
        want.lift = 1.4 * Math.abs(Math.sin(foe.walked / 34));
        want.bank = 0.03 * Math.sin(foe.walked / 47);
        want.tail = 0.5;
        return 16;
      }
      case "brake": {
        want.pitch = t < 0.5 ? 0.13 : 0;
        want.tail = -0.1;
        return 12;
      }
      case "jammed": {
        // (le nez dans le roc, elle se secoue pour s'en sortir)
        want.pitch = 0.1;
        want.bank = 0.07 * Math.sin(now / 105) * share(t * 3 - 0.8);
        want.jaw = -0.05;
        want.lids = 0.4;
        return 13;
      }
      case "stalled": {
        want.pitch = 0.09;
        want.jaw = -0.1;
        want.tail = -0.3;
        want.lids = 0.75 + 0.1 * Math.sin(now / 240);
        return 8;
      }
      case "restart": {
        want.pitch = -0.05 * Math.sin(t * Math.PI);
        want.jaw = 0.1;
        return 7;
      }
      case "phase": {
        // (elle se cabre et rugit)
        const roar = Math.sin(share(t * 1.15) * Math.PI);
        want.pitch = -0.24 * roar;
        want.lift = 6 * roar;
        want.jaw = 0.5 * roar;
        want.tail = 0.6 * roar;
        return 10;
      }
      case "dead": {
        want.pitch = 0.1;
        want.bank = 0.13;
        want.lift = -5;
        want.jaw = -0.12;
        want.tail = -0.5;
        want.lids = 1;
        return 3;
      }
      default: {
        want.lift = 0.5 * Math.sin(now / 300);
        return 6;
      }
    }
  }

  /** De combien son moteur la secoue (px) */
  private shake(foe: Moissonneuse): number {
    switch (foe.state) {
      case "stalled": {
        return 0.12;
      }
      case "aim":
      case "phase": {
        return 0.9;
      }
      case "charge":
      case "restart":
      case "dead": {
        return 0.6;
      }
      default: {
        return foe.strong ? 0.5 : 0.28;
      }
    }
  }

  /** Ses yeux : la visière tombe, la pupille suit ce qu'elle fait ; éteints, à la fin */
  private eyes(foe: Moissonneuse, now: number, lids: number) {
    const open = foe.state === "dead" ? 1 - share(foe.progress(now) * 1.6) : 1;
    const look = Math.sin(now / 900) * 0.7;
    for (const [end, side] of [
      ["d", -1],
      ["g", 1],
    ] as const) {
      // (en colère : la visière penche vers le nez)
      this.joint(`Visiere_${end}`).rotation.z = side * (0.2 - 0.62 * lids);
      const eye = this.joint(`Oeil_${end}`);
      eye.scale.set(1, Math.max(0.05, open * (1 - 0.45 * lids)), 1);
      const pupil = this.joint(`Pupille_${end}`);
      pupil.scale.setScalar(foe.state === "aim" ? 0.7 : 1);
      pupil.position.x = eye.position.x + look;
      pupil.visible = open > 0.3;
    }
  }

  /** Ce qui tourne : ses roues, son rabatteur, son ventilateur */
  private turn(foe: Moissonneuse, now: number, dt: number) {
    for (const { piece, radius } of this.wheels) {
      piece.joint.rotation.x = foe.walked / radius;
    }
    const spin =
      foe.state === "stalled" || foe.state === "dead"
        ? 0
        : foe.state === "jammed"
          ? 1.4 * Math.max(0, Math.sin(now / 90))
          : foe.state === "aim"
            ? 4 + 15 * foe.progress(now)
            : foe.state === "charge"
              ? 21
              : 3.4;
    this.spun = (this.spun + spin * dt) % (Math.PI * 2);
    this.joint("Rabatteur").rotation.x = this.spun;
    this.fan = (this.fan + 11 * dt) % (Math.PI * 2);
    this.joint("Ventilateur").rotation.z = this.fan;
  }

  /** La hauteur d'une pièce au-dessus du sol (les essais, l'étiquette) */
  height(name: string): number {
    return this.joint(name).position.y;
  }
}

const CALM = calm();
const share = (t: number) => MathUtils.clamp(t, 0, 1);
/** Il s'ouvre d'un coup, et rebondit */
const bounce = (t: number) =>
  t <= 0 ? 0 : t >= 1 ? 1 : 1 - (1 - t) ** 2 * Math.cos(t * 7);
