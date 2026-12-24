import {
  BufferGeometry,
  Group,
  Material,
  Mesh,
  Object3D,
  Quaternion,
  Vector3,
} from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";

/**
 * Le corps du Colosse de givre : ses morceaux (assets/models/boss-colosse.glb, et -far de
 * loin), tenus ensemble par un squelette fait ici, qu'on articule (`angles`), qu'on
 * éparpille quand il s'écroule, qu'on rappelle un par un quand il se reconstruit. Rien
 * n'est créé après sa construction (colosse-view.spec.ts).
 */

/** Ses articulations : le morceau, son parent ; l'ordre est celui où il se relève */
const JOINTS = [
  ["shinL", "thighL"],
  ["shinR", "thighR"],
  ["thighL", "hips"],
  ["thighR", "hips"],
  ["hips", null],
  ["torso", "hips"],
  ["foreL", "armL"],
  ["armL", "torso"],
  ["shoulderL", "torso"],
  ["foreR", "armR"],
  ["armR", "torso"],
  ["shoulderR", "torso"],
  ["head", "torso"],
  ["plate", "torso"],
] as const;

export type JointName = (typeof JOINTS)[number][0];

/** Où il en est : ses angles (rad), sa hauteur (px) ; tout glisse vers `want` */
export const ANGLES = [
  "lean",
  "sway",
  "nod",
  "armL",
  "armR",
  "wideL",
  "wideR",
  "foreL",
  "foreR",
  "legL",
  "legR",
  "kneeL",
  "kneeR",
  "drop",
] as const;
export type AngleName = (typeof ANGLES)[number];
export type Pose = Record<AngleName, number>;

export const still = (): Pose =>
  Object.fromEntries(ANGLES.map((name) => [name, 0])) as Pose;

interface Piece {
  name: JointName;
  joint: Object3D;
  near: Mesh;
  far: Mesh;
  /** Là où il est quand tout change, là où il gît */
  from: { at: Vector3; turn: Quaternion };
  lie: { at: Vector3; turn: Quaternion };
  /** Il part, il revient, si longtemps après (part du temps) */
  after: number;
  /** À quelle hauteur il vole en revenant */
  arc: number;
}

const wrapTime = (t: number) => Math.min(1, Math.max(0, t));
const ease = (t: number) => t * t * (3 - 2 * t);

export class ColosseRig {
  readonly angles = still();
  readonly want = still();
  /** Son cœur, dans sa poitrine */
  readonly chest = new Object3D();
  /** Un bloc tenu au-dessus de sa tête */
  readonly grasp = new Object3D();
  readonly eyes: Mesh;
  private readonly body = new Group();
  private readonly pieces: Piece[] = [];
  private readonly joints = new Map<JointName, Object3D>();
  private readonly spot = new Vector3();
  private readonly turn = new Quaternion();
  private readonly size = new Vector3();
  private readonly axis = new Vector3();

  constructor(
    root: Group,
    near: GLTF,
    far: GLTF,
    cloth: Material,
    lit: Material
  ) {
    const part = (gltf: GLTF, name: string) =>
      gltf.scene.getObjectByName(name) as Mesh | undefined;
    const home = new Map<string, Vector3>();
    const place = (name: string) => {
      let at = home.get(name);
      if (!at) {
        at = part(near, "Colosse_" + name)?.position.clone() ?? new Vector3();
        home.set(name, at);
      }
      return at;
    };
    for (const [name] of JOINTS) {
      this.joints.set(name, new Object3D());
    }
    for (const [name, parent] of JOINTS) {
      const joint = this.joints.get(name)!;
      joint.position.copy(place(name));
      if (parent) {
        joint.position.sub(place(parent));
        this.joints.get(parent)!.add(joint);
      } else {
        this.body.add(joint);
      }
    }
    // (les pièces du modèle : haut en y, devant en z ; la carte : haut en z)
    this.body.rotation.order = "ZXY";
    this.body.rotation.x = Math.PI / 2;
    const torso = this.joints.get("torso")!;
    this.chest.position
      .copy(part(near, "Coeur")?.position ?? new Vector3(0, 72, 7))
      .sub(place("torso"));
    this.grasp.position.set(0, 84, 22);
    torso.add(this.chest, this.grasp);
    const mesh = (gltf: GLTF, name: string, material: Material) => {
      const one = new Mesh(
        part(gltf, name)?.geometry ?? new BufferGeometry(),
        material
      );
      one.frustumCulled = false;
      root.add(one);
      return one;
    };
    for (const [k, [name]] of JOINTS.entries()) {
      this.pieces.push({
        name,
        joint: this.joints.get(name)!,
        near: mesh(near, "Colosse_" + name, cloth),
        far: mesh(far, "Colosse_" + name, cloth),
        from: { at: new Vector3(), turn: new Quaternion() },
        lie: { at: new Vector3(), turn: new Quaternion() },
        after: (k / JOINTS.length) * 0.5,
        arc: 16 + ((k * 7) % 5) * 6,
      });
    }
    this.eyes = mesh(near, "Colosse_eyes", lit);
  }

