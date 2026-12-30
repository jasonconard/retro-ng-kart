import { TerrainProvider } from "../terrain/terrain-provider";
import { PLATFORM_HEADROOM, PlatformFloor, PlatformSet } from "./hub-platforms";
import { isCaveBat } from "./hub-wildlife";
import { ATTR_LAVA, ICE_GRIP } from "./island";
import type { Island, IslandProp } from "./island";
import type { IsletGround, IsletSpot } from "./islets/islets";
import { ferryDecks } from "./archipel/ferry";
import { krakenPier } from "./boss/kraken-cove";
import { canyonDecks } from "./canyon/canyon-layout";
import { brumevaseDecks } from "./brumevase/brumevase-layout";
import { golfDecks } from "./golf/golf-layout";
import { toriisDecks } from "./torii/torii-layout";
import { cargoDecks } from "./eastcoast/cargo-layout";
import { sandwormDecks } from "./sandworm/sandworm-layout";
import { canopyDecks } from "./canopy/canopy-layout";
import { airportRoofs } from "./airport/airport-layout";
import { meteoriteRocks } from "./meteorite/meteorite-layout";
import { orreryDecks } from "./orrery/orrery-layout";
import { damDecks } from "./dam/dam-layout";
import { bayouDecks } from "./bayou/bayou-layout";
import { beachDecks } from "./beach/beach-layout";
import { frogsDecks } from "./frogs/frogs-layout";
import { shipDeck } from "./boss/ghost-ship";
import { lighthouseDecks } from "./islets/islets";
import { LAVA_GROUND } from "./progression/obsidian";

/**
 * The island's tunnels (tools/hub/tunnels.py): the relief is a height field, one
 * height per point, so a tunnel is a floor of its own under the ground (as a bridge's
 * deck is a height of its own over the water). Each is a straight axis from portal to
 * portal, its floor's height at both ends (island.json's `tunnels`): level, or on a
 * grade (Gorge rouage's back way, its approaches on the same grade: the floor read on
 * along it out of its portals, `tunnelFloor`).
 *
 * The kart enters a tunnel by driving into a portal from its approach (on its lane,
 * at the floor's height): from then on, until it leaves by either portal, the ground
 * it feels over the tube's band is the floor, its walls stop it, nothing else there
 * (the trees on the mountain above, its water) counts; anywhere else, and for a kart
 * on the mountain above it, the island as it is (TunnelTerrain). The tube's props
 * stand on the floor (propGround); the chunks drop the facets of the portals' strips
 * (ATTR_PORTAL: the slope that would fill the portals' mouths).
 *
 * An `open` tunnel (Valhalla's lap's two, through its peak: tools/hub/
 * valhalla_detour.py) has nothing driven over it (a rock standing in a lake): any
 * kart in its band is on its floor, without having entered it (the AI karts of a race
 * on the island too).
 *
 * Two open tunnels may cross, one over the other (Valhalla's figure of eight: 88 px
 * apart in the peak): two floors at the same (x, y). The terrain is asked by place
 * only, so it is told whose ground it is being asked for (`attend`: the kart's
 * height; the hub does it before each kart's step): where bands overlap, the floor
 * nearest that height is the kart's — the tunnel it came in by, as it has been on
 * its floor since its portal. A kart put down there (a respawn on the racing line) is
 * on the tunnel it faces along (`attendAlong`). The tubes' props stand on the floor
 * of the tunnel whose axis they are on.
 *
 * A mine's galleries (Gorge rouage's, tools/hub/gorge_mine.py) are `open` tunnels
 * under ground that is driven (the rock's tiers over them): each has a `roof`, a kart
 * higher than its floor by more is not in it (the karts on the rock drive on as if
 * it were not there). They branch: where their bands overlap (a junction, a room off
 * a gallery) the kart is on a lane if it is on any of theirs at that floor
 * (`galleryGround`); their ends are `shut` (the rock: a wall) but the mouth's.
 *
 * The props driven onto (hub-platforms.ts, island.json's `platforms`: a ship's hull,
 * a jump's ramp, a half tunnel's rock) are grounds of their own over the island's,
 * chosen by the same height: out of the tunnels, the kart is on the highest platform
 * it can step onto, else on the island (under a platform: stopped where it is too
 * low to pass). The decks (island.json's `decks`: the roadways along a curved line,
 * over the void) are platforms too: the same PlatformSet, the same rules (their
 * piers walls for a kart under them).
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
  /**
   * (open) A mine's gallery under driven ground: a kart higher than its floor by
   * more than this (px) is not in it, on the rock over it
   */
  roof?: number;
  /** (a gallery) Its ends [a, b] shut by the rock (a wall), else open (its mouth) */
  shut?: [boolean, boolean];
  /**
   * (a gallery) Shut while this lock is on (TunnelTerrain.locks: the prelude's door,
   * until its guardian is beaten): its lane a wall, its mouth's bank driven
   */
  lock?: string;
}

