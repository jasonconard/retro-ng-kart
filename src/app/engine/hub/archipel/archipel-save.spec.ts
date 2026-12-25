import {
  PlotSave,
  newPlot,
  readArchipel,
  writeArchipel,
} from "./archipel-save";
import { at, eight, lay, ring } from "./testing/tracks";
import { PAINTS, emptyGrid, paintStroke, softStroke } from "./paint";
import { Piece } from "./pieces";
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
const read = (value: unknown) => readArchipel(JSON.stringify(value), "Mon île");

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
    const { piece } = linkFor(open, 7) as { piece: Piece };
    for (const pieces of [ring(), eight(), [...open, piece]]) {
      const saved = plot(pieces);
      const back = readArchipel(writeArchipel(saved), "Mon île");
      expect(back).toEqual({ plot: saved, known: true });
      expect(loopOf(back.plot.pieces)).not.toBeNull();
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
    expect(readArchipel(writeArchipel(saved), "Mon île")).toEqual({
      plot: saved,
      known: true,
    });
  });

  it("relit une île d'avant le relief sans rien en perdre", () => {
    const { shapes, soft, paint, ...before } = plot(eight());
    void [shapes, soft, paint];
    const { plot: back, known } = read({ format: 1, plots: [before] });
    expect(back).toEqual(plot(eight()));
    expect(known).toBe(true);
  });

  it("écarte un relief impossible, et le signale", () => {
    const good = newShape("lake", 10, 20, 1);
    const one = read({
      format: 2,
      plots: [
        { shapes: [{ ...good, kind: "trou" }, { ...good, x: 1e9 }, good] },
      ],
    });
    expect(one.plot.shapes).toEqual([{ ...good, id: 3 }]);
    expect(one.known).toBe(false);
    const other = read({ format: 2, plots: [{ paint: "abîmé", soft: null }] });
    expect(other.plot.paint).toBeNull();
    expect(other.known).toBe(false);
  });

  it("commence une île vide sans enregistrement", () => {
    expect(readArchipel(null, "Mon île")).toEqual({
      plot: newPlot("Mon île"),
      known: true,
    });
  });

  it.each([
    ["illisible", "{oups"],
    ["pas un objet", "[1,2]"],
    ["d'un format plus récent", JSON.stringify({ format: 9, plots: [{}] })],
    ["sans île", JSON.stringify({ format: 1 })],
  ])("s'ouvre vide et le signale : %s", (_, raw) => {
    expect(readArchipel(raw, "Mon île")).toEqual({
      plot: newPlot("Mon île"),
      known: false,
    });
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
      null,
      "droite",
    ];
    const { plot: back, known } = read({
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
