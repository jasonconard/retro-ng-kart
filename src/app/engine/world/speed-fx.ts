/**
 * Speed effects felt during a boost (the island, the separate races): the field of
 * view widening, the camera pulled back on a spring (the kart darts ahead, the
 * camera catches up), a short shake on the strong ones, and stylised speed lines
 * on the screen's edges (a 2D canvas laid over the game: no post-processing).
 * Cheap on phones: a few numbers per frame and, while lines show, a few dozen
 * strokes on a small canvas. On top, on the Ultra profile only (the motionBlur
 * setting), a radial motion blur on the screen's sides (render/motion-blur.ts).
 */

/** Where a boost comes from (its feel: SPEED_FX) */
export type SpeedSource =
  "light" | "drift1" | "drift2" | "item" | "pad" | "rainbow" | "comet" | "elek";

/** The speed lines' colour: white, the comet's fire, the elek ball's sparks */
export type SpeedTint = "white" | "fire" | "elek";

export interface SpeedFxLevel {
  /** The field of view widened by this much (degrees) */
  fov: number;
  /** The camera pulled back by this much (px), on a spring */
  recoil: number;
  /** The speed lines' density (0..1) */
  lines: number;
  /** The shake's amplitude when the boost fires (px; 0: none) */
  shake: number;
  /** The motion blur's strength (0..1; render/motion-blur.ts, the Ultra profile) */
  blur: number;
  tint: SpeedTint;
}

/**
 * Each source's feel (tune here). Drift level 1 / a yellow start: light; drift
 * level 2, a carrot, a burger, a green start: medium; a boost pad, the rainbow
 * flower: many lines; the comet, the elek ball: the strongest, tinted.
 */
export const SPEED_FX: Record<SpeedSource, SpeedFxLevel> = {
  light: {
    fov: 4,
    recoil: 0.4,
    lines: 0.15,
    shake: 0,
    blur: 0.2,
    tint: "white",
  },
  drift1: {
    fov: 6,
    recoil: 0.8,
    lines: 0.25,
    shake: 0,
    blur: 0.4,
    tint: "white",
  },
  drift2: {
    fov: 9,
    recoil: 1.4,
    lines: 0.5,
    shake: 0.12,
    blur: 0.65,
    tint: "white",
  },
  item: {
    fov: 9,
    recoil: 1.4,
    lines: 0.5,
    shake: 0.12,
    blur: 0.65,
    tint: "white",
  },
  pad: {
    fov: 10,
    recoil: 1.6,
    lines: 0.8,
    shake: 0.12,
    blur: 0.8,
    tint: "white",
  },
  rainbow: {
    fov: 10,
    recoil: 1.6,
    lines: 0.8,
    shake: 0.12,
    blur: 0.8,
    tint: "white",
  },
  comet: { fov: 14, recoil: 2.4, lines: 1, shake: 0.25, blur: 1, tint: "fire" },
  elek: { fov: 13, recoil: 2.2, lines: 1, shake: 0.22, blur: 1, tint: "elek" },
};

/** The FOV widening in this fast (ms), back this slowly (exponential easing) */
export const FOV_ATTACK = 140;
export const FOV_RELEASE = 450;
/** The lines appearing, fading (ms) */
const LINES_ATTACK = 120;
const LINES_RELEASE = 260;
/** The motion blur coming, going (ms): it fades out a little after the lines */
const BLUR_ATTACK = 150;
const BLUR_RELEASE = 350;
/** The recoil's spring: stiffness (1/s²), damping (1/s), the kick at the start */
export const SPRING_STIFFNESS = 90;
export const SPRING_DAMPING = 11;
const SPRING_KICK = 9;
/** The share of the recoil held while the boost lasts (the kick goes past it) */
const RECOIL_HOLD = 0.45;
/** The shake lasts this long (ms) */
export const SHAKE_TIME = 200;

/** What the boost state of a kart shows (the fields read from the Racer) */
export interface SpeedRacer {
  bonus: number;
  cometUntil: number;
  elekUntil: number;
  rainbowUntil: number;
}

/**
 * The source of a boost by its strength (racer.bonus: DRIFT_TURBOS 1.55 / 1.8,
 * the carrot and burger 1.45, a pad or a trick 1.5, the slipstream 1.3) and by
 * which item just started (`started`: the comet, the elek ball, the rainbow).
 */
