import {
  BufferGeometry,
  CircleGeometry,
  DoubleSide,
  Group,
  Mesh,
  Object3D,
  MeshBasicMaterial,
  RingGeometry,
  Scene,
} from "three";
import { BossArena } from "./boss-catalog";
import type { Waiting } from "./boss-waiting";
import { HEAD_RADIUS } from "./kraken";

/**
 * The open bosses' arenas on the island, before their fight: a wide warning ring on
 * the sand round their middle and a dark swirl in it (the serpent's lair). Near the
 * ring (`reach`), the page offers the fight (hub.service.ts bossTrigger), the boss
 * standing there facing the kart (boss-waiting.ts). Two flat
 * meshes per arena, plain colours (no light), made when the boss unlocks.
 */

/** The ring's radius: this share of the arena's floor */
const RING_SHARE = 0.22;
const RING_COLOR = "#ff7a2a";
const LAIR_COLOR = "#6b3a1c";
const PUDDLE_COLOR = "#2f5a2a";

/** Un boss debout : vu d'ici (px), il provoque le kart à tant de px de son cercle */
const STAND_SEEN = 1800;
const TAUNT_FROM = 200;
/** Deux bonds (ms chacun, px de haut) toutes les tant de ms */
const TAUNT_EVERY = 2600;
const TAUNT_HOP = 380;
const HOP = 6;

/** The Kraken waiting: its foot under the sea (px) */
const LURKS = -14;

export class BossMarkers {
  readonly root = new Group();
  private lurker: Object3D | null = null;
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: MeshBasicMaterial[] = [];

  /** The kart this close to the arena's middle (px): its fight */
  static reach(arena: BossArena): number {
    return arena.door?.r ?? arena.radius * RING_SHARE;
  }

  /** The Kraken, far, at its arena's middle out at sea (its model shared: let go only) */
  lurk(model: Object3D, arena: BossArena) {
    model.rotation.x = Math.PI / 2;
    model.scale.setScalar(HEAD_RADIUS);
    // (half out of the water, facing the shore: glTF's front is map south)
    model.position.set(arena.x, -arena.y, LURKS);
    model.rotation.order = "ZXY";
    const { door } = arena;
    model.rotation.z = door
      ? Math.atan2(door.x - arena.x, door.y - arena.y)
      : 0;
    this.root.add(model);
    this.lurker = model;
  }

  /**
   * Un boss qui attend chez lui : le Titan de lave endormi dans son lac, DJ Néon au-dessus
   * de l'héliport (leurs modèles partagés eux aussi)
   */
  sleep(
    model: Object3D,
    arena: BossArena,
    at: { x: number; y: number; z: number }
  ) {
    const holder = new Group();
    holder.position.set(
      arena.x + at.x,
      -(arena.y + at.y),
      (arena.floor ?? 0) + at.z
    );
    model.rotation.x = Math.PI / 2;
    holder.add(model);
    this.root.add(holder);
    this.sleepers.push({ holder, z: holder.position.z });
  }

  private readonly sleepers: { holder: Group; z: number }[] = [];

  /** Un boss debout dans son arène : il se tourne vers le kart et le provoque */
  stand(waiting: Waiting, arena: BossArena, ground: number) {
    // (dans son cercle : celui d'appel, s'il est à part)
    const { x, y } = arena.door ?? arena;
    const holder = new Group();
    holder.position.set(x, -y, ground + (waiting.lift ?? 0));
    holder.add(waiting.model);
    holder.visible = false;
    this.root.add(holder);
    this.standing.push({
      ...waiting,
      holder,
      z: holder.position.z,
      id: arena.id,
      x,
      y,
      near: BossMarkers.reach(arena) + TAUNT_FROM,
    });
  }

  private readonly standing: (Waiting & {
    holder: Group;
    id: string;
    x: number;
    y: number;
    z: number;
    near: number;
  })[] = [];

  /** Le kart contre un boss debout : poussé dehors (px, le long du rayon), sinon null */
  push(x: number, y: number): { x: number; y: number } | null {
    for (const one of this.standing) {
      const dx = x - one.x;
      const dy = y - one.y;
      const far = Math.hypot(dx, dy);
      if (far < one.radius) {
        const k = far > 0.01 ? one.radius / far : 0;
        return k
          ? { x: one.x + dx * k, y: one.y + dy * k }
          : { x: one.x, y: one.y + one.radius };
      }
    }
    return null;
  }

