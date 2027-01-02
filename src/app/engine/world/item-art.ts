import {
  CanvasTexture,
  CustomBlending,
  OneMinusSrcAlphaFactor,
  SRGBColorSpace,
  SpriteMaterial,
  SrcAlphaFactor,
  Texture,
  ZeroFactor,
} from "three";

/**
 * The items' drawings in the game's ink and flat colours (the drift smoke's look:
 * kart3d/drift-fx.ts), painted once on a canvas
 */
export const INK = "#2b2540";

/** An image `size` px wide, drawn by `draw` (none without a canvas: the tests) */
export function inkTexture(
  size: number,
  draw: (c: CanvasRenderingContext2D) => void,
  height = size
): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = height;
  const c = canvas.getContext("2d");
  if (c) {
    draw(c);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** The ink sprites' material */
export const inkMaterial = (map: Texture) =>
  new SpriteMaterial({
    map,
    transparent: true,
    depthWrite: false,
    fog: false,
    // (the usual blending, but no alpha left in the image: the ink outlines of what
    // is behind are not drawn over the smoke — render/outline.ts, as the water)
    blending: CustomBlending,
    blendSrc: SrcAlphaFactor,
    blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneMinusSrcAlphaFactor,
  });

/** A puff's size (0..1) along its life: swelling, then shrinking away */
export const swell = (t: number) =>
  t <= 0 || t >= 1
    ? 0
    : t < 0.25
      ? 0.35 + t * 2.6
      : 1 - ((t - 0.25) / 0.75) ** 2;

/** A curl of wind, inked */
export const curlTexture = (color: string) =>
  inkTexture(128, (c) => {
    c.translate(64, 64);
    c.lineCap = c.lineJoin = "round";
    for (const [width, style] of [
      [24, INK],
      [13, color],
    ] as const) {
      c.strokeStyle = style;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(-52, 34);
      c.quadraticCurveTo(0, 46, 30, 18);
      for (let t = 0.6; t < 6.4; t += 0.2) {
        const r = 27 - t * 3;
        c.lineTo(14 + Math.cos(t) * r, -4 + Math.sin(t) * r);
      }
      c.stroke();
    }
  });

/** A ring, inked on both sides, its middle radius `r` and its width `w` */
function inkedRing(
  c: CanvasRenderingContext2D,
  r: number,
  w: number,
  color: string,
  dash: number[] = []
) {
  for (const [width, style] of [
    [w + 10, INK],
    [w, color],
  ] as const) {
    c.beginPath();
    c.setLineDash(style === INK ? [] : dash);
    c.lineWidth = width;
    c.strokeStyle = style;
    c.arc(128, 128, r, 0, Math.PI * 2);
    c.stroke();
  }
  c.setLineDash([]);
}

/** The lightning's mark on the ground: where it will strike, a bolt in its middle */
export const strikeMark = () =>
  inkTexture(256, (c) => {
    c.fillStyle = "rgba(43, 37, 64, 0.35)";
    c.beginPath();
    c.arc(128, 128, 112, 0, Math.PI * 2);
    c.fill();
    inkedRing(c, 112, 14, "#ffd83d");
    c.beginPath();
    for (const [x, y] of [
      [146, 62],
      [92, 138],
      [124, 138],
      [108, 196],
      [166, 116],
      [132, 116],
    ]) {
      c.lineTo(x, y);
    }
    c.closePath();
    c.lineJoin = "round";
    c.lineWidth = 12;
    c.strokeStyle = INK;
    c.stroke();
    c.fillStyle = "#fff6c9";
    c.fill();
  });

/** The ring closing in on it as the time runs out */
export const strikeTimer = () =>
  inkTexture(256, (c) => inkedRing(c, 114, 10, "#fffdf2"));

/** A cloud's colours: its rim, its light, its curl */
export interface PuffColors {
  edge: string;
  light: string;
  curl: string;
}

/** The smoke's, the fire's (the explosions', the comet's) */
export const SMOKE_PUFF: PuffColors = {
  edge: "#b9c6e0",
  light: "#fbf8f0",
  curl: "#8d95b8",
};
export const FIRE_PUFFS: readonly PuffColors[] = [
  { edge: "#ff9a2a", light: "#ffd85c", curl: "#e0601a" },
  { edge: "#ff5a14", light: "#ff9a2a", curl: "#a8300c" },
];

/** A value of its own (0..1) for each `k`, always the same */
export const scatter = (k: number) => {
  const s = Math.sin(k * 127.1 + 11.7) * 43_758.5453;
  return s - Math.floor(s);
};

/** A cloud of five inked discs, a curl of wind in it (the drift smoke's) */
export const puffTexture = (k: number, colors: PuffColors) =>
  inkTexture(128, (c) => {
    c.translate(64, 64);
    c.rotate((scatter(k) - 0.5) * 1.2);
    const discs = [
      [0, 8, 30],
      [-26, 6, 21],
      [26, 6, 21],
      [-10, -18, 22],
      [16, -16, 19],
    ].map(([x, y, r], i) => [
      x + (scatter(k + i) - 0.5) * 9,
      y + (scatter(k + i + 5) - 0.5) * 6,
      r + (scatter(k + i + 9) - 0.5) * 4,
    ]);
    for (const [color, dx, dy, grow] of [
      [INK, 0, 0, 5],
      [colors.edge, 0, 0, 0],
      [colors.light, -3, -5, -5],
    ] as const) {
      c.fillStyle = color;
      for (const [x, y, r] of discs) {
        c.beginPath();
        c.arc(x + dx, y + dy, r + grow, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.strokeStyle = colors.curl;
    c.lineWidth = 4;
    c.lineCap = "round";
    c.beginPath();
    for (let t = 0; t < 3 * Math.PI; t += 0.2) {
      const r = 2 + t * 3;
      c.lineTo(Math.cos(t + k * 2) * r, Math.sin(t + k * 2) * r * 0.8);
    }
    c.stroke();
  });

/** A four-pointed spark, inked, white in its middle */
export const sparkTexture = (color: string) =>
  inkTexture(64, (c) => {
    for (const [r, style] of [
      [31, INK],
      [23, color],
      [10, "#ffffff"],
    ] as const) {
      c.fillStyle = style;
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.4;
        const q = i % 2 ? r * 0.38 : r;
        c.lineTo(32 + Math.cos(a) * q, 32 + Math.sin(a) * q);
      }
      c.closePath();
      c.fill();
    }
  });

/**
 * The letters, thick strokes in a box 80 high (no font to load): their width, their
 * path
 */
const GLYPHS: Record<string, [number, (c: CanvasRenderingContext2D) => void]> =
  {
    B: [
      60,
      (c) => {
        c.moveTo(10, 0);
        c.lineTo(10, 80);
        c.moveTo(10, 2);
        c.lineTo(30, 2);
        c.quadraticCurveTo(50, 4, 48, 20);
        c.quadraticCurveTo(46, 36, 26, 38);
        c.lineTo(10, 38);
        c.moveTo(26, 38);
        c.quadraticCurveTo(56, 40, 54, 59);
        c.quadraticCurveTo(52, 78, 28, 78);
        c.lineTo(10, 78);
      },
    ],
    O: [66, (c) => c.ellipse(33, 40, 25, 38, 0, 0, Math.PI * 2)],
    M: [
      74,
      (c) => {
        c.moveTo(6, 80);
        c.lineTo(12, 2);
        c.lineTo(37, 50);
        c.lineTo(62, 2);
        c.lineTo(68, 80);
      },
    ],
    K: [
      58,
      (c) => {
        c.moveTo(10, 0);
        c.lineTo(10, 80);
        c.moveTo(52, 0);
        c.lineTo(12, 44);
        c.moveTo(24, 34);
        c.lineTo(54, 80);
      },
    ],
    A: [
      62,
      (c) => {
        c.moveTo(4, 80);
        c.lineTo(30, 0);
        c.lineTo(58, 80);
        c.moveTo(14, 54);
        c.lineTo(48, 54);
      },
    ],
    "-": [
      34,
      (c) => {
        c.moveTo(6, 44);
        c.lineTo(28, 44);
      },
    ],
  };

/** A word's image: twice as wide as high, its letters this high in it (px) */
export const WORD = { width: 512, letter: 100 };
const LETTER_GAP = 12;

/** A word in hand-drawn inked letters, in an arc, each a little askew */
export const wordTexture = (text: string, rim: string, tilt: number) =>
  inkTexture(
    WORD.width,
    (c) => {
      const letters = [...text].map((letter) => GLYPHS[letter]);
      const all = letters.reduce(
        (sum, [width]) => sum + width + LETTER_GAP,
        -LETTER_GAP
      );
      c.translate(WORD.width / 2, WORD.width / 4);
      c.rotate(tilt);
      c.scale(WORD.letter / 80, WORD.letter / 80);
      c.lineCap = c.lineJoin = "round";
      for (const [width, style, dx, dy] of [
        [40, INK, 4, 7],
        [38, INK, 0, 0],
        [23, rim, 0, 0],
        [17, "#fbf8f0", 0, -3],
      ] as const) {
        let x = -all / 2;
        letters.forEach(([wide, path], i) => {
          const middle = x + wide / 2;
          const u = middle / (all / 2);
          const size = 1 + 0.16 * (1 - Math.abs(u));
          c.save();
          c.translate(middle + dx, -12 * (1 - u * u) + (i % 2 ? 5 : -5) + dy);
          c.rotate(u * 0.1 + (scatter(i + 2) - 0.5) * 0.14);
          c.scale(size, size);
          c.translate(-wide / 2, -40);
          c.beginPath();
          path(c);
          c.lineWidth = width;
          c.strokeStyle = style;
          c.stroke();
          c.restore();
          x += wide + LETTER_GAP;
        });
      }
    },
    WORD.width / 2
  );

const TAU = Math.PI * 2;

/** Drawn round the image's middle, as if it were 128 px wide */
const centred = (size: number, draw: (c: CanvasRenderingContext2D) => void) =>
  inkTexture(size, (c) => {
    c.translate(size / 2, size / 2);
    c.scale(size / 128, size / 128);
    c.lineCap = c.lineJoin = "round";
    draw(c);
  });

const circle = (
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number
) => {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
};

export interface BubbleColors {
  rim: string;
  light: string;
}

/**
 * A bubble: an inked rim, a glint, next to nothing in its middle (the kart in it);
 * `cells`: a honeycomb near its rim, a few cells lit (others for each number)
 */
export const bubbleTexture = (
  { rim, light }: BubbleColors,
  cells: number | null = null
) =>
  centred(384, (c) => {
    const film = c.createRadialGradient(0, 0, 20, 0, 0, 58);
    film.addColorStop(0, `${rim}08`);
    film.addColorStop(0.78, `${rim}2c`);
    film.addColorStop(1, `${rim}a0`);
    c.fillStyle = film;
    circle(c, 0, 0, 58);
    c.fill();
    if (cells !== null) {
      honeycomb(c, cells);
    }
    for (const [width, style] of [
      [6, INK],
      [3.4, rim],
    ] as const) {
      c.strokeStyle = style;
      c.lineWidth = width;
      circle(c, 0, 0, 57.5);
      c.stroke();
    }
    const arc = (r: number, from: number, to: number) => {
      c.beginPath();
      c.arc(0, 0, r, from, to);
      c.stroke();
    };
    c.strokeStyle = light;
    c.lineWidth = 2;
    arc(53, 2.9, 5);
    c.strokeStyle = "#ffffff";
    c.lineWidth = 5;
    arc(44, 3.5, 4.4);
    arc(44, 4.62, 4.72);
  });

function honeycomb(c: CanvasRenderingContext2D, lit: number) {
  c.save();
  circle(c, 0, 0, 55);
  c.clip();
  c.lineWidth = 1.6;
  for (let row = -4; row <= 4; row++) {
    for (let column = -4; column <= 4; column++) {
      const x = (column + Math.abs(row % 2) / 2) * 17;
      const y = row * 14.7;
      const shown = Math.min(1, (Math.hypot(x, y) / 55 - 0.62) / 0.36);
      if (shown <= 0) {
        continue;
      }
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * TAU + Math.PI / 6;
        c.lineTo(x + Math.cos(angle) * 9.8, y + Math.sin(angle) * 9.8);
      }
      c.closePath();
      c.globalAlpha = shown * 0.9;
      c.strokeStyle = "#b8f0ff";
      c.stroke();
      if ((column * 3 + row * 5 + 40) % 4 === lit) {
        c.globalAlpha = shown * 0.55;
        c.fillStyle = "#d9f8ff";
        c.fill();
      }
    }
  }
  c.restore();
}

/** A small golden bolt */
export const boltTexture = () =>
  centred(64, (c) => {
    c.beginPath();
    for (const [x, y] of [
      [14, -56],
      [-28, 8],
      [-4, 8],
      [-14, 56],
      [28, -12],
      [4, -12],
    ]) {
      c.lineTo(x, y);
    }
    c.closePath();
    c.strokeStyle = INK;
    c.lineWidth = 16;
    c.stroke();
    c.strokeStyle = "#ffb31a";
    c.lineWidth = 5;
    c.stroke();
    c.fillStyle = "#fff3b8";
    c.fill();
  });

/** What lies flat on the road: the oil, the broken potion */
const SLICKS = {
  oil: {
    edge: "#3d3566",
    light: "#54488c",
    curls: [
      [7, "#a88cff", 0],
      [3, "#ff9fd8", 0.35],
    ],
  },
  potion: { edge: "#7be03f", light: "#a5f060", curls: [[7, "#4fae25", 0]] },
} as const;

/** A flat puddle with a wavy inked edge, a curl of its colours in it */
export const slickTexture = (kind: keyof typeof SLICKS) =>
  centred(256, (c) => {
    const { edge, light, curls } = SLICKS[kind];
    const blob = (r: number, k: number) => {
      c.beginPath();
      for (let a = 0; a < TAU; a += 0.05) {
        const q =
          r * (1 + 0.09 * Math.sin(a * 3 + k) + 0.07 * Math.sin(a * 7 + k * 2));
        c.lineTo(Math.cos(a) * q, Math.sin(a) * q);
      }
      c.closePath();
    };
    blob(52, 1);
    c.fillStyle = edge;
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 5;
    c.stroke();
    c.clip();
    c.translate(-3, -4);
    blob(40, 2);
    c.fillStyle = light;
    c.fill();
    const end = 2.2 * TAU;
    for (const [width, color, turn] of curls) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      for (let a = 0.4; a < end; a += 0.1) {
        const q = (34 * a) / end;
        c.lineTo(Math.cos(a + turn) * q, Math.sin(a + turn) * q);
      }
      c.stroke();
    }
  });

/** A bubble coming up in a puddle */
export const dropTexture = (color: string) =>
  centred(64, (c) => {
    for (const [x, y, r, style] of [
      [0, 0, 44, INK],
      [0, 0, 34, color],
      [-10, -12, 9, "#ffffff"],
    ] as const) {
      c.fillStyle = style;
      circle(c, x, y, r);
      c.fill();
    }
  });