  /** Ses angles glissent vers ceux voulus : `rate` par seconde */
  settle(dt: number, rate: number) {
    const k = 1 - Math.exp(-dt * rate);
    for (const name of ANGLES) {
      this.angles[name] += (this.want[name] - this.angles[name]) * k;
    }
  }

  /** Le squelette posé là, tourné vers `facing` */
  stand(x: number, y: number, ground: number, facing: number) {
    const { angles: a } = this;
    const joint = (name: JointName) => this.joints.get(name)!.rotation;
    this.body.position.set(x, -y, ground + a.drop);
    this.body.rotation.z = facing;
    joint("torso").set(a.lean, 0, a.sway);
    joint("head").set(a.nod, 0, -a.sway * 0.6);
    joint("armL").set(a.armL, 0, a.wideL);
    joint("armR").set(a.armR, 0, -a.wideR);
    joint("foreL").x = a.foreL;
    joint("foreR").x = a.foreR;
    joint("thighL").x = a.legL;
    joint("thighR").x = a.legR;
    joint("shinL").x = a.kneeL;
    joint("shinR").x = a.kneeR;
    this.body.updateMatrixWorld(true);
  }

  /** Tout debout : chaque morceau à son articulation */
  whole(far: boolean) {
    for (const piece of this.pieces) {
      piece.joint.matrixWorld.decompose(this.spot, this.turn, this.size);
      this.put(piece, this.spot, this.turn, far);
    }
    this.follow(true);
  }

  /** Il éclate : d'où partent ses morceaux, où ils iront (`way` : le cap de sa chute) */
  shatter(
    x: number,
    y: number,
    way: number,
    heightAt: (x: number, y: number) => number,
    random: () => number = Math.random
  ) {
    for (const [k, piece] of this.pieces.entries()) {
      piece.joint.matrixWorld.decompose(
        piece.from.at,
        piece.from.turn,
        this.size
      );
      // (en éventail devant et de côté ; son cœur, lui, roule derrière)
      const a = way + (((k * 0.618) % 1) - 0.5) * 3.7;
      const out = 14 + ((k * 0.382) % 1) * 38;
      const px = x + Math.sin(a) * out;
      const py = y + Math.cos(a) * out;
      piece.lie.at.set(px, -py, heightAt(px, py) + 7);
      this.axis
        .set(random() - 0.5, random() - 0.5, random() - 0.5)
        .normalize();
      piece.lie.turn
        .setFromAxisAngle(this.axis, 1.2 + random() * 1.6)
        .multiply(piece.from.turn);
    }
  }

  /** En train de s'écrouler (0..1), puis au sol */
  tumble(t: number, far: boolean) {
    for (const piece of this.pieces) {
      const own = wrapTime((t - piece.after * 0.35) / 0.8);
      this.spot.lerpVectors(piece.from.at, piece.lie.at, own);
      // (il tombe comme une pierre, et rebondit une fois)
      const high = piece.from.at.z - piece.lie.at.z;
      const fell = own < 0.7 ? (own / 0.7) ** 2 : 1;
      const hop = own > 0.7 ? Math.sin(((own - 0.7) / 0.3) * Math.PI) * 5 : 0;
      this.spot.z = piece.lie.at.z + high * (1 - fell) + hop;
      this.turn.slerpQuaternions(piece.from.turn, piece.lie.turn, own);
      this.put(piece, this.spot, this.turn, far);
    }
    this.follow(false);
  }

  /** Il se reconstruit (0..1) : les pieds d'abord, sa tête et sa cuirasse à la fin */
  gather(t: number, far: boolean, now: number) {
    for (const [k, piece] of this.pieces.entries()) {
      piece.joint.matrixWorld.decompose(this.spot, this.turn, this.size);
      const own = ease(wrapTime((t - piece.after) / 0.42));
      const shiver =
        own === 0 ? Math.sin(now / 24 + k * 2) * wrapTime(t * 4) * 0.8 : 0;
      this.spot.lerpVectors(piece.lie.at, this.spot, own);
      this.spot.z += Math.sin(own * Math.PI) * piece.arc + shiver;
      this.turn.slerpQuaternions(piece.lie.turn, this.turn, own);
      this.put(piece, this.spot, this.turn, far);
    }
    this.follow(t > 0.96);
  }

  private put(piece: Piece, at: Vector3, turn: Quaternion, far: boolean) {
    piece.near.visible = !far;
    piece.far.visible = far;
    const mesh = far ? piece.far : piece.near;
    mesh.position.copy(at);
    mesh.quaternion.copy(turn);
  }

  /** Ses yeux, sur sa tête ; éteints tant qu'il est en morceaux */
  private follow(open: boolean) {
    this.eyes.visible = open;
    const head = this.joints.get("head")!;
    head.matrixWorld.decompose(
      this.eyes.position,
      this.eyes.quaternion,
      this.size
    );
  }
}