export function speedSourceOf(
  bonus: number,
  started: "comet" | "elek" | "rainbow" | null
): SpeedSource | null {
  if (started) {
    return started;
  }
  if (bonus >= 1.95) {
    return "comet";
  }
  if (bonus >= 1.7) {
    return "drift2";
  }
  if (bonus >= 1.52) {
    return "drift1";
  }
  if (bonus >= 1.48) {
    return "pad";
  }
  if (bonus >= 1.4) {
    return "item";
  }
  return bonus > 1 ? "light" : null;
}

/**
 * The speed effects of one kart (the player's), followed frame after frame:
 * `update` reads its boost, then `fov`, `recoil`, `shake`, `lines` and `tint`
 * say what to show.
 */
export class SpeedFx {
  /** The field of view's widening now (degrees) */
  fov = 0;
  /** The camera pulled back now (px, can go past the hold: the spring) */
  recoil = 0;
  /** The shake's amplitude now (px) */
  shake = 0;
  /** The speed lines' density now (0..1) */
  lines = 0;
  /** The motion blur's strength now (0..1; 0: not drawn at all) */
  blur = 0;
  tint: SpeedTint = "white";
  source: SpeedSource | null = null;
  private velocity = 0;
  private shakeLeft = 0;
  private shakeAmp = 0;
  private lastBonus = 1;
  private lastComet = -1;
  private lastElek = -1;
  private lastRainbow = -1;

  /** Back to rest (a new race, a respawn) */
  reset() {
    this.fov = this.recoil = this.shake = this.lines = this.blur = 0;
    this.velocity = this.shakeLeft = this.shakeAmp = 0;
    this.source = null;
    this.lastBonus = 1;
  }

  /** The boost read off the kart (the source found when it starts), the effects eased */
  update(racer: SpeedRacer, delta: number) {
    let started: "comet" | "elek" | "rainbow" | null = null;
    if (racer.cometUntil !== this.lastComet && racer.cometUntil > 0) {
      started = "comet";
    } else if (racer.elekUntil !== this.lastElek && racer.elekUntil > 0) {
      started = "elek";
    } else if (
      racer.rainbowUntil !== this.lastRainbow &&
      racer.rainbowUntil > 0
    ) {
      started = "rainbow";
    }
    this.lastComet = racer.cometUntil;
    this.lastElek = racer.elekUntil;
    this.lastRainbow = racer.rainbowUntil;
    const bonus = racer.bonus;
    if (bonus <= 1) {
      this.source = null;
    } else if (started || bonus !== this.lastBonus) {
      const source = speedSourceOf(bonus, started);
      // (a weaker boost while a stronger one runs: kept)
      if (
        source &&
        (!this.source || SPEED_FX[source].fov >= SPEED_FX[this.source].fov)
      ) {
        this.trigger(source);
      }
    }
    this.lastBonus = bonus;
    this.step(delta);
  }

  /** A boost from this source starts: the kick, the shake */
  trigger(source: SpeedSource) {
    const fx = SPEED_FX[source];
    this.source = source;
    this.tint = fx.tint;
    this.velocity += fx.recoil * SPRING_KICK;
    if (fx.shake > 0) {
      this.shakeLeft = SHAKE_TIME;
      this.shakeAmp = fx.shake;
    }
  }

  /** The effects eased toward the current boost's (none: back to rest) */
  step(delta: number) {
    const fx = this.source ? SPEED_FX[this.source] : null;
    const fov = fx?.fov ?? 0;
    this.fov +=
      (fov - this.fov) *
      (1 - Math.exp(-delta / (fov > this.fov ? FOV_ATTACK : FOV_RELEASE)));
    const lines = fx?.lines ?? 0;
    this.lines +=
      (lines - this.lines) *
      (1 -
        Math.exp(-delta / (lines > this.lines ? LINES_ATTACK : LINES_RELEASE)));
    if (this.lines < 0.005 && lines === 0) {
      this.lines = 0;
    }
    const blur = fx?.blur ?? 0;
    this.blur +=
      (blur - this.blur) *
      (1 - Math.exp(-delta / (blur > this.blur ? BLUR_ATTACK : BLUR_RELEASE)));
    if (this.blur < 0.01 && blur === 0) {
      this.blur = 0;
    }
    // The recoil's spring (small steps: steady whatever the frame rate)
    const hold = (fx?.recoil ?? 0) * RECOIL_HOLD;
    let left = Math.min(delta, 100) / 1000;
    while (left > 0) {
      const dt = Math.min(left, 1 / 120);
      const force =
        SPRING_STIFFNESS * (hold - this.recoil) -
        SPRING_DAMPING * this.velocity;
      this.velocity += force * dt;
      this.recoil += this.velocity * dt;
      left -= dt;
    }
    this.shakeLeft = Math.max(0, this.shakeLeft - delta);
    this.shake = (this.shakeAmp * this.shakeLeft) / SHAKE_TIME;
  }
}

