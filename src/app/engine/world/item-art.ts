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

/** A value of its own (0..1) for each `k`, always the same */
const seeded = (k: number) => {
  const s = Math.sin(k * 127.1 + 11.7) * 43_758.5453;
  return s - Math.floor(s);
};

/** A cloud of five inked discs, a curl of wind in it (the drift smoke's) */
export const puffTexture = (k: number, colors: PuffColors) =>
  inkTexture(128, (c) => {
    c.translate(64, 64);
    c.rotate((seeded(k) - 0.5) * 1.2);
    const discs = [
      [0, 8, 30],
      [-26, 6, 21],
      [26, 6, 21],
      [-10, -18, 22],
      [16, -16, 19],
    ].map(([x, y, r], i) => [
      x + (seeded(k + i) - 0.5) * 9,
      y + (seeded(k + i + 5) - 0.5) * 6,
      r + (seeded(k + i + 9) - 0.5) * 4,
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
          c.rotate(u * 0.1 + (seeded(i + 2) - 0.5) * 0.14);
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