/** The tunnels' props, stood on the floor (a mine's pieces on its galleries') */
export const TUNNEL_PROPS = new Set([
  "tunnel",
  "tunnelsection",
  "gorgemine",
  // (the pirates' cave, tools/hub/pirate_cove.py)
  "pirateprop",
]);
/**
 * px along the axis: the kart enters on its lane this far out of a portal (the
 * approach level with the floor there), leaves this far out (beyond: the island)
 */
export const TUNNEL_ENTRY = 96;
export const TUNNEL_EXIT = 112;
/** px out of a portal: the floor still read there (its face's slope under it) */
export const TUNNEL_APRON = 40;
/** A gallery seen past one of its shut ends: chosen only with none other there (px) */
const PAST_SHUT = 1000;
/** px: the kart enters only this close to the floor's height (not jumping over it) */
export const TUNNEL_LEVEL = 14;
/**
 * px round a portal: its strip (tools/hub/tunnels.py STRIP), its model; the chunks
 * there stay at their finest level of detail (chunks.ts: a coarser facet would fill
 * its mouth)
 */
export const TUNNEL_MOUTH_REACH = 80;
/** px: a way read ahead of a kart (`heightToward`) in steps this long at most */
const PROBE_STEP = 8;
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

/**
 * The floor's height at a point of the axis (px), on along its grade out of its
 * portals (a level tunnel's: its portals' height; Gorge rouage's back way climbs from
 * portal to portal, its approaches on the same grade: tools/hub/gorge_back.py)
 */
export function tunnelFloor(tunnel: IslandTunnel, t: number, length: number) {
  return tunnel.a[2] + ((tunnel.b[2] - tunnel.a[2]) * t) / length;
}

/**
 * The floor of a tunnel under (x, y) (its band, its aprons), else NaN; where two
 * tunnels cross, the one whose axis is the nearest (a tube's prop is on its own)
 */
export function tunnelFloorAt(
  tunnels: readonly IslandTunnel[] | undefined,
  x: number,
  y: number
): number {
  let floor = Number.NaN;
  let nearest = Infinity;
  for (const tunnel of tunnels ?? []) {
    const p = tunnelPoint(tunnel, x, y);
    const off = Math.abs(p.s);
    if (
      off <= tunnel.width &&
      off < nearest &&
      p.t >= -TUNNEL_APRON &&
      p.t <= p.length + TUNNEL_APRON
    ) {
      nearest = off;
      floor = tunnelFloor(tunnel, p.t, p.length);
    }
  }
  return floor;
}

/**
 * A prop's ground: the tunnels' own on their floor (and the mine's bats: their roost
 * over it, hub-wildlife.ts isCaveBat), the others on the island
 */
export function propGround(island: Island, prop: IslandProp): number {
  const tunnels = island.info.tunnels;
  const type = island.info.propTypes[prop.type];
  if (
    tunnels?.length &&
    (TUNNEL_PROPS.has(type) || isCaveBat(type, prop.hue))
  ) {
    const floor = tunnelFloorAt(tunnels, prop.x, prop.y);
    if (!Number.isNaN(floor)) {
      return floor;
    }
  }
  return island.heightAt(prop.x, prop.y);
}

/** The islets' ground's speed factor (sand, moss, old planks) */
const ISLET_GROUND = 0.95;

/** A rock's top's speed factor (hard, flat) */
const CRAG_GROUND = 0.95;

/** A deck's rim (its rail, its ropes) stops a gliding kart up to this over it (px) */
const RIM_GLIDE = 14;

/** A flood this high over the ground (px) is as deep as the island's deep water */
const FLOOD_FULL = 4;

/** Le numéro de plate-forme d'une piste construite (`built`) : aucune de l'île */
const BUILT_PLATFORM = 1_000_000;