  /** Ceux qui attendent debout : vus d'assez près, tournés vers le kart, sautillant */
  private taunt(now: number, fighting: boolean, x: number, y: number) {
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    for (const one of this.standing) {
      const far = Math.hypot(x - one.x, y - one.y);
      const { holder } = one;
      holder.visible = !fighting && far < STAND_SEEN;
      if (!holder.visible) {
        continue;
      }
      // (monde : y = -y carte ; son devant : -y)
      const want = Math.atan2(x - one.x, y - one.y);
      if (one.turner) {
        holder.rotation.z = one.turner.step(dt, holder.rotation.z, want);
      } else {
        one.mixer?.update(dt);
        const turn = want - holder.rotation.z;
        holder.rotation.z +=
          Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 4);
      }
      // (deux bonds, puis il attend ; de loin, il respire seulement ; un squelette a ses
      // propres gestes)
      const beat = (now % TAUNT_EVERY) / TAUNT_HOP;
      const hop =
        !one.mixer && far < one.near && beat < 2
          ? Math.abs(Math.sin(beat * Math.PI))
          : 0;
      const breath = one.mixer ? 0 : Math.sin(now / 520) * 0.015;
      holder.position.z =
        one.z + hop * HOP + (one.lift ? 4 * Math.sin(now / 700) : 0);
      holder.scale.set(1 - breath, 1 - breath, 1 + breath + hop * 0.05);
    }
  }

  private last = 0;

  /** It breathes with the sea (hidden during its fight) */
  render(now: number, fighting: boolean, x = 0, y = 0) {
    this.taunt(now, fighting, x, y);
    for (const { holder, z } of this.sleepers) {
      holder.visible = !fighting;
      holder.position.z = z + 2.5 * Math.sin(now / 1500);
    }
    if (this.lurker) {
      this.lurker.visible = !fighting;
      this.lurker.position.z = LURKS + 3 * Math.sin(now / 900);
    }
  }

  constructor(
    scene: Scene,
    arenas: readonly BossArena[],
    heightAt: (x: number, y: number) => number
  ) {
    const ring = new RingGeometry(0.88, 1, 40);
    const lair = new CircleGeometry(1, 24);
    const ringMaterial = new MeshBasicMaterial({
      color: RING_COLOR,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      side: DoubleSide,
    });
    const lairMaterial = new MeshBasicMaterial({
      color: LAIR_COLOR,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      side: DoubleSide,
    });
    const puddleMaterial = new MeshBasicMaterial({
      color: PUDDLE_COLOR,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: DoubleSide,
    });
    this.geometries.push(ring, lair);
    this.materials.push(ringMaterial, lairMaterial, puddleMaterial);
    for (const arena of arenas) {
      const r = BossMarkers.reach(arena);
      // (called from elsewhere: the Kraken's, from the end of its pier)
      const at = arena.door ?? arena;
      const z = (arena.door?.h ?? heightAt(at.x, at.y)) + 0.6;
      // (Bourbeux's puddles, before his fight)
      for (const puddle of arena.puddles ?? []) {
        const pool = new Mesh(lair, puddleMaterial);
        pool.scale.setScalar(puddle.r);
        pool.position.set(
          puddle.x,
          -puddle.y,
          heightAt(puddle.x, puddle.y) + 0.5
        );
        pool.renderOrder = 1;
        this.root.add(pool);
      }
      const outer = new Mesh(ring, ringMaterial);
      outer.scale.setScalar(r);
      const inner = new Mesh(lair, lairMaterial);
      inner.scale.setScalar(r * 0.55);
      for (const mesh of [outer, inner]) {
        // (world: y = -map y)
        mesh.position.set(at.x, -at.y, z);
        mesh.renderOrder = 2;
        this.root.add(mesh);
      }
    }
    scene.add(this.root);
  }

  dispose() {
    this.root.removeFromParent();
    this.lurker?.removeFromParent();
    for (const { holder } of [...this.sleepers, ...this.standing]) {
      holder.removeFromParent();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    for (const material of this.materials) {
      material.dispose();
    }
  }
}
