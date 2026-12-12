import { TerrainProvider } from "../terrain/terrain-provider";
import type { Island, IslandProp } from "./island";

/**
 * The island's tunnels (tools/hub/tunnels.py): the relief is a height field, one
 * height per point, so a tunnel is a floor of its own under the ground (as a bridge's
 * deck is a height of its own over the water). Each is a straight axis from portal to
 * portal, its floor's height at both ends (island.json's `tunnels`).
 *
 * The kart enters a tunnel by driving into a portal from its approach (on its lane,
 * at the floor's height): from then on, until it leaves by either portal, the ground
 * it feels over the tube's band is the floor, its walls stop it, nothing else there
 * (the trees on the mountain above, its water) counts; anywhere else, and for a kart
 * on the mountain above it, the island as it is (TunnelTerrain). The tube's props
 * stand on the floor (propGround); the chunks drop the facets of the portals' strips
 * (ATTR_PORTAL: the slope that would fill the portals' mouths).
 *
 * An `open` tunnel (Valhalla's lap's, through its peak: tools/hub/valhalla_detour.py)
 * has nothing driven over it (a rock standing in a lake): any kart in its band is on
 * its floor, without having entered it (the AI karts of a race on the island too).
 */
export interface IslandTunnel {
  /** Its portals: x, y (map px), the floor's height there (px) */
  a: [number, number, number];
  b: [number, number, number];
  /** Half the kart's lane (px): walls beyond */
  half: number;
  /** Half the tube's band (px): its floor under the camera */
  width: number;
  /** No ground driven over it: a kart in its band is on its floor, entered or not */
  open?: boolean;
}

/** The tunnels' props, stood on the floor */
export const TUNNEL_PROPS = new Set(["tunnel", "tunnelsection"]);
/**
 * px along the axis: the kart enters on its lane this far out of a portal (the
 * approach level with the floor there), leaves this far out (beyond: the island)
 */
export const TUNNEL_ENTRY = 96;
export const TUNNEL_EXIT = 112;
/** px out of a portal: the floor still read there (its face's slope under it) */
export const TUNNEL_APRON = 40;
/** px: the kart enters only this close to the floor's height (not jumping over it) */
export const TUNNEL_LEVEL = 14;
/**
 * px round a portal: its strip (tools/hub/tunnels.py STRIP), its model; the chunks
 * there stay at their finest level of detail (chunks.ts: a coarser facet would fill
 * its mouth)
 */
export const TUNNEL_MOUTH_REACH = 80;
/** px: the kart's lane just out of a portal (its mouth's wing walls beyond) */
const MOUTH_HALF = 36;

/** A point in a tunnel's frame: along its axis from portal a (px), across it */
export interface TunnelPoint {
  t: number;
  s: number;
  length: number;
}

export function tunnelPoint(
  tunnel: IslandTunnel,
  x: number,
  y: number
): TunnelPoint {
  const [ax, ay] = tunnel.a;
  const dx = tunnel.b[0] - ax;
  const dy = tunnel.b[1] - ay;
  const length = Math.hypot(dx, dy) || 1;
  const ox = x - ax;
  const oy = y - ay;
  return {
    t: (ox * dx + oy * dy) / length,
    s: (oy * dx - ox * dy) / length,
    length,
  };
}

/** The floor's height at a point of the axis (px, clamped to the portals) */
export function tunnelFloor(tunnel: IslandTunnel, t: number, length: number) {
  const k = Math.max(0, Math.min(1, t / length));
  return tunnel.a[2] + (tunnel.b[2] - tunnel.a[2]) * k;
}

/** The floor of a tunnel under (x, y) (its band, its aprons), else NaN */
export function tunnelFloorAt(
  tunnels: readonly IslandTunnel[] | undefined,
  x: number,
  y: number
): number {
  for (const tunnel of tunnels ?? []) {
    const p = tunnelPoint(tunnel, x, y);
    if (
      Math.abs(p.s) <= tunnel.width &&
      p.t >= -TUNNEL_APRON &&
      p.t <= p.length + TUNNEL_APRON
    ) {
      return tunnelFloor(tunnel, p.t, p.length);
    }
  }
  return Number.NaN;
}

/** A prop's ground: the tunnels' own on their floor, the others on the island */
export function propGround(island: Island, prop: IslandProp): number {
  const tunnels = island.info.tunnels;
  if (tunnels?.length && TUNNEL_PROPS.has(island.info.propTypes[prop.type])) {
    const floor = tunnelFloorAt(tunnels, prop.x, prop.y);
    if (!Number.isNaN(floor)) {
      return floor;
    }
  }
  return island.heightAt(prop.x, prop.y);
}

/**
 * The ground as the kart feels it: the island, but the floor of the tunnel it is in
 * (`follow` each tick: enters by a portal, leaves by either)
 */
export class TunnelTerrain implements TerrainProvider {
  /** The tunnel the kart is in (its index), -1: none */
  inside = -1;
  /**
   * A ground of its own over the island's (Toit Néon's climbing lanes' corridors:
   * their unfolded road at their height, hub-climb.ts): its height, NaN elsewhere
   */
  overlay: ((x: number, y: number) => number) | null = null;
  /** The `open` tunnels: their floor for any kart in their band */
  private readonly open: readonly IslandTunnel[];