/**
 * The ground as the kart feels it: the island, but the floor of the tunnel it is in
 * (`follow` each tick: enters by a portal, leaves by either)
 */
export class TunnelTerrain implements TerrainProvider {
  /** The tunnel the kart is in (its index), -1: none */
  inside = -1;
  /**
   * A ground of its own over the island's (Toit Néon's climbing lanes' corridors:
   * their unfolded road at their height, hub-climb.ts): its height, NaN elsewhere.
   * Told the height the ground is asked at (Gorge rouage's wall's sheet lies under
   * its plateau: the ground of the karts at its own height only)
   */
  overlay: ((x: number, y: number, level?: number) => number) | null = null;
  /**
   * Water over the island's ground, its own surface's height there (NaN: none): a boss's
   * arena flooding (boss/swamp-flood.ts). The karts lent the floats ride it
   */
  flood: ((x: number, y: number) => number) | null = null;
  /** The flood stands for the sea itself, over or under its level (the Kraken's arena) */
  floodSea = false;
  /** All under a cover now: no rain there (the Kraken's fight under the sea) */
  covered = false;
  /**
   * The secret islets' grounds over the sea (islets/islets.ts; null: none): in place
   * of the island's there, the platforms on them over it
   */
  islets: IsletGround | null = null;
  /**
   * The rocks standing on the island whose tops are driven (the marked walls', the
   * eagle's: progression/climber.ts), null: none. A ground of their own over the
   * island's, whatever the height asked at: their sides are cliffs
   */
  crags: { at(x: number, y: number): number } | null = null;
  /**
   * The spectral lantern's ways (progression/spectral.ts), null when it does not burn:
   * they carry the kart, never stop it
   */
  ghosts: {
    at(x: number, y: number, level: number): PlatformFloor | null;
  } | null = null;
  /** The shrunken kart's passages (progression/nooks.ts): their tops, from up there only */
  nooks: { at(x: number, y: number, level: number): number } | null = null;
  /**
   * The kart asking is under its glider's sail (HubService.glide): a deck's rim under it
   * is no wall as high as the sky, but this high (RIM_GLIDE)
   */
  gliding = false;
  /**
   * What stops a kart standing on a platform at this height (the sky's islets' trees and
   * towers: aloft/aloft-places.ts), null: nothing
   */
  perches: ((x: number, y: number, level: number) => boolean) | null = null;
  /** The `open` tunnels: their floor for any kart in their band */
  private readonly open: readonly IslandTunnel[];
  /**
   * The height the ground is asked at (px; NaN: none told): where open tunnels
   * cross, the floor nearest it
   */
  private level = Number.NaN;
  /** The props driven onto (hub-platforms.ts); null: none on this island */
  readonly platforms: PlatformSet | null;
  /**
   * Les pistes des îles construites (archipel/built-decks.ts) : leurs tabliers,
   * remplacés à chaque pièce posée ; null : aucune
   */
  built: Pick<PlatformSet, "floor" | "over" | "pier"> | null = null;
  /** The platform the kart stands on (its index, `follow` each tick), -1: none */
  platform = -1;
  /** The lava carries the player's kart now (progression/obsidian.ts) */
  crust = false;
  /** The locks on (a gallery's `lock`: its lane a wall) */
  locks: ReadonlySet<string> = new Set();

  constructor(private readonly island: Island) {
    this.open = (island.info.tunnels ?? []).filter((tunnel) => tunnel.open);
    const platforms = island.info.platforms ?? [];
    const decks = island.info.decks ?? [];
    // (the islets' own, the lighthouse's ramp and gallery: after the island's, whose
    // indices stay)
    const own =
      island.info.id === "island1"
        ? lighthouseDecks()
        : { decks: [], platforms: [] };
    this.platforms =
      platforms.length + decks.length + own.decks.length > 0
        ? new PlatformSet(
            [
              ...platforms,
              ...own.platforms,
              // (les rochers qui flottent : meteorite/meteorite-view.ts)
              ...(island.info.id === "island1"
                ? [...meteoriteRocks(), ...airportRoofs()]
                : []),
            ],
            // (then the Kraken's pier, boss/kraken-cove.ts, the ghost ship's deck)
            [
              ...decks,
              ...own.decks,
              ...(island.info.id === "island1"
                ? [
                    krakenPier(),
                    // (la navette de l'archipel)
                    ...ferryDecks(),
                    shipDeck(),
                    ...canyonDecks(),
                    ...brumevaseDecks(),
                    ...golfDecks(),
                    // (dessinés par torii/torii-view.ts)
                    ...toriisDecks(),
                    ...cargoDecks(),
                    ...sandwormDecks(),
                    ...canopyDecks(),
                    // (dessinés par orrery/orrery-view.ts)
                    ...orreryDecks(),
                    ...damDecks(),
                    ...beachDecks(),
                    // (dessinés par frogs/frogs-models.ts)
                    ...frogsDecks(),
                    // (dessinés par bayou/bayou-models.ts)
                    ...bayouDecks(),
                  ]
                : []),
            ]
          )
        : null;
  }

