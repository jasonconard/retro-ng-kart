import { BufferAttribute, BufferGeometry, Color, Mesh, Object3D } from "three";
import { Point } from "../../models/point";
import {
  DomeUniforms,
  HubUniformsMaterial,
  hubNodes,
  untranslated,
} from "../hub-node-materials";

/**
 * The dome raised round a circuit while it is raced on the island (as the storm's wall
 * of a battle royale): a translucent, glowing wall along the race's outline
 * (races.json `dome`, tools/hub/circuit_races.py), standing on the island's relief,
 * leaning in toward its top where it fades out. It rises when the race is launched and
 * sinks back when it ends. Nobody drives through it: the race blocks the karts on its
 * outline (hub-race.ts `blocks`); this file only draws it.
 *
 * Cheap on phones: one mesh, one draw call, a few hundred triangles (the outline cut
 * every DOME_STEP px at most, DOME_PROFILE's rows), a small unlit shader (a lattice of
 * bricks drifting up, a glow at its foot, no texture, no light, no fog: seen from the
 * other side of the circuit as from its foot), no depth written. In TSL:
 * tsl/hub-materials.tsl.ts domeMaterial.
 */

/** The outline's sides cut this long at most (px): the wall follows the relief */
export const DOME_STEP = 96;
/**
 * The wall's profile, from its foot: [height over the ground (px), how far it leans in
 * toward the middle (px), its opacity]
 */
export const DOME_PROFILE: readonly (readonly [number, number, number])[] = [
  [-28, 0, 1],
  [130, 0, 1],
  [235, 46, 0.7],
  [310, 150, 0],
];
/**
 * Celui d'une course : une barrière lumineuse de 4 m (un peu plus qu'un kart), on voit
 * l'île par-dessus. On ne la passe pas plus que l'autre : la course suit son contour,
 * pas sa hauteur. Les arènes et les boss gardent leur grand mur
 */
export const RAIL_PROFILE: typeof DOME_PROFILE = [
  [-14, 0, 1],
  [13, 0, 1],
  [16, 0, 0],
];
/** Si basse, elle suit le relief de plus près (px) */
export const RAIL_STEP = 24;
/**
 * Its colours (the lattice's, its lines' and foot's glow): the storm's blue and its
 * light; under ground, in a pit (island.json `pits`: the toxic lab's), a dark
 * green-grey and a dim toxic green over the bunker's dark walls, not a bright blue wall
 * (2026-12-22, the player's: survival horror even by day); its uniforms only, the same
 * material
 */
export const DOME_LOOK = { color: 0x44_40_f0, glow: 0xa8_ec_ff } as const;
export const DOME_PIT_LOOK = { color: 0x1a_22_1d, glow: 0x3c_8a_46 } as const;
/** Sur la scène de DJ Néon : un violet sombre, ses lumières et la ville passent devant */
export const DOME_NEON_LOOK = { color: 0x16_0e_3c, glow: 0x5a_3c_b4 } as const;
/** It rises over this long (ms), sinks back over that long */
const DOME_RISE = 900;
const DOME_SINK = 650;

/** A building's wall and what stands along it (px round its box): no dome there */
const ROOM_MARGIN = 72;

/** The closed outline with its long sides cut every `step` px at most */
export function domeRing(outline: readonly Point[], step = DOME_STEP): Point[] {
  const ring: Point[] = [];
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length];
    const parts = Math.max(
      1,
      Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step)
    );
    for (let k = 0; k < parts; k++) {
      ring.push({
        x: a.x + ((b.x - a.x) * k) / parts,
        y: a.y + ((b.y - a.y) * k) / parts,
      });
    }
  });
  return ring;
}

/**
 * The wall's geometry over the ring (map px; the scene's y is the map's -y): at each
 * of its points a column of DOME_PROFILE's rows from the ground there (`heightAt`),
 * its top leaning in toward the ring's middle. Nothing in the `rooms` (boxes, px : x0,
 * y0, x1, y1): a race inside a building keeps its own walls (l'Usine, le Gala...)
 */
