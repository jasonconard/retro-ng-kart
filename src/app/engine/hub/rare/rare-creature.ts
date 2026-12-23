import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Euler,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
} from "three";
import { litByHub } from "../hub-light";
import type { Island } from "../island";
import { RareAnimal, RareSpot } from "./rare-animal";
import type { RareKind } from "./rare-table";

export const TAU = Math.PI * 2;
/** Un angle ramené entre -π et π */
export const turnTo = (from: number, to: number) => {
  const d = (((to - from) % TAU) + TAU) % TAU;
  return d > Math.PI ? d - TAU : d;
};

/** Un animal fait de quelques pièces d'une même matière, posé sur l'île */
export abstract class RareCreature extends RareAnimal {
  protected readonly root = new Group();
  protected readonly material: MeshBasicMaterial;
  /** Où il est autour de sa place (px de carte), sa hauteur sur le sol, son cap */
  protected x = 0;
  protected y = 0;
  protected heading = 0;
  /** Sa taille (son modèle × elle) */
  protected size = 1;

  /** `ghost` : translucide, d'autant (0..1) */
  constructor(
    kind: RareKind,
    island: Island,
    spots: readonly RareSpot[],
    ghost = 0
  ) {
    super(kind, island, spots);
    this.material = litByHub(
      new MeshBasicMaterial({
        vertexColors: true,
        side: DoubleSide,
        ...(ghost > 0 && {
          transparent: true,
          opacity: ghost,
          forceSinglePass: true,
        }),
      })
    );
    this.group.add(this.root);
  }

  protected piece(geometry: BufferGeometry, parent = this.root): Mesh {
    const mesh = new Mesh(geometry, this.material);
    parent.add(mesh);
    return mesh;
  }

  protected override get at() {
    const spot = this.spot;
    if (!spot || this.ground === null) {
      return null;
    }
    const x = spot[0] + this.x;
    const y = spot[1] + this.y;
    return { x, y, h: this.ground + this.root.position.z };
  }

  protected override settle() {
    this.x = this.y = 0;
    this.heading = (this.spot![2] * Math.PI) / 180 + Math.PI / 2;
    this.root.visible = true;
  }

  /** Posé où il est, `up` px au-dessus du sol, à cette taille */
  protected put(up: number, size: number) {
    const spot = this.spot!;
    const h = this.heightAt(spot[0] + this.x, spot[1] + this.y);
    this.root.position.set(this.x, -this.y, h - this.ground! + up);
    this.root.rotation.z = this.heading;
    this.root.scale.setScalar(Math.max(0.001, size * this.size));
  }

  /** Le kart vu de lui : son cap (rad, le nord vers +y), sa distance */
  protected toKart(): { angle: number; far: number } {
    const spot = this.spot!;
    const dx = this.kartX - spot[0] - this.x;
    const dy = -(this.kartY - spot[1] - this.y);
    return { angle: Math.atan2(dy, dx), far: Math.hypot(dx, dy) };
  }

  /** Il se tourne vers `angle`, d'autant de rad par seconde au plus */
  protected face(angle: number, dt: number, speed: number) {
    const gap = turnTo(this.heading, angle);
    this.heading += Math.max(-speed * dt, Math.min(speed * dt, gap));
  }

  /** Il avance dans son cap */
  protected walk(distance: number) {
    this.x += Math.cos(this.heading) * distance;
    this.y -= Math.sin(this.heading) * distance;
  }
}

// ---- La marionnette : tout ce qui bouge d'un animal, en un seul dessin ----

/** Ses pièces : leur modèle, combien d'exemplaires */
export type PuppetParts = Record<
  string,
  readonly [model: BufferGeometry, count: number]
>;

/**
 * Des pièces en plusieurs exemplaires (des pattes, des anneaux, des étincelles, des
 * champignons), chacun posé à sa place à chaque image, le tout en un seul dessin. Un
 * exemplaire qu'on ne pose pas ne se voit pas. (Aucune normale à tourner : l'île
 * éclaire les facettes depuis leur position, hub-light.ts.)
 */
export class Puppet {
  readonly mesh: Mesh;
  private readonly parts = new Map<
    string,
    { base: Float32Array; start: number; count: number }
  >();
  private readonly position: BufferAttribute;