  /** The highest platform the kart can step onto, a ghost way of its lantern's included */
  private floorAt(x: number, y: number): PlatformFloor | null {
    let floor = this.platforms?.floor(x, y, this.level) ?? null;
    const built = this.built?.floor(x, y, this.level) ?? null;
    if (built && (!floor || built.h > floor.h)) {
      // (son numéro n'est pas celui d'une plate-forme de l'île : ni bande ni style)
      built.platform = BUILT_PLATFORM;
      floor = built;
    }
    const ghost = this.ghosts?.at(x, y, this.level) ?? null;
    return ghost && (!floor || ghost.h > floor.h) ? ghost : floor;
  }

  /**
   * The platform under the kart at (x, y), at the height attended: the highest it can
   * step onto, if over the island's ground there (a ramp's foot sunk in it: the
   * island); null: none
   */
  private perched(x: number, y: number): PlatformFloor | null {
    const floor = this.floorAt(x, y);
    return floor && floor.h >= this.groundHeight(x, y) ? floor : null;
  }

  /** An islet's ground at (x, y), at the height attended (null: none, the sea) */
  private islet(x: number, y: number): IsletSpot | null {
    return this.islets?.at(x, y, this.level) ?? null;
  }

  /** The island's ground, or an islet's over the sea */
  private groundHeight(x: number, y: number): number {
    const crag = this.cragTop(x, y);
    if (!Number.isNaN(crag)) {
      return crag;
    }
    return this.islet(x, y)?.h ?? this.island.groundHeight(x, y);
  }

  /** The top of the rock (`crags`) at (x, y), NaN: none */
  private cragTop(x: number, y: number): number {
    const crag = this.crags?.at(x, y) ?? Number.NaN;
    const nook = this.nooks?.at(x, y, this.level) ?? Number.NaN;
    if (Number.isNaN(crag)) {
      return nook;
    }
    // (sur le dôme de la Grotte engloutie, sa paroi est loin dessous)
    return nook > crag ? nook : crag;
  }

