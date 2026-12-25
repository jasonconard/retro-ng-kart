import {
  PlotSave,
  newPlot,
  readArchipel,
  writeArchipel,
} from "./archipel-save";
import { MAX_DECOR, newDecor } from "./decor";
import { DECORS } from "./decor-catalog";
import { at, eight, lay, ring } from "./testing/tracks";
import { PAINTS, emptyGrid, paintStroke, softStroke } from "./paint";
import { Piece } from "./pieces";
import { PLOTS } from "./plot";
import { SHAPES, newShape } from "./shapes";
import { linkFor, loopOf } from "./track";

const plot = (pieces: Piece[]): PlotSave => ({
  ...newPlot("Île aux Copains"),
  style: "neon",
  pieces,
  laps: 5,
  opponents: 3,
  items: false,
});
const named = (at: number) => (at === 0 ? "Mon île" : `Île n° ${at + 1}`);
const read = (value: unknown) => readArchipel(JSON.stringify(value), named);
/** Une seule île : celle d'avant l'archipel */
const readOne = (value: unknown) => {
  const { plots, known } = read(value);
  return { plot: plots[0], known, count: plots.length };
};

describe("l'enregistrement d'une île", () => {
  it("se relit tel qu'il a été écrit, raccord compris", () => {
    const open = lay(at(-256, -128), [
      ["straight"],
      ["short"],
      ["turn"],
      ["turn"],
      ["straight"],
      ["turn", { half: true }],
    ]);
    const { piece } = linkFor(open, 7, 0) as { piece: Piece };
    for (const pieces of [ring(), eight(), [...open, piece]]) {
      const saved = plot(pieces);
      const back = readArchipel(writeArchipel([saved]), named);
      expect(back).toEqual({ plots: [saved], known: true });
      expect(loopOf(back.plots[0].pieces)).not.toBeNull();
    }
  });

  it("garde le relief et les biomes", () => {
    const here = { x: 40, y: -90 };
    const brush = { radius: 220, edge: 0.5 };
    const saved: PlotSave = {
      ...plot(ring()),
      shapes: SHAPES.map(({ kind }, k) =>
        newShape(kind, k * 20, 30 - k * 30, k + 1)
      ),
      soft: softStroke(emptyGrid(), here, here, brush, 0.4),
      paint: paintStroke(emptyGrid(), here, here, brush, PAINTS.length),
    };
    expect(readArchipel(writeArchipel([saved]), named)).toEqual({
      plots: [saved],
      known: true,
    });
  });

  it("garde les décors, toutes leurs variantes", () => {
    const decor = DECORS.flatMap(({ id, variants }) =>
      variants.map((_, variant) => ({ id, variant }))
    )
      .slice(0, 150)
      .map(({ id, variant }, k) =>
        newDecor(id, k * 5 - 300, 40 - k, k + 1, { variant, dir: k })
      );
    const saved: PlotSave = { ...plot(ring()), decor };
    expect(readArchipel(writeArchipel([saved]), named)).toEqual({
      plots: [saved],
      known: true,
    });
  });

  it("relit une île d'avant le relief sans rien en perdre", () => {
    const { shapes, decor, soft, paint, ...before } = plot(eight());
    void [shapes, decor, soft, paint];
    const { plot: back, known } = readOne({ format: 1, plots: [before] });
    expect(back).toEqual(plot(eight()));
    expect(known).toBe(true);
  });

  it("relit une île d'avant les décors sans rien en perdre", () => {
    const saved = { ...plot(eight()), shapes: [newShape("lake", 10, 20, 1)] };
    const { decor, ...before } = saved;
    void decor;
    const { plot: back, known } = readOne({ format: 2, plots: [before] });
    expect(back).toEqual(saved);
    expect(known).toBe(true);
  });

  it("écarte un décor inconnu ou impossible, et le signale", () => {
    const good = newDecor("crystals", 10, 20, 1, { variant: 3 });
    const bad = [
      { ...good, kind: "statue" },
      { ...good, kind: "toString" },
      { ...good, kind: null },
      { ...good, variant: 60 },
      { ...good, variant: 0.5 },
      { ...good, x: 1e9 },
      { ...good, y: "ici" },
      { ...good, dir: -4 },
      { ...good, scale: null },
      null,
    ];
    for (const one of bad) {
      const { plot: back, known } = readOne({
        format: 2,
        plots: [{ decor: [one, good] }],
      });
      expect(back.decor).toEqual([{ ...good, id: 2 }]);
      expect(known).toBe(false);
    }
  });

  it("ne relit pas plus de décors qu'une île n'en porte", () => {
    const heavy = Array.from({ length: MAX_DECOR }, (_, k) =>
      newDecor("grandstand", k, 0, k + 1)
    );
    const { plot: back, known } = readOne({
      format: 2,
      plots: [{ decor: heavy }],
    });
    expect(back.decor.length).toBeGreaterThan(10);
    expect(back.decor.length).toBeLessThanOrEqual(MAX_DECOR / 2);
    expect(known).toBe(false);
  });

  it("écarte un relief impossible, et le signale", () => {
    const good = newShape("lake", 10, 20, 1);
    const one = readOne({
      format: 2,
      plots: [
        { shapes: [{ ...good, kind: "trou" }, { ...good, x: 1e9 }, good] },
      ],
    });
    expect(one.plot.shapes).toEqual([{ ...good, id: 3 }]);
    expect(one.known).toBe(false);
    const other = readOne({
      format: 2,
      plots: [{ paint: "abîmé", soft: null }],
    });
    expect(other.plot.paint).toBeNull();
    expect(other.known).toBe(false);
  });

  it("commence une île vide sans enregistrement", () => {
    expect(readArchipel(null, named)).toEqual({
      plots: [newPlot("Mon île")],
      known: true,
    });
  });

  it.each([
    ["illisible", "{oups"],
    ["pas un objet", "[1,2]"],
    ["d'un format plus récent", JSON.stringify({ format: 9, plots: [{}] })],
    ["sans île", JSON.stringify({ format: 1 })],
  ])("s'ouvre vide et le signale : %s", (_, raw) => {
    expect(readArchipel(raw, named)).toEqual({
      plots: [newPlot("Mon île")],
      known: false,
    });
  });

  it("garde chaque île à soi, dans l'ordre des emplacements", () => {
    const saved = [plot(ring()), newPlot("La deuxième"), plot(eight())];
    expect(readArchipel(writeArchipel(saved), named)).toEqual({
      plots: saved,
      known: true,
    });
  });

  it("une île abîmée garde sa place, avec son nom d'office", () => {
    const [first, , third] = [plot(ring()), null, plot(eight())];
    const { plots, known } = read({ format: 3, plots: [first, null, third] });
    expect(known).toBe(false);
    expect(plots).toHaveLength(3);
    expect(plots[0]).toEqual(first);
    expect(plots[1]).toEqual(newPlot("Île n° 2"));
    expect(plots[2]).toEqual(third);
  });

  it("ne relit pas plus d'îles qu'il n'y a d'emplacements", () => {
    const many = Array.from({ length: PLOTS.length + 3 }, () => newPlot("A"));
    const { plots, known } = read({ format: 3, plots: many });
    expect(plots).toHaveLength(PLOTS.length);
    expect(known).toBe(false);
  });

  it("laisse de côté les pièces inconnues ou impossibles", () => {
    const [good] = ring();
    const bad = [
      { ...good, kind: "teleporteur" },
      { ...good, x: 5000 },
      { ...good, y: null },
      { ...good, level: 1.5 },
      { ...good, level: 9 },
      { ...good, kind: "link" },
      { ...good, kind: "link", link: { x: 0, y: 0, dir: 0, level: 0 } },
      // (un raccord plus long que tous ceux du jeu)
      {
        ...good,
        kind: "link",
        link: { x: good.x + 900, y: good.y, dir: 0, level: 0, pull: 600 },
      },
      null,
      "droite",
    ];
    const { plot: back, known } = readOne({
      format: 1,
      plots: [{ pieces: [...bad, good], style: "or", laps: 400, name: "  " }],
    });
    expect(back.pieces).toEqual([{ ...good, id: bad.length + 1 }]);
    expect(back.style).toBe("wood");
    expect(back.laps).toBe(3);
    expect(back.name).toBe("Mon île");
    expect(known).toBe(false);
  });
});
