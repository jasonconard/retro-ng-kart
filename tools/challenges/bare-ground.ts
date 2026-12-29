/**
 * L'île SANS SES PLANTES, pour chercher un tracé (plan-drifts.ts, plan-duels.ts) : le jeu
 * les retire le long d'une ligne dessinée (course-clearings.ts). À importer avant
 * d'ouvrir le banc (bench-ground.ts). Et la carte des endroits libres autour d'un point.
 */
import "./tool-ground";
import { PLANTS } from "../../src/app/engine/hub/challenges/course-clearings";

const SMALL = new Set(["grass", "flowers", "fern", "pebbles", "undergrowth"]);

/** Les plantes enlevées du sol, les petites à part : on compte celles qu'un tracé abat */
export const plants: [number, number][] = [];
const read = globalThis.fetch;
let types: string[] = [];
globalThis.fetch = (async (url: string) => {
  const response = await read(url);
  if (String(url).endsWith("island.json")) {
    const info = (await response.json()) as { propTypes: string[] };
    types = info.propTypes;
    return Response.json(info);
  }
  if (!String(url).endsWith(".props.json") || !response.ok) return response;
  const props = (await response.json()) as number[][];
  return Response.json(
    props.filter(([type, x, y]) => {
      const plant = PLANTS.has(types[type]);
      if (plant && !SMALL.has(types[type])) plants.push([x, y]);
      return !plant;
    })
  );
}) as typeof fetch;

/** Un hasard à graine (mulberry32) : la même recherche à chaque fois */
export function random(seed: number) {
  let a = seed;
  return () => {
    a = Math.imul(a + 0x6d_2b_79_f5, 1);
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const CELL = 16;

/** Où l'on passe avec `room` px de part et d'autre, dans cette boîte */
export class FreeMap {
  private readonly cols: number;
  private readonly rows: number;
  private readonly shut: Uint8Array;

  constructor(
    private readonly box: readonly [number, number, number, number],
    room: number,
    free: (x: number, y: number) => boolean
  ) {
    const [x0, y0, x1, y1] = box;
    const cols = (this.cols = Math.ceil((x1 - x0) / CELL));
    const rows = (this.rows = Math.ceil((y1 - y0) / CELL));
    const shut = (this.shut = new Uint8Array(cols * rows));
    const k = Math.ceil(room / CELL);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        if (free(x0 + i * CELL, y0 + j * CELL)) continue;
        for (let dj = -k; dj <= k; dj++) {
          for (let di = -k; di <= k; di++) {
            if (Math.hypot(di, dj) * CELL > room) continue;
            const [a, b] = [i + di, j + dj];
            if (a >= 0 && b >= 0 && a < cols && b < rows)
              shut[b * cols + a] = 1;
          }
        }
      }
    }
  }

  open(x: number, y: number): boolean {
    const i = Math.round((x - this.box[0]) / CELL);
    const j = Math.round((y - this.box[1]) / CELL);
    return (
      i >= 0 &&
      j >= 0 &&
      i < this.cols &&
      j < this.rows &&
      this.shut[j * this.cols + i] === 0
    );
  }
}
