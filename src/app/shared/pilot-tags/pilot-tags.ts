import { Camera, Vector3 } from "three";
import { Racer } from "../../engine/models/racer";
import { pilotLook, portraitUrl } from "../../engine/kart3d/kart3d-looks";
import { METRES_PER_PX } from "../speedometer/speedometer";
import { newPin, pinToScreen } from "../arena-hud/screen-pin";
import type { ArcBox } from "../hearts-arc/hearts-arc";

/**
 * The pilots' tags over the karts (the Pencil mock-up « 13 · Arènes », section 11):
 * the avatar ringed in the pilot's colour and its name; close, its place in a race,
 * its hearts in a battle, ⚑ when it carries the flag, its team's colour at the flag;
 * far, the avatar alone; about the same size on the screen (70 % to 105 %); out of
 * view, a rival closer than 60 m pinned on the edge with an arrow and its distance;
 * very close (under 8 m) it fades away; behind a wall, half see-through; never over
 * the player's kart nor its hearts' arc (a Bataille: pushed up over it); 7 at most;
 * overlapping tags pushed apart (the nearest in front).
 *
 * The DOM (pilot-tags.component.ts: 7 tags made once) is only moved: transform and
 * opacity each frame, its texts and picture when its kart changes. Nothing allocated
 * per frame but the transforms' strings (written only when they move).
 */

/** What a tag shows beside the name, from the game (null: nothing) */
export interface PilotTagsHost {
  /** Its place in a race */
  place?(racer: Racer): number | null;
  /** Its hearts in a battle */
  hearts?(racer: Racer): number | null;
  /** It carries the flag */
  carrying?(racer: Racer): boolean;
  /** Its team's colour ("#rrggbb"), instead of its pilot's */
  team?(racer: Racer): string | null;
  /** A wall between the player and it (map px); absent: never */
  hidden?(fromX: number, fromY: number, toX: number, toY: number): boolean;
}

export type PilotLabels = "all" | "far" | "none";

/** Tags at most */
export const TAG_SLOTS = 7;
/** Closer than this (m): avatar + name (+ place, hearts); farther, the avatar alone */
export const TAG_NEAR = 30;
/** Out of view, pinned on the edge closer than this (m) */
export const TAG_EDGE_RANGE = 60;
/** Faded out under TAG_GONE (m), whole from TAG_FADE */
export const TAG_GONE = 6;
export const TAG_FADE = 9;
/** Its scale: 105 % close, 70 % this far (m) and beyond */
export const TAG_SCALE_NEAR = 1.05;
export const TAG_SCALE_FAR = 0.7;
const SCALE_FROM = 8;
const SCALE_TO = 80;
/** Over the kart (world units over its base) */
const OVER_KART = 7;
/** The pinned tags' margin from the screen's edges (px) */
const EDGE_MARGIN = 40;
/** A tag's size at scale 1 (px), to push apart those overlapping */
const NEAR_WIDTH = 104;
const FAR_WIDTH = 22;
const TAG_HEIGHT = 30;

/** A tag's scale, `metres` away */
export function tagScale(metres: number): number {
  const t = Math.min(
    1,
    Math.max(0, (metres - SCALE_FROM) / (SCALE_TO - SCALE_FROM))
  );
  return TAG_SCALE_NEAR + (TAG_SCALE_FAR - TAG_SCALE_NEAR) * t;
}

/** A tag's opacity, `metres` away (fading out very close) */
export function tagFade(metres: number): number {
  return Math.min(1, Math.max(0, (metres - TAG_GONE) / (TAG_FADE - TAG_GONE)));
}

/** How a kart is shown: "near" (avatar + name), "far" (avatar), "edge" (pinned), null */
export type TagKind = "near" | "far" | "edge" | null;

export function tagKind(
  metres: number,
  inView: boolean,
  labels: PilotLabels
): TagKind {
  if (labels === "none") {
    return null;
  }
  if (!inView) {
    return labels === "all" && metres < TAG_EDGE_RANGE ? "edge" : null;
  }
  if (metres < TAG_GONE) {
    return null;
  }
  if (metres < TAG_NEAR) {
    return labels === "all" ? "near" : null;
  }
  return "far";
}

