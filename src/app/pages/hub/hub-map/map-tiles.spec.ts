import type { MapPen } from "./map-secrets";
import { KEPT, MapTiles, levelFor, tilesIn } from "./map-tiles";

const level = (scale: number, columns: number, rows: number) => ({
  scale,
  tiles: Array.from(
    { length: columns * rows },
    (_, k) => `${k % columns}-${Math.floor(k / columns)}`
  ),
});
const LEVELS = [level(32, 2, 2), level(16, 4, 3), level(4, 14, 12)];

describe("map-tiles : la grande carte en carrés", () => {
  it("prend la finesse de l'écran", () => {
    expect(levelFor(LEVELS, 1 / 32)?.scale).toBe(32);
    expect(levelFor(LEVELS, 1 / 16)?.scale).toBe(16);
    expect(levelFor(LEVELS, 1 / 4)?.scale).toBe(4);
    // (au-delà : la plus fine, étirée)
    expect(levelFor(LEVELS, 2)?.scale).toBe(4);
  });

  it("ne garde que les carrés du cadre, le milieu d'abord", () => {
    const keys = tilesIn(LEVELS[1], 512, [8192, 8192, 24_576, 16_384]);
    expect([...keys].sort()).toEqual(["1-1", "2-1"]);
    expect(tilesIn(LEVELS[1], 512, [0, 0, 24_576, 8192])[0]).toBe("1-0");
    // (la mer vide n'a pas de carré)
    expect(tilesIn({ scale: 16, tiles: [] }, 512, [0, 0, 1e5, 1e5])).toEqual(
      []
    );
  });

  it("ne charge que ce qu'on voit, et n'en garde pas trop", () => {
    const asked: string[] = [];
    const tiles = new MapTiles(
      512,
      LEVELS,
      (path) => {
        asked.push(path);
        return "";
      },
      () => undefined
    );
    const pen = (x: number, scale: number): MapPen => ({
      ctx: { drawImage: vi.fn() } as unknown as CanvasRenderingContext2D,
      at: (mx, my) => [(mx - x) * scale, my * scale],
      scale,
      ratio: 1,
      zoom: 8,
    });
    tiles.draw(pen(0, 0.25), 500, 500);
    expect(asked).toContain("4/0-0.webp");
    expect(asked).not.toContain("4/5-5.webp");
    // (la plus grossière dessous, en attendant)
    expect(asked).toContain("32/0-0.webp");
    const before = asked.length;
    tiles.draw(pen(0, 0.25), 500, 500);
    expect(asked.length).toBe(before);
    tiles.draw(pen(0, 0.25), 7168, 6144);
    tiles.draw(pen(0, 0.25), 500, 500);
    expect(
      (tiles as unknown as { images: Map<string, unknown> }).images.size
    ).toBeLessThanOrEqual(KEPT);
    tiles.dispose();
  });
});
