import { EXTRAPOLATE_MAX, INTERP_DELAY } from "./multi-config";
import { KartState } from "./multi-protocol";

/** A remote kart where it is drawn now */
export interface KartSample {
  x: number;
  y: number;
  z: number;
  rotation: number;
  speed: number;
  turn: number;
  flags: number;
}

/** States kept per kart (~1 s at 15 Hz) */
const KEPT = 16;
/**
 * The other's clock against ours: the smallest gap seen (the fastest message), let
 * slowly grow again (this much per ms) so that a lucky one doesn't stay the rule
 */
const OFFSET_RELAX = 0.002;
/**
 * Two states farther apart than any kart goes (map px a ms): it was put elsewhere (a
 * round's start, a swap), drawn there at once, not flying across the map
 */
const JUMP = 0.6;

/** The shortest way from one angle to another (deg, -180..180) */
function angleDelta(from: number, to: number): number {
  return ((((to - from) % 360) + 540) % 360) - 180;
}

/**
 * A remote kart's states as they come (stamped with the sender's clock), drawn a
 * little in the past (INTERP_DELAY): between the two states around that moment,
 * smoothly; past the last one, carried on along its heading a short while
 * (EXTRAPOLATE_MAX), then stopped there.
 */
export class KartBuffer {
  private readonly states: KartState[] = [];
  /** Our clock minus the sender's (ms), as best known */
  private offset = Number.NaN;
  private relaxedAt = 0;

  /** A state received at `now` (our clock, ms) */
  push(state: KartState, now: number) {
    const gap = now - state[0];
    if (Number.isNaN(this.offset) || gap < this.offset) {
      this.offset = gap;
    } else {
      this.offset += Math.min(
        gap - this.offset,
        (now - this.relaxedAt) * OFFSET_RELAX
      );
    }
    this.relaxedAt = now;
    const last = this.states.at(-1);
    if (last && state[0] <= last[0]) {
      // (late or repeated: a newer one is already there; the sender started again:
      // the old ones dropped)
      if (last[0] - state[0] < 5000) {
        return;
      }
      this.states.length = 0;
      this.offset = gap;
    }
    this.states.push(state);
    if (this.states.length > KEPT) {
      this.states.shift();
    }
  }

  get empty(): boolean {
    return this.states.length === 0;
  }

  /** The last state received (its time on our clock), or null */
  lastHeard(): number | null {
    const last = this.states.at(-1);
    return last ? last[0] + this.offset : null;
  }

  /** The kart as drawn at `now` (our clock, ms): false when nothing came yet */
  sample(now: number, out: KartSample): boolean {
    const states = this.states;
    if (states.length === 0) {
      return false;
    }
    const at = now - this.offset - INTERP_DELAY;
    const last = states.at(-1);
    if (at >= last[0] || states.length === 1) {
      // (past the last one: carried on along its heading, a short while)
      const ahead = Math.min(Math.max(0, at - last[0]), EXTRAPOLATE_MAX);
      const previous = states.at(-2);
      let vx = 0;
      let vy = 0;
      let vz = 0;
      if (previous && last[0] > previous[0]) {
        const dt = last[0] - previous[0];
        vx = (last[1] - previous[1]) / dt;
        vy = (last[2] - previous[2]) / dt;
        vz = (last[3] - previous[3]) / dt;
        if (Math.hypot(vx, vy) > JUMP) {
          vx = vy = vz = 0;
        }
      }
      out.x = last[1] + vx * ahead;
      out.y = last[2] + vy * ahead;
      out.z = last[3] + vz * ahead;
      this.copyRest(last, out);
      return true;
    }
    let index = states.length - 2;
    while (index > 0 && states[index][0] > at) {
      index--;
    }
    const a = states[index];
    const b = states[index + 1];
    const span = b[0] - a[0];
    const jumped = Math.hypot(b[1] - a[1], b[2] - a[2]) > JUMP * span;
    const share = span > 0 ? Math.min(1, Math.max(0, (at - a[0]) / span)) : 1;
    const k = jumped && share < 1 ? 0 : share;
    out.x = a[1] + (b[1] - a[1]) * k;
    out.y = a[2] + (b[2] - a[2]) * k;
    out.z = a[3] + (b[3] - a[3]) * k;
    out.rotation = (a[4] + angleDelta(a[4], b[4]) * k + 360) % 360;
    out.speed = a[5] + (b[5] - a[5]) * k;
    out.turn = a[6] + angleDelta(a[6], b[6]) * k;
    out.flags = k < 0.5 ? a[7] : b[7];
    return true;
  }

  clear() {
    this.states.length = 0;
    this.offset = Number.NaN;
  }

  private copyRest(state: KartState, out: KartSample) {
    out.rotation = state[4];
    out.speed = state[5];
    out.turn = state[6];
    out.flags = state[7];
  }
}