/**
 * Pushes up over the player's hearts' arc (`avoid`, layer px) the tags in view
 * overlapping it (their boxes centred on x, bottom on y); `ys` changed in place.
 */
export function clearArc(
  count: number,
  xs: readonly number[],
  ys: number[],
  widths: readonly number[],
  heights: readonly number[],
  kinds: readonly TagKind[],
  avoid: ArcBox
) {
  for (let i = 0; i < count; i++) {
    if (kinds[i] === "edge") {
      continue;
    }
    const half = widths[i] / 2;
    const overlapX = xs[i] + half > avoid.left && xs[i] - half < avoid.right;
    const overlapY = ys[i] > avoid.top && ys[i] - heights[i] < avoid.bottom;
    if (overlapX && overlapY) {
      ys[i] = avoid.top - 2;
    }
  }
}

/**
 * Pushes apart the tags overlapping (their boxes centred on x, bottom on y): the
 * nearest first stays, each next one goes up over those it overlaps. `order` gives
 * them nearest first; `ys` changed in place.
 */
export function spreadTags(
  count: number,
  order: readonly number[],
  xs: readonly number[],
  ys: number[],
  widths: readonly number[],
  heights: readonly number[]
) {
  for (let a = 1; a < count; a++) {
    const i = order[a];
    for (let pass = 0; pass < count; pass++) {
      let moved = false;
      for (let b = 0; b < a; b++) {
        const j = order[b];
        const apartX = Math.abs(xs[i] - xs[j]) < (widths[i] + widths[j]) / 2;
        const top = ys[j] - heights[j];
        const overlapY = ys[i] > top && ys[i] - heights[i] < ys[j];
        if (apartX && overlapY) {
          ys[i] = top - 2;
          moved = true;
        }
      }
      if (!moved) {
        break;
      }
    }
  }
}

/** One tag's elements and what they show now (written only when it changes) */
interface Slot {
  root: HTMLElement;
  pill: HTMLElement;
  face: HTMLImageElement;
  place: HTMLElement;
  name: HTMLElement;
  info: HTMLElement;
  dist: HTMLElement;
  racer: Racer | null;
  kind: TagKind;
  color: string;
  placeN: number;
  hearts: number;
  flag: boolean;
  metres: number;
  x: number;
  y: number;
  scale: number;
  opacity: number;
  toward: number;
  z: number;
}

export class PilotTags {
  private readonly slots: Slot[];
  private readonly at = new Vector3();
  private readonly pin = newPin();
  private readonly avoid: ArcBox = { left: 0, top: 0, right: 0, bottom: 0 };
  // The candidates of a frame (grown when there are more karts, never per frame)
  private racers: (Racer | null)[] = [];
  private metres: number[] = [];
  private xs: number[] = [];
  private ys: number[] = [];
  private kinds: TagKind[] = [];
  private towards: number[] = [];
  private widths: number[] = [];
  private heights: number[] = [];
  private order: number[] = [];
  private slotOf: number[] = [];
  private cleared = false;

  constructor(private readonly layer: HTMLElement) {
    this.slots = [...layer.querySelectorAll<HTMLElement>(".tag")].map(
      (root) => ({
        root,
        pill: root.querySelector(".pill") as HTMLElement,
        face: root.querySelector(".face") as HTMLImageElement,
        place: root.querySelector(".place") as HTMLElement,
        name: root.querySelector(".name") as HTMLElement,
        info: root.querySelector(".info") as HTMLElement,
        dist: root.querySelector(".dist") as HTMLElement,
        racer: null,
        kind: null,
        color: "",
        placeN: -1,
        hearts: -1,
        flag: false,
        metres: -1,
        x: Number.NaN,
        y: Number.NaN,
        scale: -1,
        opacity: -1,
        toward: Number.NaN,
        z: -1,
      })
    );
  }