  constructor(parts: PuppetParts, material: MeshBasicMaterial) {
    const entries = Object.entries(parts);
    let vertices = 0;
    for (const [name, [model, count]] of entries) {
      const base = model.getAttribute("position").array as Float32Array;
      this.parts.set(name, { base, start: vertices, count });
      vertices += (base.length / 3) * count;
    }
    const geometry = new BufferGeometry();
    for (const name of Object.keys(entries[0][1][0].attributes)) {
      const { itemSize } = entries[0][1][0].getAttribute(name);
      const all = new Float32Array(vertices * itemSize);
      let at = 0;
      for (const [, [model, count]] of entries) {
        const one = model.getAttribute(name).array;
        for (let k = 0; k < count; k++) {
          all.set(one, at);
          at += one.length;
        }
      }
      geometry.setAttribute(name, new BufferAttribute(all, itemSize));
    }
    for (const [, [model]] of entries) {
      model.dispose();
    }
    this.position = geometry.getAttribute("position") as BufferAttribute;
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
  }

  /** Une nouvelle image : plus rien de posé */
  begin() {
    (this.position.array as Float32Array).fill(0);
    this.position.needsUpdate = true;
  }

  set(name: string, k: number, matrix: Matrix4) {
    const part = this.parts.get(name);
    if (!part || k < 0 || k >= part.count) {
      return;
    }
    const { base } = part;
    const to = this.position.array as Float32Array;
    const m = matrix.elements;
    let at = (part.start + (k * base.length) / 3) * 3;
    for (let i = 0; i < base.length; i += 3) {
      const x = base[i];
      const y = base[i + 1];
      const z = base[i + 2];
      to[at++] = m[0] * x + m[4] * y + m[8] * z + m[12];
      to[at++] = m[1] * x + m[5] * y + m[9] * z + m[13];
      to[at++] = m[2] * x + m[6] * y + m[10] * z + m[14];
    }
  }
}

const UP = new Vector3(0, 0, 1);

/** Un animal rare et sa marionnette */
export abstract class PuppetCreature extends RareCreature {
  protected readonly puppet: Puppet;
  private readonly local = new Matrix4();
  private readonly angles = new Euler(0, 0, 0, "ZYX");
  private readonly quaternion = new Quaternion();
  private readonly from = new Vector3();
  private readonly along = new Vector3();
  private readonly sizes = new Vector3();

  constructor(
    kind: RareKind,
    island: Island,
    spots: readonly RareSpot[],
    parts: PuppetParts,
    ghost = 0
  ) {
    super(kind, island, spots, ghost);
    this.root.rotation.order = "ZYX";
    this.puppet = new Puppet(parts, this.material);
    this.group.add(this.puppet.mesh);
  }

  /** Une pièce tenue au corps : dans son repère (après `put`), tournée, à sa taille */
  protected limb(
    name: string,
    k: number,
    at: readonly [x: number, y: number, z: number],
    turn: readonly [x: number, y: number, z: number] = [0, 0, 0],
    size: number | readonly [x: number, y: number, z: number] = 1
  ) {
    this.compose(at, turn, size).premultiply(this.root.matrix);
    this.puppet.set(name, k, this.local);
  }

  /** Une pièce libre : autour de sa place (x à l'est, y au nord, z depuis son sol) */
  protected free(
    name: string,
    k: number,
    at: readonly [x: number, y: number, z: number],
    size: number,
    turn: readonly [x: number, y: number, z: number] = [0, 0, 0]
  ) {
    if (size > 0) {
      this.puppet.set(name, k, this.compose(at, turn, size));
    }
  }

  /** Une pièce debout (longue de `long` vers +z) tendue de `a` à `b` */
  protected bone(
    name: string,
    k: number,
    a: Vector3,
    b: Vector3,
    long: number,
    thick = 1
  ) {
    this.along.subVectors(b, a);
    const length = this.along.length();
    if (length > 1e-4 && thick > 0) {
      this.quaternion.setFromUnitVectors(UP, this.along.divideScalar(length));
      this.local.compose(
        a,
        this.quaternion,
        this.sizes.set(thick, thick, length / long)
      );
      this.puppet.set(name, k, this.local);
    }
  }

  protected override put(up: number, size: number) {
    super.put(up, size);
    this.root.updateMatrix();
  }

  private compose(
    at: readonly [number, number, number],
    turn: readonly [number, number, number],
    size: number | readonly [number, number, number]
  ): Matrix4 {
    this.angles.set(turn[0], turn[1], turn[2]);
    this.quaternion.setFromEuler(this.angles);
    if (typeof size === "number") {
      this.sizes.setScalar(size);
    } else {
      this.sizes.set(size[0], size[1], size[2]);
    }
    return this.local.compose(
      this.from.set(at[0], at[1], at[2]),
      this.quaternion,
      this.sizes
    );
  }
}

/** Entre 0 et 1, doux aux deux bouts */
export const ease = (t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

/** Un nombre entre 0 et 1, toujours le même pour `k` (rien n'est tiré au hasard) */
export const chance = (k: number): number => {
  const v = Math.sin(k * 127.1 + 11.7) * 43_758.5453;
  return v - Math.floor(v);
};
