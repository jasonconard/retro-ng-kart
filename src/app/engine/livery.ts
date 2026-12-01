/**
 * Livery of a kart: the same CSS filter chain as the garage's preview
 * (`hue-rotate(290deg) saturate(1.5)`...), applied to the pixels of the sprite sheet.
 * Done by hand (not with the canvas' `filter`, missing on some browsers), with the
 * matrices of the Filter Effects spec, each step clamped like CSS does.
 */

/** A 3×3 color matrix, row by row */
export type ColorMatrix = number[];

function saturate(s: number): ColorMatrix {
  return [
    0.213 + 0.787 * s,
    0.715 - 0.715 * s,
    0.072 - 0.072 * s,
    0.213 - 0.213 * s,
    0.715 + 0.285 * s,
    0.072 - 0.072 * s,
    0.213 - 0.213 * s,
    0.715 - 0.715 * s,
    0.072 + 0.928 * s,
  ];
}

function hueRotate(degrees: number): ColorMatrix {
  const a = (degrees * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [
    0.213 + c * 0.787 - s * 0.213,
    0.715 - c * 0.715 - s * 0.715,
    0.072 - c * 0.072 + s * 0.928,
    0.213 - c * 0.213 + s * 0.143,
    0.715 + c * 0.285 + s * 0.14,
    0.072 - c * 0.072 - s * 0.283,
    0.213 - c * 0.213 - s * 0.787,
    0.715 - c * 0.715 + s * 0.715,
    0.072 + c * 0.928 + s * 0.072,
  ];
}

function sepia(amount: number): ColorMatrix {
  const k = 1 - Math.min(1, amount);
  return [
    0.393 + 0.607 * k,
    0.769 - 0.769 * k,
    0.189 - 0.189 * k,
    0.349 - 0.349 * k,
    0.686 + 0.314 * k,
    0.168 - 0.168 * k,
    0.272 - 0.272 * k,
    0.534 - 0.534 * k,
    0.131 + 0.869 * k,
  ];
}

function brightness(b: number): ColorMatrix {
  return [b, 0, 0, 0, b, 0, 0, 0, b];
}

function grayscale(amount: number): ColorMatrix {
  return saturate(1 - Math.min(1, amount));
}

const FUNCTIONS: Record<string, (value: number) => ColorMatrix> = {
  "hue-rotate": hueRotate,
  saturate,
  sepia,
  brightness,
  grayscale,
};

/**
 * The steps of a filter chain ("none", empty or unknown: none). Values: numbers,
 * percentages, or degrees for hue-rotate.
 */
export function parseLivery(filter: string | null | undefined): ColorMatrix[] {
  const steps: ColorMatrix[] = [];
  for (const [, name, raw, unit] of (filter ?? "").matchAll(
    /([a-z-]+)\(\s*(-?[\d.]+)\s*(%|deg)?\s*\)/g
  )) {
    const make = FUNCTIONS[name];
    if (make) {
      steps.push(make(Number(raw) / (unit === "%" ? 100 : 1)));
    }
  }
  return steps;
}

/** Applies the steps to RGBA pixels (in place), the transparent ones skipped */
export function applyLivery(pixels: Uint8ClampedArray, steps: ColorMatrix[]) {
  if (steps.length === 0) {
    return;
  }
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] === 0) {
      continue;
    }
    let r = pixels[i] / 255;
    let g = pixels[i + 1] / 255;
    let b = pixels[i + 2] / 255;
    for (const m of steps) {
      const nr = m[0] * r + m[1] * g + m[2] * b;
      const ng = m[3] * r + m[4] * g + m[5] * b;
      const nb = m[6] * r + m[7] * g + m[8] * b;
      r = Math.min(1, Math.max(0, nr));
      g = Math.min(1, Math.max(0, ng));
      b = Math.min(1, Math.max(0, nb));
    }
    pixels[i] = Math.round(r * 255);
    pixels[i + 1] = Math.round(g * 255);
    pixels[i + 2] = Math.round(b * 255);
  }
}

/** A recolored copy of the image (a canvas), or the image itself without livery */
export function paintLivery<
  T extends CanvasImageSource & { width: number; height: number },
>(image: T, filter: string | null | undefined): T | HTMLCanvasElement {
  const steps = parseLivery(filter);
  if (steps.length === 0) {
    return image;
  }
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  applyLivery(data.data, steps);
  ctx.putImageData(data, 0, 0);
  return canvas;
}