  constructor(private readonly island: Island) {
    this.open = (island.info.tunnels ?? []).filter((tunnel) => tunnel.open);
  }

  private overlaid(x: number, y: number): boolean {
    return this.overlay !== null && !Number.isNaN(this.overlay(x, y));
  }

  get ledges(): boolean {
    return this.island.ledges;
  }

  get grip(): number {
    return this.island.grip;
  }

  private get tunnels(): readonly IslandTunnel[] {
    return this.island.info.tunnels ?? [];
  }

  /** The kart at (x, y), `h` its height (px), on the ground or not */
  follow(x: number, y: number, h: number, airborne: boolean) {
    const tunnels = this.tunnels;
    if (this.inside >= 0) {
      const tunnel = tunnels[this.inside];
      const p = tunnel ? tunnelPoint(tunnel, x, y) : null;
      if (
        !tunnel ||
        !p ||
        Math.abs(p.s) > tunnel.width ||
        p.t < -TUNNEL_EXIT ||
        p.t > p.length + TUNNEL_EXIT
      ) {
        this.inside = -1;
      }
      return;
    }
    if (airborne) {
      return;
    }
    tunnels.forEach((tunnel, k) => {
      const p = tunnelPoint(tunnel, x, y);
      const out = p.t < 0 ? -p.t : p.t - p.length;
      if (
        Math.abs(p.s) <= tunnel.half &&
        out >= 0 &&
        out <= TUNNEL_ENTRY &&
        Math.abs(h - tunnelFloor(tunnel, p.t, p.length)) <= TUNNEL_LEVEL
      ) {
        this.inside = k;
      }
    });
  }

  /**
   * The kart put at (x, y) in a tunnel (its index: coming back where it was, in it):
   * on its floor if (x, y) is in its band (out by a portal as far as it leaves it),
   * else on the island; -1 or none: on the island
   */
  place(x: number, y: number, tunnel?: number) {
    const k = tunnel ?? -1;
    const at = k >= 0 ? this.tunnels[k] : undefined;
    const p = at ? tunnelPoint(at, x, y) : null;
    this.inside =
      at &&
      p &&
      Math.abs(p.s) <= at.width &&
      p.t >= -TUNNEL_EXIT &&
      p.t <= p.length + TUNNEL_EXIT
        ? k
        : -1;
  }

  /** The tunnel the kart is in (to come back there), if any */
  get tunnel(): number | undefined {
    return this.inside >= 0 ? this.inside : undefined;
  }

  /**
   * The kart's point in the tunnel it is in, if within its band; else its point in an
   * `open` tunnel's band
   */
  private within(x: number, y: number): [IslandTunnel, TunnelPoint] | null {
    const tunnel = this.inside >= 0 ? this.tunnels[this.inside] : undefined;
    if (tunnel) {
      const p = tunnelPoint(tunnel, x, y);
      if (TunnelTerrain.inBand(tunnel, p)) {
        return [tunnel, p];
      }
    }
    for (const open of this.open) {
      const p = tunnelPoint(open, x, y);
      if (TunnelTerrain.inBand(open, p)) {
        return [open, p];
      }
    }
    return null;
  }

  private static inBand(tunnel: IslandTunnel, p: TunnelPoint): boolean {
    return (
      Math.abs(p.s) <= tunnel.width &&
      p.t >= -TUNNEL_APRON &&
      p.t <= p.length + TUNNEL_APRON
    );
  }

  /** Under a tunnel's vault at (x, y): in its tube (no rain there, a road) */
  sheltered(x: number, y: number): boolean {
    const at = this.within(x, y);
    return at !== null && at[1].t >= 0 && at[1].t <= at[1].length;
  }

  ground(x: number, y: number): number {
    if (this.overlaid(x, y)) {
      return this.island.info.roadGround;
    }
    const at = this.within(x, y);
    if (!at) {
      return this.island.ground(x, y);
    }
    const [tunnel, p] = at;
    // (in the tube: its lane, walls beyond; at its mouths, the lane up to the wings)
    const inTube = p.t >= 0 && p.t <= p.length;
    if (!inTube && tunnel.open) {
      // (out of an open tunnel's portal: the island's ground, its portal's wings)
      return this.island.ground(x, y);
    }
    const lane = inTube ? tunnel.half : MOUTH_HALF;
    return Math.abs(p.s) <= lane ? this.island.info.roadGround : 0;
  }

  gripAt(x: number, y: number): number {
    return this.within(x, y) || this.overlaid(x, y)
      ? 1
      : this.island.gripAt(x, y);
  }

  isWater(x: number, y: number): boolean {
    return this.within(x, y) || this.overlaid(x, y)
      ? false
      : this.island.isWater(x, y);
  }

  wadeAt(x: number, y: number): number {
    return this.within(x, y) || this.overlaid(x, y)
      ? 0
      : this.island.wadeAt(x, y);
  }

  heightAt(x: number, y: number): number {
    const over = this.overlay?.(x, y) ?? Number.NaN;
    if (!Number.isNaN(over)) {
      return over;
    }
    const at = this.within(x, y);
    return at
      ? tunnelFloor(at[0], at[1].t, at[1].length)
      : this.island.heightAt(x, y);
  }
}