/** The lines kept out of the screen's middle: they start past this share of its half */
const LINES_INNER = 0.55;
/** Lines drawn at full density */
const LINES_MAX = 36;
/** The canvas drawn at this share of the screen's pixels (thin lines: enough) */
const LINES_SCALE = 0.5;

/**
 * Stylised speed lines (anime, Wind Waker): thin strokes rushing from the screen's
 * edges toward its middle, never into it (the kart stays readable). A 2D canvas
 * laid over the game, drawn only while lines show.
 */
export class SpeedLines {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly angle = new Float32Array(LINES_MAX);
  private readonly phase = new Float32Array(LINES_MAX);
  private readonly speed = new Float32Array(LINES_MAX);
  private drawn = false;
  private clock = 0;

  constructor(container: HTMLElement, zIndex = "") {
    const canvas = document.createElement("canvas");
    canvas.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
    canvas.style.zIndex = zIndex;
    container.append(canvas);
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    for (let i = 0; i < LINES_MAX; i++) {
      this.angle[i] = Math.random() * Math.PI * 2;
      this.phase[i] = Math.random();
      this.speed[i] = 2.2 + Math.random() * 1.6;
    }
  }

  /** The lines for this frame (density 0: cleared once, then nothing drawn) */
  draw(density: number, tint: SpeedTint, delta: number) {
    const ctx = this.ctx;
    if (!ctx) {
      return;
    }
    const canvas = this.canvas;
    if (density <= 0) {
      if (this.drawn) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        this.drawn = false;
      }
      return;
    }
    const w = Math.max(1, Math.round(canvas.clientWidth * LINES_SCALE));
    const h = Math.max(1, Math.round(canvas.clientHeight * LINES_SCALE));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.clearRect(0, 0, w, h);
    this.drawn = true;
    this.clock += delta / 1000;
    const cx = w / 2;
    const cy = h / 2;
    // (the ellipse through the screen's corners: the lines come from past the edges)
    const rx = cx * 1.42;
    const ry = cy * 1.42;
    const count = Math.ceil(LINES_MAX * Math.min(1, density));
    ctx.lineCap = "round";
    for (let i = 0; i < count; i++) {
      let t = this.phase[i] + this.clock * this.speed[i];
      const cycle = Math.floor(t);
      t -= cycle;
      // (each run at a new angle)
      const a = this.angle[i] + cycle * 2.399;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const outer = 1 - t * (1 - LINES_INNER) * 0.6;
      const inner = Math.max(LINES_INNER, outer - 0.18 - 0.12 * density);
      ctx.strokeStyle = lineColour(tint, i, cycle);
      ctx.globalAlpha = (0.35 + 0.45 * density) * Math.sin(Math.PI * t);
      ctx.lineWidth = 0.8 + (i % 3) * 0.5;
      ctx.beginPath();
      ctx.moveTo(cx + c * rx * outer, cy + s * ry * outer);
      ctx.lineTo(cx + c * rx * inner, cy + s * ry * inner);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  dispose() {
    this.canvas.remove();
  }
}

/** A line's colour by the tint (fire: orange and yellow; elek: yellow and blue) */
function lineColour(tint: SpeedTint, i: number, cycle: number): string {
  if (tint === "fire") {
    return (i + cycle) % 3 === 0 ? "#ffe066" : "#ff8a2a";
  }
  if (tint === "elek") {
    return (i + cycle) % 2 === 0 ? "#fff36a" : "#7ad8ff";
  }
  return "#ffffff";
}