  /** On the overlay's ground at (x, y), at the height attended (a climbing lane's) */
  overlaid(x: number, y: number): boolean {
    return (
      this.overlay !== null && !Number.isNaN(this.overlay(x, y, this.level))
    );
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

  /**
   * The ground is asked for a kart at this height from now on (px): where open
   * tunnels cross, its floor is the nearest one (NaN: the first tunnel's)
   */
  attend(h: number) {
    this.level = h;
  }

  /**
   * The ground is asked for a kart just put down at (x, y) heading `rotation`
   * (degrees, to (sin, cos)): in open tunnels crossing there, on the one it faces
   * along; elsewhere, at the ground's own height
   */
  attendAlong(x: number, y: number, rotation: number) {
    const angle = (rotation * Math.PI) / 180;
    const wx = Math.sin(angle);
    const wy = Math.cos(angle);
    let best = -1;
    let floor = Number.NaN;
    for (const tunnel of this.open) {
      const p = tunnelPoint(tunnel, x, y);
      // (not a mine's gallery: under the rock a kart is put down on)
      if (tunnel.roof !== undefined || !TunnelTerrain.inBand(tunnel, p)) {
        continue;
      }
      const along =
        Math.abs(
          wx * (tunnel.b[0] - tunnel.a[0]) + wy * (tunnel.b[1] - tunnel.a[1])
        ) / p.length;
      if (along > best) {
        best = along;
        floor = tunnelFloor(tunnel, p.t, p.length);
      }
    }
    this.level = Number.isNaN(floor) ? this.island.heightAt(x, y) : floor;
  }

  /**
   * What `read` finds of the ground asked at the height `h` (a race's object, on its
   * own level where open tunnels cross); the height attended is left as it was
   */
  at<T>(h: number, read: () => T): T {
    const level = this.level;
    this.level = h;
    try {
      return read();
    } finally {
      this.level = level;
    }
  }

  /**
   * The ground a kart at (x, y), `h` high, comes to going straight to (tx, ty): read
   * step by step (PROBE_STEP px), each at the height of the one before, as the kart
   * would climb or go down to it. Asked in one go at the kart's own height, a deck
   * climbing more than PLATFORM_STEP px over that distance was not its ground there
   * any more, the island far under it was (the hub's camera looking ahead up the
   * lacets dived at the planks). `drop` (px): a step falling more than this is a
   * brink (a deck's end over the void, a jump's lip, a bank): the way stops there,
   * its height the brink's (the camera's look ahead: the road, not the void under
   * its end). The height attended is left as it was
   */
  heightToward(
    x: number,
    y: number,
    h: number,
    tx: number,
    ty: number,
    drop = Infinity
  ) {
    const steps = Math.max(
      1,
      Math.ceil(Math.hypot(tx - x, ty - y) / PROBE_STEP)
    );
    return this.at(h, () => {
      let level = h;
      for (let k = 1; k <= steps; k++) {
        this.level = level;
        const next = this.rideAt(
          x + ((tx - x) * k) / steps,
          y + ((ty - y) * k) / steps
        );
        if (level - next > drop) {
          break;
        }
        level = next;
      }
      return level;
    });
  }

  /** The kart at (x, y), `h` its height (px), on the ground or not */
  follow(x: number, y: number, h: number, airborne: boolean) {
    this.level = h;
    const tunnels = this.tunnels;
    const on = airborne || this.inside >= 0 ? null : this.perched(x, y);
    this.platform = on && !on.rim ? on.platform : -1;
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
      // (a mine's galleries are open: no entering)
      if (tunnel.roof !== undefined) {
        return;
      }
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
      // (past a shut end, a gallery's floor is the next gallery's, end to end: not
      // its own drawn on — the prelude's, a step or a jump where the slope changes)
      if (
        TunnelTerrain.inBand(tunnel, p) &&
        !TunnelTerrain.pastShutEnd(tunnel, p)
      ) {
        return [tunnel, p];
      }
    }
    // (the open tunnels: one alone, or of those crossing here the floor nearest
    // the height asked at)
    let found: [IslandTunnel, TunnelPoint] | null = null;
    let apart = Infinity;
    for (const open of this.open) {
      const p = tunnelPoint(open, x, y);
      if (!TunnelTerrain.inBand(open, p)) {
        continue;
      }
      const floor = tunnelFloor(open, p.t, p.length);
      // (a mine's gallery: not for a kart on the rock over it)
      if (open.roof !== undefined && this.level > floor + open.roof) {
        continue;
      }
      const off =
        (Number.isNaN(this.level) ? 0 : Math.abs(floor - this.level)) +
        (TunnelTerrain.pastShutEnd(open, p) ? PAST_SHUT : 0);
      if (!found || off < apart) {
        found = [open, p];
        apart = off;
      }
    }
    return found;
  }

  /** On a gallery's apron beyond one of its shut ends (its rock: the next one's) */
  private static pastShutEnd(tunnel: IslandTunnel, p: TunnelPoint): boolean {
    const shut = tunnel.shut;
    return (
      !!shut &&
      tunnel.roof !== undefined &&
      ((p.t < 0 && shut[0]) || (p.t > p.length && shut[1]))
    );
  }

  private static inBand(tunnel: IslandTunnel, p: TunnelPoint): boolean {
    return (
      Math.abs(p.s) <= tunnel.width &&
      p.t >= -TUNNEL_APRON &&
      p.t <= p.length + TUNNEL_APRON
    );
  }

  /**
   * In an `open` tunnel's band at (x, y), or within `reach` px out of one of its
   * portals: a tunnel through a rock standing in the water, a bridge at each end (no
   * ground to come back to after a fall)
   */
  openNear(x: number, y: number, reach: number): boolean {
    return this.open.some((tunnel) => {
      const p = tunnelPoint(tunnel, x, y);
      return (
        tunnel.roof === undefined &&
        Math.abs(p.s) <= tunnel.width &&
        p.t >= -reach &&
        p.t <= p.length + reach
      );
    });
  }

