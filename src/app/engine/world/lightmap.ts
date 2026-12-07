/** A light on the ground (map pixels), e.g. under a street lamp's head */
export interface GroundLight {
  x: number;
  y: number;
  /** Map pixels where the light fades out */
  radius: number;
  /** 0..1 */
  intensity: number;
  /** "#rrggbb" */
  color: string;
}

/**
 * Light of the circuit at night, at a lower resolution than the map (one value per
 * CELL x CELL map pixels: the light comes in small pixel-art steps).
 */
export interface Lightmap {
  cell: number;
  width: number;
  height: number;
  /** r, g, b (0..1) per cell, row by row */
  data: Float32Array;
}

export const LIGHTMAP_CELL = 4;

/** Darker places (under roofs: tunnels): rectangles (map pixels), their ambient factor */
export interface LightShade {
  rects: [number, number, number, number][];
  /** × the ambient light */
  ambient: number;
}

export function hexToRgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  return [
    ((value >> 16) & 0xff) / 255,
    ((value >> 8) & 0xff) / 255,
    (value & 0xff) / 255,
  ];
}

/**
 * The ambient light everywhere (darker in the `shade` rectangles), plus each light
 * fading out (squared) up to its radius. Capped at 1: under a lamp the map shows its
 * own colors.
 */
export function computeLightmap(
  mapWidth: number,
  mapHeight: number,
  ambient: number,
  ambientColor: string,
  lights: GroundLight[],
  cell = LIGHTMAP_CELL,
  shade?: LightShade
): Lightmap {
  const width = Math.ceil(mapWidth / cell);
  const height = Math.ceil(mapHeight / cell);
  const data = new Float32Array(width * height * 3);
  const [ar, ag, ab] = hexToRgb(ambientColor);
  for (let i = 0; i < width * height; i++) {
    data[i * 3] = ar * ambient;
    data[i * 3 + 1] = ag * ambient;
    data[i * 3 + 2] = ab * ambient;
  }
  // Under the roofs: darker (the cells whose middle is under one)
  const dark = ambient * (shade?.ambient ?? 1);
  for (const [rx, ry, rw, rh] of shade?.rects ?? []) {
    const x0 = Math.max(0, Math.ceil(rx / cell - 0.5));
    const x1 = Math.min(width - 1, Math.floor((rx + rw) / cell - 0.5));
    const y0 = Math.max(0, Math.ceil(ry / cell - 0.5));
    const y1 = Math.min(height - 1, Math.floor((ry + rh) / cell - 0.5));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = (y * width + x) * 3;
        data[i] = ar * dark;
        data[i + 1] = ag * dark;
        data[i + 2] = ab * dark;
      }
    }
  }

  for (const light of lights) {
    const [lr, lg, lb] = hexToRgb(light.color);
    const radius = light.radius / cell;
    const cx = light.x / cell;
    const cy = light.y / cell;
    const minX = Math.max(0, Math.floor(cx - radius));
    const maxX = Math.min(width - 1, Math.ceil(cx + radius));
    const minY = Math.max(0, Math.floor(cy - radius));
    const maxY = Math.min(height - 1, Math.ceil(cy + radius));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / radius;
        if (d >= 1) {
          continue;
        }
        const f = light.intensity * (1 - d) * (1 - d);
        const i = (y * width + x) * 3;
        data[i] += lr * f;
        data[i + 1] += lg * f;
        data[i + 2] += lb * f;
      }
    }
  }

  for (let i = 0; i < data.length; i++) {
    data[i] = Math.min(1, data[i]);
  }
  return { cell, width, height, data };
}

/** Light at a map position (r, g, b written into out) */
export function sampleLight(
  lightmap: Lightmap,
  x: number,
  y: number,
  out: [number, number, number]
): [number, number, number] {
  const cx = Math.min(
    lightmap.width - 1,
    Math.max(0, Math.floor(x / lightmap.cell))
  );
  const cy = Math.min(
    lightmap.height - 1,
    Math.max(0, Math.floor(y / lightmap.cell))
  );
  const i = (cy * lightmap.width + cx) * 3;
  out[0] = lightmap.data[i];
  out[1] = lightmap.data[i + 1];
  out[2] = lightmap.data[i + 2];
  return out;
}

/** Multiplies the map's pixels (RGBA, row by row) by the light, in place */
export function applyLightmap(
  pixels: Uint8ClampedArray,
  mapWidth: number,
  mapHeight: number,
  lightmap: Lightmap
) {
  for (let y = 0; y < mapHeight; y++) {
    const row = Math.floor(y / lightmap.cell) * lightmap.width;
    for (let x = 0; x < mapWidth; x++) {
      const l = (row + Math.floor(x / lightmap.cell)) * 3;
      const p = (y * mapWidth + x) * 4;
      pixels[p] *= lightmap.data[l];
      pixels[p + 1] *= lightmap.data[l + 1];
      pixels[p + 2] *= lightmap.data[l + 2];
    }
  }
}
