import {
  CutAt,
  ShoreVertex,
  WATERLINE,
  clipShore,
  cutShare,
  lavaEdge,
  shoreAt,
} from "./hub-shore";

type Part = { v: ShoreVertex[]; wet: boolean };

function cut(
  p: [number, number, number][],
  water: boolean[],
  cutAt?: CutAt
): Part[] {
  const parts: Part[] = [];
  clipShore(
    p,
    water,
    (a, b, c) => parts.push({ v: [a, b, c], wet: true }),
    (a, b, c) => parts.push({ v: [a, b, c], wet: false }),
    cutAt
  );
  return parts;
}

describe("the waterline", () => {
  const facet: [number, number, number][] = [
    [0, 0, 0],
    [16, 0, 5],
    [16, 16, 9],
  ];

  it("draws the water flat at its surface, cut halfway to the land", () => {
    const parts = cut(facet, [true, false, false]);
    const water = parts.filter((part) => part.wet);
    expect(water.length).toBe(1);
    for (const v of water[0].v) {
      expect(v.z).toBe(0);
    }
    const line = water[0].v.filter((v) => v.line);
    expect(line.map((v) => [v.x, v.y])).toEqual([
      [16 * WATERLINE, 0],
      [16 * WATERLINE, 16 * WATERLINE],
    ]);
  });

  it("gives the kart the height and the water it sees", () => {
    const uneven: CutAt = (w, l) => 0.25 + 0.15 * w + 0.07 * l;
    for (const [water, cutAt] of [
      [true, false, false],
      [false, true, true],
      [true, true, false],
    ].flatMap((water) => [
      [water, undefined] as const,
      [water, uneven] as const,
    ])) {
      const parts = cut(facet, water, cutAt);
      for (let n = 0; n < 200; n++) {
        let u = ((n * 37) % 101) / 101;
        let v = ((n * 59) % 103) / 103;
        if (u + v > 1) {
          u = 1 - u;
          v = 1 - v;
        }
        const l = [1 - u - v, u, v];
        const x = (l[1] + l[2]) * 16;
        const y = l[2] * 16;
        const out = { z: 0, wet: false };
        shoreAt(
          l,
          facet.map((p) => p[2]),
          water,
          out,
          cutAt
        );
        for (const part of parts) {
          const [a, b, c] = part.v;
          const d = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
          const wa = ((b.x - x) * (c.y - y) - (c.x - x) * (b.y - y)) / d;
          const wb = ((c.x - x) * (a.y - y) - (a.x - x) * (c.y - y)) / d;
          const wc = 1 - wa - wb;
          if (Math.min(wa, wb, wc) > 1e-6) {
            expect(out.z).toBeCloseTo(wa * a.z + wb * b.z + wc * c.z, 6);
            expect(out.wet).toBe(part.wet);
          }
        }
      }
    }
  });

  it("cuts where the smooth shore crosses 0", () => {
    expect(cutShare(30, -10)).toBeCloseTo(0.75);
    expect(cutShare(10, -10)).toBeCloseTo(0.5);
    expect(cutShare(Number.NaN, -10)).toBe(WATERLINE);
    expect(cutShare(-5, -10)).toBe(WATERLINE);
    expect(cutShare(100, -1)).toBeLessThan(0.9);
  });
});

describe("hub shore: the lava's edge", () => {
  const LAVA = 0x80_00;
  // (8 x 8 points with a margin of 2: the lava on the left half, x < 4)
  const side = 4;
  const margin = 2;
  const ext = side + 2 * margin;
  const words = new Uint16Array(ext * ext);
  for (let b = 0; b < ext; b++) {
    for (let a = 0; a < ext; a++) {
      words[b * ext + a] = a < 4 ? LAVA | 3 : 3;
    }
  }
  const edge = lavaEdge(words, side, margin, LAVA);

  it("is > 0 in the lava, < 0 out of it, its sign the point's own", () => {
    for (let b = 0; b < side; b++) {
      for (let a = 0; a < side; a++) {
        const hot = a + margin < 4;
        expect(edge[b * side + a] > 0).toBe(hot);
      }
    }
  });

  it("cuts a straight edge halfway between its points (no teeth up the bank)", () => {
    // (the points (1, b) in the lava and (2, b) out of it)
    const t = cutShare(edge[side + 1], edge[side + 2]);
    expect(t).toBeCloseTo(0.5, 5);
  });
});