  /**
   * The point of an `open` tunnel's axis, drawn on `reach` px past its portals (a
   * passage through a rock in the water: Valhalla's, a straight bridge out of each
   * portal along it), abreast of (x, y) if (x, y) is within `half` px of it, and the
   * axis' way (a unit vector, portal a to b); null elsewhere
   */
  passageAxis(
    x: number,
    y: number,
    reach: number,
    half: number
  ): { x: number; y: number; ux: number; uy: number } | null {
    for (const tunnel of this.open) {
      const p = tunnelPoint(tunnel, x, y);
      if (
        tunnel.roof === undefined &&
        Math.abs(p.s) <= half &&
        p.t >= -reach &&
        p.t <= p.length + reach
      ) {
        const ux = (tunnel.b[0] - tunnel.a[0]) / p.length;
        const uy = (tunnel.b[1] - tunnel.a[1]) / p.length;
        return {
          x: tunnel.a[0] + ux * p.t,
          y: tunnel.a[1] + uy * p.t,
          ux,
          uy,
        };
      }
    }
    return null;
  }

  /**
   * On a platform or a deck at (x, y), at the height attended: over whatever the
   * island has there (a gulf, the water)
   */
  perchedAt(x: number, y: number): boolean {
    return this.perched(x, y) !== null;
  }

  /** Under a tunnel's vault at (x, y): in its tube (no rain there, a road) */
  sheltered(x: number, y: number): boolean {
    if (this.covered) {
      return true;
    }
    const at = this.within(x, y);
    if (!at) {
      return false;
    }
    if (at[1].t >= 0 && at[1].t <= at[1].length) {
      return true;
    }
    // (galleries end to end, the prelude's: the apron of one, on the same floor,
    // over the tube of the next)
    return this.open.some((tunnel) => {
      if (tunnel === at[0]) {
        return false;
      }
      const p = tunnelPoint(tunnel, x, y);
      if (Math.abs(p.s) > tunnel.width || p.t < 0 || p.t > p.length) {
        return false;
      }
      const floor = tunnelFloor(tunnel, p.t, p.length);
      return (
        Number.isNaN(this.level) ||
        (this.level >= floor - TUNNEL_LEVEL &&
          this.level <= floor + (tunnel.roof ?? Infinity))
      );
    });
  }

  /**
   * A kart at height `h` over (x, y) clears what stands there (the island's props'
   * solids lower than it), not in a tunnel nor on a platform
   */
  passOver(x: number, y: number, h: number): boolean {
    const wall = this.isletWall(x, y);
    if (wall) {
      return h === Infinity || h > (wall.top ?? Infinity);
    }
    return (
      !this.overlaid(x, y) &&
      !this.within(x, y) &&
      !this.islet(x, y) &&
      Number.isNaN(this.cragTop(x, y)) &&
      this.platformGround(x, y) === this.island.ground(x, y) &&
      this.island.passOver(x, y, h)
    );
  }

  /** An islet's wall at (x, y), not under a platform the kart is on (null: none) */
  private isletWall(x: number, y: number): IsletSpot | null {
    const spot = this.perched(x, y) ? null : this.islet(x, y);
    return spot?.wall ? spot : null;
  }

  /** The island's props' solids' top at (x, y), not in a tunnel nor on a platform */
  solidTop(x: number, y: number): number {
    const wall = this.isletWall(x, y);
    if (wall) {
      return wall.top ?? -Infinity;
    }
    return this.passOver(x, y, Infinity)
      ? this.island.solidTop(x, y)
      : -Infinity;
  }

  /** The ground's speed factor at (x, y) under the island's props' solids */
  groundUnderProps(x: number, y: number): number {
    if (this.isletWall(x, y)) {
      return ISLET_GROUND;
    }
    return this.passOver(x, y, Infinity)
      ? this.island.groundUnderProps(x, y)
      : this.ground(x, y);
  }

  /**
   * Un tracé posé par le jeu (tiny/tiny-course.ts, le circuit miniature) : la part de
   * vitesse du sol là, NaN ailleurs
   */
  trail: ((x: number, y: number) => number) | null = null;

