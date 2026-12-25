/**
 * LE COUVERCLE DES COFFRES, le même pour tous (islet-models.ts, deep-view.ts, le trésor des
 * pirates de hub-props.ts) : bombé, mais creux. Une coque de planches cintrées, ses deux
 * joues, un bord épais, l'intérieur plus sombre et ses ferrures ; ouvert, on voit dedans.
 *
 * Son repère : la charnière est l'axe y, le couvercle fermé s'étend de x = -13 (le devant) à
 * 0, de y = -9 à 9, posé sur z = 0. Ouvert, il tourne vers l'arrière autour de sa charnière.
 */

export type LidPart = "wood" | "pale" | "inside" | "rim" | "gold";
export type Spot = [number, number, number];
export interface LidFace {
  part: LidPart;
  /** Un quadrilatère, vu de dehors dans le sens inverse des aiguilles d'une montre */
  p: readonly [Spot, Spot, Spot, Spot];
}

export const LID = { deep: 13, wide: 18, tall: 6.4, thick: 1.1 } as const;
const PLANKS = 6;
/** Les flancs droits sous le cintre */
const SKIRT = 1.6;

/** Le contour, du devant à l'arrière, rentré de `inset` */
function arc(inset: number): [number, number][] {
  const mid = -LID.deep / 2;
  const [rx, rz] = [LID.deep / 2 - inset, LID.tall - SKIRT - inset];
  const out: [number, number][] = [[mid - rx, 0]];
  for (let k = 0; k <= PLANKS; k++) {
    const a = Math.PI * (1 - k / PLANKS);
    out.push([mid + Math.cos(a) * rx, SKIRT + Math.sin(a) * rz]);
  }
  out.push([mid + rx, 0]);
  return out;
}

export function lidFaces(): LidFace[] {
  const out: LidFace[] = [];
  const { thick } = LID;
  const half = LID.wide / 2;
  const [outer, inner] = [arc(0), arc(thick)];
  const at = ([x, z]: readonly [number, number], y: number): Spot => [x, y, z];
  /** Une bande du contour, d'un `y` à l'autre, tournée vers le dehors (ou le creux) */
  const shell = (
    line: readonly [number, number][],
    y0: number,
    y1: number,
    part: (k: number) => LidPart,
    hollow = false
  ) => {
    for (let k = 0; k + 1 < line.length; k++) {
      const [a, b] = hollow ? [y1, y0] : [y0, y1];
      out.push({
        part: part(k),
        p: [
          at(line[k], b),
          at(line[k], a),
          at(line[k + 1], a),
          at(line[k + 1], b),
        ],
      });
    }
  };
  shell(outer, -half, half, (k) => (k % 2 ? "pale" : "wood"));
  shell(inner, -half + thick, half - thick, () => "inside", true);
  for (const s of [1, -1]) {
    // Les joues : dehors, puis dans le creux
    for (const [line, y, part, way] of [
      [outer, s * half, "wood", s],
      [inner, s * (half - thick), "inside", -s],
    ] as const) {
      for (let k = 0; k < line.length / 2 - 1; k++) {
        const [a, b] = [line[k], line[k + 1]];
        const [c, d] = [line.at(-2 - k)!, line.at(-1 - k)!];
        const p = [at(a, y), at(b, y), at(c, y), at(d, y)] as const;
        out.push({
          part,
          p: way > 0 ? p : [p[3], p[2], p[1], p[0]],
        });
      }
    }
    // Le bord des joues, d'une épaisseur
    const [y0, y1] = [s * half, s * (half - thick)];
    const [p, q] = [outer[0], outer.at(-1)!];
    const edge = [at(p, y0), at(q, y0), at(q, y1), at(p, y1)] as const;
    out.push({
      part: "rim",
      p: s > 0 ? edge : [edge[3], edge[2], edge[1], edge[0]],
    });
    // Une ferrure cintrée, un peu en relief
    const band = arc(-0.35);
    const y = s * (half - 2.5);
    shell(band, y - 1, y + 1, () => "gold");
    for (const side of [1, -1]) {
      for (let k = 0; k + 1 < band.length; k++) {
        const face = [
          at(band[k], y + side),
          at(band[k + 1], y + side),
          at(outer[k + 1], y + side),
          at(outer[k], y + side),
        ] as const;
        out.push({
          part: "gold",
          p: side > 0 ? face : [face[3], face[2], face[1], face[0]],
        });
      }
    }
  }
  // Le bord du devant et celui de la charnière
  const [w, i] = [half - thick, thick];
  for (const [x0, x1] of [
    [-LID.deep, -LID.deep + i],
    [-i, 0],
  ]) {
    out.push({
      part: "rim",
      p: [
        [x0, w, 0],
        [x1, w, 0],
        [x1, -w, 0],
        [x0, -w, 0],
      ],
    });
  }
  // Le moraillon, qui descend sur la serrure
  const [f, l] = [-LID.deep - 0.9, 1.6];
  const [b, t] = [-1.6, 2.6];
  const front = -LID.deep + 0.05;
  const box: (readonly [Spot, Spot, Spot, Spot])[] = [
    [
      [f, l, b],
      [f, -l, b],
      [f, -l, t],
      [f, l, t],
    ],
    [
      [front, -l, b],
      [front, l, b],
      [front, l, t],
      [front, -l, t],
    ],
    [
      [f, -l, b],
      [front, -l, b],
      [front, -l, t],
      [f, -l, t],
    ],
    [
      [front, l, b],
      [f, l, b],
      [f, l, t],
      [front, l, t],
    ],
    [
      [f, -l, t],
      [front, -l, t],
      [front, l, t],
      [f, l, t],
    ],
    [
      [f, l, b],
      [front, l, b],
      [front, -l, b],
      [f, -l, b],
    ],
  ];
  for (const p of box) {
    out.push({ part: "gold", p });
  }
  return out;
}
