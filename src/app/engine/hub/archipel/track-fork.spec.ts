import { crosses } from "../race/hub-race-data";
import { PlatformSet } from "../hub-platforms";
import { readArchipel, writeArchipel, newPlot } from "./archipel-save";
import { Piece, endOf, limbsOf } from "./pieces";
import { at, backwards, forked, lay, ring } from "./testing/tracks";
import {
  footprint,
  freeEnds,
  linkFor,
  loopOf,
  placeFault,
  runsOf,
  snap,
  turnedAbout,
} from "./track";
import { trackDecks } from "./track-decks";
import { trackRace } from "./track-race";

const BASE = { x: 15_360, y: 21_504, h: 20, coast: 0 };
const without = (pieces: Piece[], ...ids: number[]) =>
  pieces.filter(({ id }) => !ids.includes(id));
const CUT = 30;

describe("la fourche", () => {
  it("a trois bouts : son tronc, la droite, le virage", () => {
    const [fork] = lay(at(0, 0), [["fork"]]);
    const poses = freeEnds([fork]).map(({ pose, piece }) => {
      expect(piece).toBe(fork);
      return [pose.x, pose.y, pose.dir].map((n) => Math.round(n));
    });
    expect(poses).toEqual([
      [0, 0, 180],
      [0, 256, 0],
      [256, 256, 90],
    ]);
  });

  it("se pose par son tronc, ou par son arrivée", () => {
    const [straight] = lay(at(0, 0), [["straight"]]);
    const want = { kind: "fork", side: 1, rise: 1, dir: 0, level: 0 } as const;
    const aim = () => ({ x: 0, y: 270 });
    const plain = snap([straight], want, aim, 2);
    expect(plain.piece).toMatchObject({ x: 0, y: 256, dir: 0 });
    const flip = snap([straight], { ...want, flip: true }, aim, 2);
    expect(flip.piece).toMatchObject({ x: 0, y: 512, dir: 180, side: 1 });
    expect("flip" in flip.piece).toBe(false);
    expect(freeEnds([straight, flip.piece])).toHaveLength(3);
    // (deux fois retournée : la même)
    expect(turnedAbout(turnedAbout(plain.piece))).toMatchObject({
      x: 0,
      y: 256,
      dir: 0,
    });
  });

  it("ferme un tour et son raccourci, le plus long chemin d'abord", () => {
    const loop = loopOf(forked());
    expect(loop.shorts).toHaveLength(1);
    const [short] = loop.shorts;
    expect(short.parts.map(({ piece }) => piece.kind)).toEqual([
      "branch",
      "straight",
      "branch",
    ]);
    expect(short.count).toBe(7);
    expect(loop.length).toBeGreaterThan(3000);
    expect(
      loop.parts.slice(short.from, short.from + short.count).map((p) => p.back)
    ).toEqual([false, false, false, false, false, false, true]);
    expect(freeEnds(forked())).toHaveLength(0);
  });

  it("garde le sens de sa première pièce, posée où l'on veut", () => {
    const pieces = forked();
    const way = (list: Piece[]) => {
      const { racingLine } = trackRace("a", "a", loopOf(list), BASE);
      const area = racingLine.points.reduce((sum, p, i, all) => {
        const q = all[(i + 1) % all.length];
        return sum + p.x * q.y - q.x * p.y;
      }, 0);
      return Math.sign(area);
    };
    const there = way(pieces);
    for (const id of [1, 3, 10, CUT]) {
      const first = pieces.find((piece) => piece.id === id);
      const list = [first, ...without(pieces, id)];
      const forward = id === 10 ? -there : there;
      expect(way(list), `${id}`).toBe(forward);
      expect(loopOf(list).shorts).toHaveLength(1);
    }
    // (toutes les droites prises à l'envers : le même tour)
    const turned = pieces.map((piece, k) =>
      k > 0 && piece.kind !== "fork" ? backwards([piece, piece])[1] : piece
    );
    expect(way(turned)).toBe(there);
  });

  it("se court déjà sans son raccourci, qu'un raccord peut finir", () => {
    const open = without(forked(), CUT);
    expect(loopOf(open).shorts).toHaveLength(0);
    expect(freeEnds(open)).toHaveLength(2);
    const link = linkFor(open, 99, 0);
    expect(link).toMatchObject({ piece: { kind: "straight", dir: 90 } });
    // (une seule fourche : son virage ne mène nulle part)
    const once = without(forked(), CUT, 10);
    const [plain] = lay(at(384, 0, 180), [["straight"]], 50);
    expect(once.filter(({ kind }) => kind === "fork")).toHaveLength(1);
    expect(loopOf([...once, plain]).shorts).toHaveLength(0);
    expect(linkFor([...once, plain], 99, 0)).toBeNull();
  });

  it("ne ferme rien quand les deux chemins se perdent", () => {
    // (le raccourci arrive dans le tronc : on y roulerait à contresens)
    const pieces = forked().map((piece) =>
      piece.id === 10 ? { ...turnedAbout(piece), side: 1 as const } : piece
    );
    expect(loopOf(pieces)?.shorts ?? []).toHaveLength(0);
  });

  it("pose ses pièces sans se gêner, pas une autre piste dans son virage", () => {
    for (const level of [0, 1]) {
      const pieces = forked(level);
      for (const piece of pieces) {
        expect(placeFault(pieces, piece, 0), `${piece.id}`).toBeNull();
      }
    }
    const [fork] = lay(at(0, 0), [["fork"]]);
    const [across] = lay(at(70, 150, 90), [["short"]], 9);
    expect(placeFault([fork], across, 0)).toBe("overlap");
    expect(footprint(fork).length).toBeGreaterThan(40);
  });

  it("dessine un tablier par chemin, ouvert là où ils se séparent", () => {
    const pieces = forked(1);
    expect(runsOf(pieces).map(({ closed }) => closed)).toEqual([false, true]);
    const [cut, main] = trackDecks(pieces, BASE, "wood");
    // (deux ouvertures dans le grand tour, une de chaque côté du virage)
    expect(main.open.map(([, , side]) => side)).toEqual([1, 1]);
    expect(cut.open.map(([, , side]) => side)).toEqual([2, 2]);
    const railed = (deck: typeof main, k: number) =>
      deck.rails.find(([from, to]) => k >= from && k < to)?.[2];
    const [from, to] = main.open[0];
    expect(railed(main, from)).toBe(2);
    expect(railed(main, to)).toBe(3);
    expect(railed(cut, cut.open[0][0])).toBe(1);
    // (d'un chemin à l'autre, jamais un trou ni une rambarde)
    const set = new PlatformSet([], [cut, main]);
    const [, branch] = limbsOf(pieces.find(({ id }) => id === 2));
    for (const { x, y } of footprint(branch)) {
      const floor = set.floor(BASE.x + x, BASE.y + y, main.line[0][2] + 2);
      expect(floor.rim).toBe(false);
      expect(floor.h).toBeCloseTo(main.line[0][2], 0);
    }
  });

  it("donne au raccourci sa ligne, aucun point de passage entre les fourches", () => {
    const course = trackRace("a", "a", loopOf(forked()), BASE);
    const { points, checkpointIndexes } = course.racingLine;
    const [way] = course.ways;
    expect(course.ways).toHaveLength(1);
    expect(way.line.points).toHaveLength(points.length);
    expect(checkpointIndexes.length).toBeGreaterThanOrEqual(3);
    expect(checkpointIndexes.at(-1)).toBe(0);
    for (const index of checkpointIndexes) {
      expect(index < way.from || index > way.to).toBe(true);
    }
    // (les deux lignes se quittent et se rejoignent sans saut)
    for (const i of [way.from, way.to]) {
      expect(
        Math.hypot(
          way.line.points[i].x - points[i].x,
          way.line.points[i].y - points[i].y
        )
      ).toBeLessThan(12);
    }
    for (let i = way.from + 1; i <= way.to; i++) {
      const [a, b] = [way.line.points[i - 1], way.line.points[i]];
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(8);
    }
    // (et le raccourci ne franchit aucun point de passage)
    for (let i = way.from + 1; i <= way.to; i++) {
      const [a, b] = [way.line.points[i - 1], way.line.points[i]];
      for (const gate of course.checkpoints) {
        expect(crosses(a.x, a.y, b.x, b.y, gate.a, gate.b)).toBe(false);
      }
    }
  });

  it("met le départ hors des deux chemins, ou n'a pas de course", () => {
    // (deux anneaux qui se touchent par leurs fourches, tronc contre tronc)
    const straight: Parameters<typeof lay>[1] = [["straight"]];
    const rings = (apart: number): Piece[] => {
      const outer = lay(at(0, 0), [
        ["fork"],
        ["straight"],
        ["turn"],
        ["straight"],
        ["turn"],
        ["straight"],
        ["straight"],
        ["straight"],
        ["straight"],
        ["turn"],
        ["straight"],
        ["turn"],
        ...(apart > 0 ? [] : straight),
      ]);
      const merge: Piece = {
        id: 20,
        kind: "fork",
        ...at(0, -apart, 180),
        side: -1,
        rise: 1,
      };
      const inner = lay(
        at(256, 256, 90),
        [["turn"], ...(apart > 0 ? straight : []), ["turn"]],
        30
      );
      const between = apart > 0 ? lay(at(0, -apart), straight, 40) : [];
      return [...outer, merge, ...inner, ...between];
    };
    const tight = loopOf(rings(0));
    expect(tight.shorts).toHaveLength(1);
    expect(trackRace("a", "a", tight, BASE)).toBeNull();
    const loop = loopOf(rings(256));
    expect(loop.shorts).toHaveLength(1);
    const course = trackRace("a", "a", loop, BASE);
    const [way] = course.ways;
    expect(way.from).toBeGreaterThan(0);
    expect(way.to).toBeLessThan(course.racingLine.points.length);
    for (const index of course.racingLine.checkpointIndexes) {
      expect(index < way.from || index > way.to).toBe(true);
    }
  });

  it("laisse les autres pistes comme elles étaient", () => {
    const course = trackRace("a", "a", loopOf(ring()), BASE);
    expect(course.ways).toBeUndefined();
    const { points, checkpointIndexes } = course.racingLine;
    const gates = checkpointIndexes.length;
    expect(checkpointIndexes).toEqual(
      Array.from(
        { length: gates },
        (_, k) => Math.round(((k + 1) / gates) * points.length) % points.length
      )
    );
  });

  it("s'enregistre et se relit", () => {
    const pieces = forked(1);
    const raw = writeArchipel([{ ...newPlot("Île"), pieces }]);
    const { plots, known } = readArchipel(raw, () => "Île");
    const [plot] = plots;
    expect(known).toBe(true);
    expect(loopOf(plot.pieces).shorts).toHaveLength(1);
    expect(endOf(plot.pieces[1])).toEqual(endOf(pieces[1]));
  });
});