  /** All hidden (the race over, the setting « Aucun ») */
  clear() {
    if (this.cleared) {
      return;
    }
    this.cleared = true;
    for (const slot of this.slots) {
      this.hide(slot);
    }
  }

  /**
   * Each frame: the karts' tags placed. `box` the canvas's client rect; the karts' 3D
   * objects (racer.design.obj) already placed for the frame; `arc` the player's hearts'
   * arc on the screen (client px; null: none), kept clear.
   */
  update(
    camera: Camera,
    box: DOMRect,
    racers: readonly Racer[],
    player: Racer,
    labels: PilotLabels,
    game: PilotTagsHost,
    arc: ArcBox | null = null
  ) {
    if (labels === "none") {
      this.clear();
      return;
    }
    this.cleared = false;
    const host = this.layer.getBoundingClientRect();
    this.grow(racers.length);
    // The candidates: their distance, place on the screen, kind
    let count = 0;
    for (const racer of racers) {
      const obj = racer.design?.obj;
      if (racer === player || !obj || !obj.visible || racer.outAt >= 0) {
        continue;
      }
      const metres =
        Math.hypot(racer.x - player.x, racer.y - player.y) * METRES_PER_PX;
      const at = this.at
        .set(obj.position.x, obj.position.y, obj.position.z + OVER_KART)
        .project(camera);
      const pin = pinToScreen(
        at.x,
        at.y,
        at.z,
        box,
        host,
        EDGE_MARGIN,
        this.pin
      );
      const kind = tagKind(metres, !pin.out, labels);
      if (!kind) {
        continue;
      }
      const scale = kind === "edge" ? 1 : tagScale(metres);
      this.racers[count] = racer;
      this.metres[count] = metres;
      this.xs[count] = pin.x;
      this.ys[count] = pin.y;
      this.kinds[count] = kind;
      this.towards[count] = pin.toward;
      this.widths[count] = (kind === "near" ? NEAR_WIDTH : FAR_WIDTH) * scale;
      this.heights[count] = TAG_HEIGHT * scale;
      this.order[count] = count;
      count++;
    }
    // The nearest first (insertion sort: a handful of karts)
    const order = this.order;
    for (let a = 1; a < count; a++) {
      const i = order[a];
      let b = a - 1;
      while (b >= 0 && this.metres[order[b]] > this.metres[i]) {
        order[b + 1] = order[b];
        b--;
      }
      order[b + 1] = i;
    }
    const shown = Math.min(count, this.slots.length);
    if (arc) {
      // (the arc in the layer's px)
      const avoid = this.avoid;
      avoid.left = arc.left - host.left;
      avoid.right = arc.right - host.left;
      avoid.top = arc.top - host.top;
      avoid.bottom = arc.bottom - host.top;
      clearArc(
        count,
        this.xs,
        this.ys,
        this.widths,
        this.heights,
        this.kinds,
        avoid
      );
    }
    // (the pinned ones keep their place on the edge: only those in view pushed apart)
    spreadTags(shown, order, this.xs, this.ys, this.widths, this.heights);
    // Each kart shown keeps its tag; the others take the free ones
    const slotOf = this.slotOf;
    for (let a = 0; a < shown; a++) {
      slotOf[order[a]] = -1;
      for (let s = 0; s < this.slots.length; s++) {
        if (this.slots[s].racer === this.racers[order[a]]) {
          slotOf[order[a]] = s;
          break;
        }
      }
    }
    for (const slot of this.slots) {
      let used = false;
      for (let a = 0; a < shown; a++) {
        if (slotOf[order[a]] >= 0 && this.slots[slotOf[order[a]]] === slot) {
          used = true;
          break;
        }
      }
      if (!used) {
        slot.racer = null;
      }
    }
    for (let a = 0; a < shown; a++) {
      const i = order[a];
      if (slotOf[i] < 0) {
        let free = 0;
        while (this.slots[free].racer !== null) {
          free++;
        }
        slotOf[i] = free;
        this.slots[free].racer = this.racers[i];
      }
    }
    for (const slot of this.slots) {
      if (slot.racer === null) {
        this.hide(slot);
      }
    }
    for (let a = 0; a < shown; a++) {
      const i = order[a];
      const racer = this.racers[i] as Racer;
      const slot = this.slots[slotOf[i]];
      const kind = this.kinds[i];
      const metres = this.metres[i];
      let opacity = kind === "edge" ? 1 : tagFade(metres);
      if (
        kind !== "edge" &&
        game.hidden?.(player.x, player.y, racer.x, racer.y)
      ) {
        opacity *= 0.5;
      }
      this.write(
        slot,
        racer,
        kind,
        this.xs[i],
        this.ys[i],
        kind === "edge" ? 1 : tagScale(metres),
        opacity,
        this.towards[i],
        metres,
        TAG_SLOTS - a,
        game
      );
    }
    for (let i = 0; i < count; i++) {
      this.racers[i] = null;
    }
  }