export function domeGeometry(
  ring: readonly Point[],
  heightAt: (x: number, y: number) => number,
  rooms: readonly (readonly number[])[] = [],
  profile = DOME_PROFILE
): BufferGeometry {
  const rows = profile.length;
  const count = ring.length;
  const cx = ring.reduce((sum, p) => sum + p.x, 0) / count;
  const cy = ring.reduce((sum, p) => sum + p.y, 0) / count;
  // (a column more: the ring closed, its wall's pattern going on along it)
  const columns = count + 1;
  const position = new Float32Array(columns * rows * 3);
  const ground = new Float32Array(columns * rows);
  const wall = new Float32Array(columns * rows * 2);
  const fade = new Float32Array(columns * rows);
  let along = 0;
  for (let c = 0; c < columns; c++) {
    const p = ring[c % count];
    if (c > 0) {
      const q = ring[c - 1];
      along += Math.hypot(p.x - q.x, p.y - q.y);
    }
    const z = heightAt(p.x, p.y);
    const toMiddle = Math.hypot(cx - p.x, cy - p.y) || 1;
    profile.forEach(([height, lean, opacity], r) => {
      const k = c * rows + r;
      const inward = Math.min(lean, toMiddle * 0.5) / toMiddle;
      position[k * 3] = p.x + (cx - p.x) * inward;
      position[k * 3 + 1] = -(p.y + (cy - p.y) * inward);
      position[k * 3 + 2] = z + height;
      ground[k] = z + profile[0][0];
      wall[k * 2] = along;
      wall[k * 2 + 1] = height;
      fade[k] = opacity;
    });
  }
  const index: number[] = [];
  const indoors = (p: Point) =>
    rooms.some(
      ([x0, y0, x1, y1]) =>
        p.x > x0 - ROOM_MARGIN &&
        p.x < x1 + ROOM_MARGIN &&
        p.y > y0 - ROOM_MARGIN &&
        p.y < y1 + ROOM_MARGIN
    );
  for (let c = 0; c < count; c++) {
    if (indoors(ring[c]) && indoors(ring[(c + 1) % count])) {
      continue;
    }
    for (let r = 0; r < rows - 1; r++) {
      const a = c * rows + r;
      const b = (c + 1) * rows + r;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("aGround", new BufferAttribute(ground, 1));
  geometry.setAttribute("aWall", new BufferAttribute(wall, 2));
  geometry.setAttribute("aFade", new BufferAttribute(fade, 1));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  return geometry;
}

/** How much of the wall stands (0..1) `t` ms after it began to rise, or to sink */
export function domeShown(t: number, sinking: boolean): number {
  const share = Math.max(0, Math.min(1, t / (sinking ? DOME_SINK : DOME_RISE)));
  const eased = share * share * (3 - 2 * share);
  return sinking ? 1 - eased : eased;
}

export class HubDome {
  readonly mesh: Mesh<BufferGeometry, HubUniformsMaterial<DomeUniforms>>;
  private since: number;
  /** When it was raised (its lattice's clock) */
  private born: number;
  private sinking = false;

  constructor(
    parent: Object3D,
    outline: readonly Point[],
    heightAt: (x: number, y: number) => number,
    now: number,
    look: { color: number; glow: number } = DOME_LOOK,
    rooms: readonly (readonly number[])[] = [],
    low = false
  ) {
    this.since = now;
    this.born = now;
    const uniforms: DomeUniforms = {
      uTime: { value: 0 },
      uShow: { value: 0 },
      uColor: { value: new Color(look.color) },
      uGlow: { value: new Color(look.glow) },
    };
    const material = hubNodes()?.dome(uniforms) ?? untranslated(uniforms);
    this.mesh = new Mesh(
      domeGeometry(
        domeRing(outline, low ? RAIL_STEP : DOME_STEP),
        heightAt,
        rooms,
        low ? RAIL_PROFILE : DOME_PROFILE
      ),
      material
    );
    this.mesh.renderOrder = 20;
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }

  /** The race over: the wall sinks back */
  sink(now: number) {
    if (!this.sinking) {
      this.sinking = true;
      this.since = now;
    }
  }

  /** Sunk back: to be disposed of */
  gone(now: number): boolean {
    return this.sinking && now - this.since >= DOME_SINK;
  }

  /** A pause: its rise or its sinking waits */
  shift(waited: number) {
    this.since += waited;
    this.born += waited;
  }

  /** Every frame */
  render(now: number) {
    const uniforms = this.mesh.material.uniforms;
    uniforms["uShow"].value = domeShown(now - this.since, this.sinking);
    uniforms["uTime"].value = (now - this.born) / 1000;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
