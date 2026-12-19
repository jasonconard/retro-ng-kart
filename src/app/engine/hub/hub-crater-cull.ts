import { Vector3, type Mesh } from "three";
import { LAVA_CRATER } from "./hub-crater";
import type { PropHider } from "./hub-landmarks";
import type { IslandTunnel } from "./hub-tunnels";

/**
 * Lava Works' bowl out of sight: from outside the volcano, under its crest, nothing
 * in the crater lower than the crest can be seen (the crest stands between: measured
 * on the exported island, along every way out from the middle, terrain at least 600
 * px high lies beyond 1 664 px). Its decks, rings, belts, rising lava and floor
 * props are not drawn then (`hidden`): the camera farther than OUTSIDE from the
 * middle, lower than CAMERA_UNDER, not in a tunnel through the wall. Only the things
 * wholly within BAND of the middle, their top under TOP_UNDER, are hidden (margins
 * for the far terrain's coarser facets).
 *
 * A tunnel through the wall (the forges'): every line of sight through its tube goes
 * through its two portals' openings, in plan and in height. From where the camera can
 * look through it (before its outer portal, in line with it, low enough), the things
 * seen through it stay drawn (a wedge of the bowl beyond its inner portal, under the
 * line from its outer floor over its inner roof), the others hidden; from anywhere
 * else outside, all of the bowl is. Seen from the crest, from the sky or from inside,
 * all is drawn: as before.
 */

/** px from the crater's middle: the things hidden within this, the camera beyond that */
const BAND = 1560;
const OUTSIDE = 1800;
/** px: the camera hides the bowl under this height (the crest's lowest top ~608) */
const CAMERA_UNDER = 540;
/** px: a thing hidden with the bowl has its top under this */
const TOP_UNDER = 560;
/** px: a tunnel's opening over its floor (its vault's crown, a margin) */
const TUBE_HEIGHT = 56;
/** px: its opening round its tube's half band */
const WINDOW_MARGIN = 4;
/** px: the camera's sight through a tube, a margin round its lines */
const SIGHT_MARGIN = 24;

/**
 * How far a thing is out of sight with the bowl: 0 not (out of it, or too high), 1
 * hidden unless the camera looks through a tunnel, 2 hidden even then (out of every
 * tunnel's sight)
 */
export type BowlLevel = 0 | 1 | 2;

/**
 * A tunnel through the wall: its portals (map px, their floors' heights), its way
 * out (unit), its length, its opening's half width
 */
interface Tube {
  x: number;
  y: number;
  z: number;
  ox: number;
  oy: number;
  oz: number;
  ux: number;
  uy: number;
  length: number;
  window: number;
}

const point = new Vector3();

export class CraterCull {
  private readonly tubes: Tube[] = [];
  /**
   * The camera's state (update): 0 all drawn, 1 the bowl hidden, 2 the bowl hidden
   * but what a tube shows
   */
  level: BowlLevel = 0;
  /** The props' hiders (HubProps.hideWhere): the whole bowl, or out of the tubes' sight */
  private readonly hiders: Record<1 | 2, PropHider>;

  constructor(tunnels: readonly IslandTunnel[]) {
    for (const tunnel of tunnels) {
      const [inner, outer] =
        radius(tunnel.a[0], tunnel.a[1]) < radius(tunnel.b[0], tunnel.b[1])
          ? [tunnel.a, tunnel.b]
          : [tunnel.b, tunnel.a];
      // (through the wall: from the bowl's side to beyond the band)
      if (
        radius(inner[0], inner[1]) > LAVA_CRATER.crest ||
        radius(outer[0], outer[1]) < BAND
      ) {
        continue;
      }
      const length = Math.hypot(outer[0] - inner[0], outer[1] - inner[1]);
      this.tubes.push({
        x: inner[0],
        y: inner[1],
        z: inner[2],
        ox: outer[0],
        oy: outer[1],
        oz: outer[2],
        ux: (outer[0] - inner[0]) / length,
        uy: (outer[1] - inner[1]) / length,
        length,
        window: Math.max(tunnel.half, tunnel.width) + WINDOW_MARGIN,
      });
    }
    const hider = (level: 1 | 2): PropHider => ({
      within: (x, y, reach) => radius(x, y) + reach <= BAND,
      holds: (x, y, reach, top, bottom) =>
        this.levelOf(x, y, reach, top, bottom) >= level,
    });
    this.hiders = { 1: hider(1), 2: hider(2) };
  }