  private grow(n: number) {
    while (this.racers.length < n) {
      this.racers.push(null);
      this.metres.push(0);
      this.xs.push(0);
      this.ys.push(0);
      this.kinds.push(null);
      this.towards.push(0);
      this.widths.push(0);
      this.heights.push(0);
      this.order.push(0);
      this.slotOf.push(-1);
    }
  }

  private hide(slot: Slot) {
    if (slot.kind !== null || slot.opacity !== 0) {
      slot.kind = null;
      slot.opacity = 0;
      slot.root.style.visibility = "hidden";
    }
  }

  private write(
    slot: Slot,
    racer: Racer,
    kind: TagKind,
    x: number,
    y: number,
    scale: number,
    opacity: number,
    toward: number,
    metres: number,
    z: number,
    game: PilotTagsHost
  ) {
    const root = slot.root;
    if (slot.kind === null) {
      root.style.visibility = "visible";
    }
    if (slot.kind !== kind) {
      root.classList.toggle("near", kind === "near");
      root.classList.toggle("far", kind === "far");
      root.classList.toggle("edge", kind === "edge");
      slot.kind = kind;
    }
    // Its kart: its face, its name, its colour (the team's at the flag)
    if (slot.name.dataset["id"] !== racer.name) {
      slot.name.dataset["id"] = racer.name;
      slot.name.textContent = racer.name;
      slot.face.src = portraitUrl(racer.driver.id);
      slot.placeN = -1;
      slot.hearts = -1;
      slot.color = "";
    }
    const color = game.team?.(racer) ?? pilotLook(racer.driver.id).color;
    if (slot.color !== color) {
      slot.color = color;
      root.style.setProperty("--c", color);
    }
    const place = game.place?.(racer) ?? 0;
    if (slot.placeN !== place) {
      slot.placeN = place;
      slot.place.textContent = place > 0 ? String(place) : "";
    }
    const hearts = game.hearts?.(racer) ?? -1;
    const flag = game.carrying?.(racer) ?? false;
    if (slot.hearts !== hearts || slot.flag !== flag) {
      slot.hearts = hearts;
      slot.flag = flag;
      slot.info.textContent =
        (flag ? "⚑" : "") + (hearts > 0 ? "♥".repeat(hearts) : "");
    }
    if (kind === "edge") {
      const rounded = Math.round(metres);
      if (slot.metres !== rounded) {
        slot.metres = rounded;
        slot.dist.textContent = `${rounded} m`;
      }
      const way = Math.round(toward);
      if (slot.toward !== way) {
        slot.toward = way;
        root.style.setProperty("--toward", `${way}deg`);
      }
    }
    if (
      Math.abs(slot.x - x) > 0.4 ||
      Math.abs(slot.y - y) > 0.4 ||
      Math.abs(slot.scale - scale) > 0.005
    ) {
      slot.x = x;
      slot.y = y;
      slot.scale = scale;
      root.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${scale.toFixed(3)})`;
    }
    if (Math.abs(slot.opacity - opacity) > 0.02) {
      slot.opacity = opacity;
      root.style.opacity = opacity.toFixed(2);
    }
    if (slot.z !== z) {
      slot.z = z;
      root.style.zIndex = String(z);
    }
  }
}
