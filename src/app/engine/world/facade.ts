import { FacadeFit } from "../models/circuit";

/**
 * How many times a facade texture repeats on a face (world units) on each axis, the
 * texture drawn at ppu texture pixels per map pixel:
 * - no fit: the exact pixel size, the pattern may stop anywhere at the edges;
 * - "tile": the pixel size rounded to a whole number of repeats (at least 1), so the
 *   pattern always ends at the edges (slightly stretched or squeezed);
 * - "stretch": once across the face; vertically as many whole copies as keeps the
 *   texture's proportions best (at least 1): stacked containers.
 */
export function facadeRepeats(
  width: number,
  height: number,
  imageWidth: number,
  imageHeight: number,
  ppu: number,
  fit?: FacadeFit
): [number, number] {
  const exactX = (width * ppu) / imageWidth;
  const exactY = (height * ppu) / imageHeight;
  switch (fit) {
    case "tile":
      return [Math.max(1, Math.round(exactX)), Math.max(1, Math.round(exactY))];
    case "stretch": {
      // The height of the texture scaled to the face's width
      const natural = (width * imageHeight) / imageWidth;
      return [1, Math.max(1, Math.round(height / natural))];
    }
    default:
      return [exactX, exactY];
  }
}

/** How many times a roof texture repeats on each axis: tiled, else once stretched */
export function roofRepeats(
  width: number,
  height: number,
  imageWidth: number,
  imageHeight: number,
  ppu: number,
  fit?: FacadeFit
): [number, number] {
  return fit === "tile"
    ? facadeRepeats(width, height, imageWidth, imageHeight, ppu, "tile")
    : [1, 1];
}
