import {
  BufferGeometry,
  CircleGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  Scene,
} from "three";
import { BossArena } from "./boss-catalog";

/**
 * The open bosses' arenas on the island, before their fight: a wide warning ring on
 * the sand round their middle and a dark swirl in it (the serpent's lair). Driving
 * into the ring (`reach`) calls the fight (hub.service.ts bossTrigger). Two flat
 * meshes per arena, plain colours (no light), made when the boss unlocks.
 */

/** The ring's radius: this share of the arena's floor */
const RING_SHARE = 0.22;
const RING_COLOR = "#ff7a2a";
const LAIR_COLOR = "#6b3a1c";
const PUDDLE_COLOR = "#2f5a2a";

export class BossMarkers {
  readonly root = new Group();
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: MeshBasicMaterial[] = [];

  /** The kart this close to the arena's middle (px): its fight */
  static reach(arena: BossArena): number {
    return arena.radius * RING_SHARE;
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
      const z = heightAt(arena.x, arena.y) + 0.6;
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
        mesh.position.set(arena.x, -arena.y, z);
        mesh.renderOrder = 2;
        this.root.add(mesh);
      }
    }
    scene.add(this.root);
  }

  dispose() {
    this.root.removeFromParent();
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    for (const material of this.materials) {
      material.dispose();
    }
  }
}