  /** On the lava at (x, y), no floor, deck nor platform over it */
  onLava(x: number, y: number): boolean {
    return (
      this.island.inside(x, y) &&
      (this.island.attrAt(x, y) & ATTR_LAVA) !== 0 &&
      this.island.isWater(x, y) &&
      !this.floored(x, y)
    );
  }

  ground(x: number, y: number): number {
    if (this.crust && this.onLava(x, y)) {
      return LAVA_GROUND;
    }
    if (this.overlaid(x, y)) {
      return this.island.info.roadGround;
    }
    const trail = this.trail?.(x, y) ?? Number.NaN;
    if (!Number.isNaN(trail) && !this.perched(x, y)) {
      return trail;
    }
    const at = this.within(x, y);
    if (!at) {
      return this.platformGround(x, y);
    }
    const [tunnel, p] = at;
    if (tunnel.roof !== undefined) {
      return this.galleryGround(x, y, tunnel, p);
    }
    // (in the tube: its lane, walls beyond; at its mouths, the lane up to the wings)
    const inTube = p.t >= 0 && p.t <= p.length;
    if (!inTube && tunnel.open) {
      // (out of an open tunnel's portal: the island's ground, its portal's wings)
      return this.island.ground(x, y);
    }
    const lane = inTube ? tunnel.half : MOUTH_HALF;
    return Math.abs(p.s) <= lane ? this.island.info.roadGround : 0;
  }

  /**
   * The ground in a mine's gallery (`roof`): a road on the lane of any gallery there
   * at its floor (a junction, a room off a gallery), out of its open end the island's
   * (its mouth's bank), else the rock (a wall)
   */
  private galleryGround(
    x: number,
    y: number,
    tunnel: IslandTunnel,
    p: TunnelPoint
  ): number {
    const floor = tunnelFloor(tunnel, p.t, p.length);
    for (const gallery of this.open) {
      if (
        gallery.roof === undefined ||
        (gallery.lock !== undefined && this.locks.has(gallery.lock))
      ) {
        continue;
      }
      const q = tunnelPoint(gallery, x, y);
      if (
        Math.abs(q.s) <= gallery.half &&
        q.t >= 0 &&
        q.t <= q.length &&
        Math.abs(tunnelFloor(gallery, q.t, q.length) - floor) <= TUNNEL_LEVEL
      ) {
        return this.island.info.roadGround;
      }
    }
    const shut = tunnel.shut ?? [false, false];
    const out = (p.t < 0 && !shut[0]) || (p.t > p.length && !shut[1]);
    return out ? this.island.ground(x, y) : 0;
  }

  /**
   * The ground out of the tunnels: a platform's lane (a road, whatever is under
   * it), its rim (a wall); under a platform too low to pass, a wall; else the
   * island's
   */
  private platformGround(x: number, y: number): number {
    if (!Number.isNaN(this.cragTop(x, y))) {
      return CRAG_GROUND;
    }
    const { platforms, built } = this;
    if (!platforms && !built) {
      return this.island.ground(x, y);
    }
    const on = this.perched(x, y);
    if (on) {
      const rim = on.rim && !(this.gliding && this.level > on.h + RIM_GLIDE);
      return rim || this.perches?.(x, y, this.level)
        ? 0
        : this.island.info.roadGround;
    }
    const islet = this.islet(x, y);
    if (islet) {
      return islet.wall ? 0 : ISLET_GROUND;
    }
    // (under a deck: its piers)
    if (platforms?.pier(x, y, this.level) || built?.pier(x, y, this.level)) {
      return 0;
    }
    const height = this.island.groundHeight(x, y);
    const over = Math.min(
      platforms?.over(x, y, this.level) ?? Infinity,
      built?.over(x, y, this.level) ?? Infinity
    );
    if (
      over !== Infinity &&
      over - Math.max(this.level, height) < PLATFORM_HEADROOM
    ) {
      return 0;
    }
    // (a prop's shape under the relief there, a half tunnel's rock in its slope: its
    // solid is not in the way)
    return this.island.ground(x, y, !platforms?.buried(x, y, height));
  }

  /** On a tunnel's floor, a climbing lane's or a platform's: not the island's ground */
  private floored(x: number, y: number): boolean {
    return (
      this.within(x, y) !== null ||
      this.overlaid(x, y) ||
      this.perched(x, y) !== null ||
      !Number.isNaN(this.cragTop(x, y)) ||
      this.islet(x, y) !== null
    );
  }