  /** The bowl hidden from the camera (all of it or but what a tube shows) */
  get hidden(): boolean {
    return this.level > 0;
  }

  /** The props' hider for the camera's state (null: all drawn) */
  get hider(): PropHider | null {
    return this.level === 0 ? null : this.hiders[this.level];
  }

  /** A thing of `level` (levelOf, levelOfMesh) out of the camera's sight */
  hides(level: BowlLevel): boolean {
    return this.level > 0 && level >= this.level;
  }

  /** Each frame: the camera at (x, y) (map px), its height z (px) */
  update(x: number, y: number, z: number): BowlLevel {
    if (radius(x, y) <= OUTSIDE || z >= CAMERA_UNDER || this.inTube(x, y)) {
      this.level = 0;
    } else {
      this.level = this.looksThrough(x, y, z) ? 2 : 1;
    }
    return this.level;
  }

  /**
   * A thing's level (its middle at x, y, map px; its radius round it; its top and its
   * bottom, px): in the bowl under the crest, out of every tunnel's sight or not
   */
  levelOf(
    x: number,
    y: number,
    reach: number,
    top: number,
    bottom = -Infinity
  ): BowlLevel {
    if (radius(x, y) + reach > BAND || top > TOP_UNDER) {
      return 0;
    }
    return this.tubes.every((tube) => {
      // (from the inner portal into the bowl: t along, its side off the axis; the
      // steepest sight up, from its outer floor over its inner roof)
      const dx = x - tube.x;
      const dy = y - tube.y;
      const t = -(dx * tube.ux + dy * tube.uy);
      const side = Math.abs(dx * tube.uy - dy * tube.ux);
      const far = Math.max(0, t + reach);
      const wedge = tube.window * (1 + (2 * far) / tube.length);
      const rise = (tube.z + TUBE_HEIGHT - tube.oz) / tube.length;
      return (
        t < -reach ||
        side > wedge + reach ||
        bottom > tube.z + TUBE_HEIGHT + rise * far
      );
    })
      ? 2
      : 1;
  }

  /** The same for a mesh, the least of its vertices' (world: y is -map y) */
  levelOfMesh(mesh: Mesh): BowlLevel {
    mesh.updateWorldMatrix(true, false);
    const position = mesh.geometry.getAttribute("position");
    if (!position || position.count === 0) {
      return 0;
    }
    let level: BowlLevel = 2;
    for (let i = 0; i < position.count && level > 0; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      const own = this.levelOf(point.x, -point.y, 0, point.z, point.z);
      if (own < level) {
        level = own;
      }
    }
    return level;
  }

  /** The camera in a tunnel through the wall (behind its outer portal) */
  private inTube(x: number, y: number): boolean {
    return this.tubes.some((tube) => {
      const dx = x - tube.x;
      const dy = y - tube.y;
      const along = dx * tube.ux + dy * tube.uy;
      const side = Math.abs(dx * tube.uy - dy * tube.ux);
      return along > -tube.window && along < tube.length && side < tube.window;
    });
  }

  /**
   * The camera before a tube's outer portal, where a line of sight goes through both
   * its openings (in plan, in height: a margin round them)
   */
  private looksThrough(x: number, y: number, z: number): boolean {
    return this.tubes.some((tube) => {
      const dx = x - tube.ox;
      const dy = y - tube.oy;
      const s = dx * tube.ux + dy * tube.uy;
      if (s < 0) {
        return false;
      }
      const side = Math.abs(dx * tube.uy - dy * tube.ux);
      const reach = s / tube.length;
      if (side > tube.window * (1 + 2 * reach) + SIGHT_MARGIN) {
        return false;
      }
      // (the highest line: from the inner floor over the outer roof; the lowest:
      // from the inner roof under the outer floor)
      const roof = tube.oz + TUBE_HEIGHT;
      const high = roof + (roof - tube.z) * reach;
      const low = tube.oz + (tube.oz - tube.z - TUBE_HEIGHT) * reach;
      return z <= high + SIGHT_MARGIN && z >= low - SIGHT_MARGIN;
    });
  }
}

/** px from the crater's middle (map px) */
function radius(x: number, y: number): number {
  return Math.hypot(x - LAVA_CRATER.x, y - LAVA_CRATER.y);
}
