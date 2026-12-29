import { Camera, Vector3 } from "three";
import type { IslandNpc } from "./island";

/*
 * The talking characters (PNJ): a speech bubble over the head of the one the kart
 * comes near (tools/hub/npcs.py lays them, island.json's `npcs` lists them). Only the
 * bubble for now: nothing to press, no choice. The hub's page holds the bubble
 * (pages/hub/hub-talk); the hub moves it each frame (HubService.aimTalk: its style's
 * transform, no change detection), and says which character speaks and whether it
 * shows (a signal, changed only when that changes).
 */

/** The bubble appears within this distance of the kart (map px)... */
export const TALK_NEAR = 220;
/** ...and fades out beyond this one (the gap: no flicker on its edge) */
export const TALK_FAR = 260;
/** Another character this much nearer than the one speaking takes the bubble (px) */
export const TALK_SWITCH = 40;
/** The bubble's anchor this far over the head's top (px, world) */
export const TALK_OVER = 1;
/** The head this far inside the screen's edge at least (share of its half size) */
export const TALK_EDGE = 0.92;
/** The ground between the eye and the head looked at in this many points */
export const TALK_SIGHT_STEPS = 10;
/** The ground hides the head when it rises this far over the line of sight (px) */
export const TALK_SIGHT_TOLERANCE = 1.5;

/** What the bubble shows: who speaks, what, whether it shows (else fading out) */
export interface HubTalkShown {
  npc: IslandNpc;
  line: string;
  /** The line in English (the French one when it has none) */
  lineEn: string;
  on: boolean;
}

/** A point of the screen (CSS px, the page's) */
export interface TalkPoint {
  x: number;
  y: number;
}

/** The canvas' box on the page (a DOMRect's) */
export interface TalkCanvas {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * A world point (world: x, -map y, height) on the screen: the page's px, null behind
 * the camera or out of the screen (TALK_EDGE)
 */
export function talkScreen(
  world: Vector3,
  camera: Camera,
  canvas: TalkCanvas,
  out: TalkPoint,
  scratch = new Vector3()
): TalkPoint | null {
  const at = scratch.copy(world).project(camera);
  if (
    at.z > 1 ||
    at.z < -1 ||
    Math.abs(at.x) > TALK_EDGE ||
    Math.abs(at.y) > TALK_EDGE
  ) {
    return null;
  }
  out.x = canvas.left + (at.x + 1) * 0.5 * canvas.width;
  out.y = canvas.top + (1 - at.y) * 0.5 * canvas.height;
  return out;
}

/**
 * The head seen from the eye (world points): the ground (map px: `groundAt(x, y)`)
 * nowhere over the line between them (a hill, a bank in between hides it)
 */
export function talkInSight(
  eye: Vector3,
  head: Vector3,
  groundAt: (x: number, y: number) => number
): boolean {
  for (let k = 1; k < TALK_SIGHT_STEPS; k++) {
    const t = k / TALK_SIGHT_STEPS;
    const x = eye.x + (head.x - eye.x) * t;
    const y = eye.y + (head.y - eye.y) * t;
    const z = eye.z + (head.z - eye.z) * t;
    if (groundAt(x, -y) > z + TALK_SIGHT_TOLERANCE) {
      return false;
    }
  }
  return true;
}

/**
 * Who speaks: the character nearest the kart within TALK_NEAR (kept until TALK_FAR, or
 * until another one in sight is TALK_SWITCH px nearer, or in sight when it is not),
 * its bubble on while its head is on the screen and seen; a line each time the kart
 * comes near, in turn. Hidden (a race, the pause, the cinema view): nobody near.
 */
export class HubTalk {
  /** The character near, its bubble fading in or out (null: none) */
  private near: IslandNpc | null = null;
  private shown: HubTalkShown | null = null;
  /** Each character's next line (its index) */
  private readonly turns = new Map<string, number>();
  /** The one near has something else to say (refresh()) */
  private stale = false;
  private beat: number | undefined;

  /**
   * `linesOf`: a character's lines now, if they change (the prelude's mentor: by the
   * step, in the language chosen); null: its own (island.json's)
   */
  constructor(
    readonly npcs: readonly IslandNpc[],
    private readonly linesOf: (
      npc: IslandNpc
    ) => readonly string[] | null = () => null,
    /** The distances' share (a village of tiny folk, close to one another: less) */
    private readonly reach = 1
  ) {}

  /**
   * The frame's: the kart at (x, y) (map px); `hidden`: no bubble at all; `seen`: the
   * character's head on the screen and in sight. The bubble's state now, the same
   * object as long as it does not change (null: none, nor fading out)
   */
  update(
    x: number,
    y: number,
    hidden: boolean,
    seen: (npc: IslandNpc) => boolean
  ): HubTalkShown | null {
    let near = this.near;
    if (hidden) {
      near = null;
    } else {
      // (the one near kept until TALK_FAR, unless another one in sight is TALK_SWITCH
      // px nearer, or the one near is out of sight and another one in it: the
      // hamlet's folk stand closer to one another than that, its child runs round)
      const away = (npc: IslandNpc) =>
        Math.hypot(npc.x - x, npc.y - y) / (npc.reach ?? 1);
      const kept = near ? away(near) : Infinity;
      if (kept > TALK_FAR * this.reach) {
        near = null;
      }
      const current = near;
      const around = TALK_NEAR * this.reach;
      let best = around;
      if (current) {
        best = seen(current)
          ? Math.min(around, kept - TALK_SWITCH * this.reach)
          : around;
      }
      for (const npc of this.npcs) {
        const d = away(npc);
        if (npc !== current && d <= best && (!current || seen(npc))) {
          best = d;
          near = npc;
        }
      }
    }
    if (near !== this.near || this.stale || near?.beat !== this.beat) {
      this.beat = near?.beat;
      this.near = near;
      this.stale = false;
      if (near) {
        // (the lines now: already in the language chosen; else island.json's)
        const override = this.linesOf(near);
        const lines = override ?? near.lines;
        // (new lines: from their first one)
        const key = `${near.id}|${lines[0] ?? ""}`;
        const turn = this.turns.get(key) ?? 0;
        this.turns.set(key, turn + 1);
        const line = lines[turn % Math.max(1, lines.length)] ?? "";
        this.shown = {
          npc: near,
          line,
          lineEn: override
            ? line
            : (near.linesEn?.[turn % near.linesEn.length] ?? line),
          on: false,
        };
      }
    }
    const shown = this.shown;
    if (!shown) {
      return null;
    }
    const on = !hidden && near === shown.npc && seen(shown.npc);
    if (on !== shown.on) {
      this.shown = { ...shown, on };
    }
    return this.shown;
  }

  /** The lines changed while the bubble shows (a quest taken, given back): said again */
  refresh() {
    this.stale = true;
  }

  /** Forgets the bubble (the island left, the bubble gone) */
  reset() {
    this.near = null;
    this.shown = null;
  }
}