  /** Une langue de glace sous (x, y) (progression/studs.ts), null : aucune sur cette île */
  frozen: ((x: number, y: number) => boolean) | null = null;

  /** De la glace sous les roues : celle de l'île, ou une langue */
  icyAt(x: number, y: number): boolean {
    return (
      !!this.frozen?.(x, y) || (!this.floored(x, y) && this.island.isIce(x, y))
    );
  }

  gripAt(x: number, y: number): number {
    if (this.frozen?.(x, y)) {
      return ICE_GRIP;
    }
    return this.floored(x, y) ? 1 : this.island.gripAt(x, y);
  }

  isWater(x: number, y: number): boolean {
    if (this.crust && this.onLava(x, y)) {
      return false;
    }
    return this.floored(x, y) ? false : this.island.isWater(x, y);
  }

  /** Out on the sea (Island.isSea), not on a floor over it */
  isSea(x: number, y: number): boolean {
    return this.floored(x, y) ? false : this.island.isSea(x, y);
  }

  wadeAt(x: number, y: number): number {
    return this.floored(x, y) ? 0 : this.island.wadeAt(x, y);
  }

  waterDepth(x: number, y: number): number {
    if (this.floored(x, y)) {
      return 0;
    }
    const depth = this.island.waterDepth(x, y);
    const over =
      (this.flood?.(x, y) ?? Number.NaN) - this.island.groundHeight(x, y);
    return over > 0 ? Math.max(depth, Math.min(1, over / FLOOD_FULL)) : depth;
  }

  rideAt(x: number, y: number): number {
    const over = this.overlay?.(x, y, this.level) ?? Number.NaN;
    if (!Number.isNaN(over)) {
      return over;
    }
    const at = this.within(x, y);
    if (at) {
      return tunnelFloor(at[0], at[1].t, at[1].length);
    }
    const dry = this.groundHeight(x, y);
    const water = this.flood?.(x, y) ?? Number.NaN;
    const ground =
      water > dry || (this.floodSea && !Number.isNaN(water)) ? water : dry;
    const floor = this.floorAt(x, y);
    return floor && floor.h >= ground ? floor.h : ground;
  }

  /** The city's sidewalk under a kart (not in a tunnel, nor on a platform over it) */
  curbAt(x: number, y: number): number {
    const lift = this.island.streets?.lift(x, y) ?? 0;
    return lift > 0 &&
      !this.overlaid(x, y) &&
      !this.within(x, y) &&
      !this.perched(x, y)
      ? lift
      : 0;
  }

  /** The ground as seen: a sidewalk's top in the city (what is put down on it) */
  heightAt(x: number, y: number): number {
    return this.rideAt(x, y) + this.curbAt(x, y);
  }
}

/**
 * The chase camera behind a kart gone into a tube whose mouth is cut in a cliff (the
 * prelude's tunnel under the sea): its face rises a few px before the portal, over
 * the floor read on its apron, and the camera trailing outside would be in the rock,
 * the ground seen from under it for an image. How far (px) to pull the camera at
 * (cx, cy), `cz` high, toward the kart at (kx, ky) along their line, until its point
 * is in the tube (`inTube`) or the island's ground there (`groundAt`) is `clear` px
 * under it: 0 where it already is (anywhere out of such a mouth). The kart itself
 * still under the cliff's face (on the portal): on past it, `beyond` px at most (the
 * camera a step ahead of it for an image or two); none found: the kart's point
 */
export function mouthPull(
  inTube: (x: number, y: number) => boolean,
  groundAt: (x: number, y: number) => number,
  kx: number,
  ky: number,
  cx: number,
  cy: number,
  cz: number,
  clear: number,
  beyond = 6
): number {
  const length = Math.hypot(kx - cx, ky - cy);
  if (length < 0.001) {
    return 0;
  }
  const steps = Math.ceil(length + beyond);
  for (let k = 0; k <= steps; k++) {
    const d = Math.min(length + beyond, k);
    const t = d / length;
    const x = cx + (kx - cx) * t;
    const y = cy + (ky - cy) * t;
    if (inTube(x, y) || groundAt(x, y) <= cz - clear) {
      return d;
    }
  }
  return length;
}
