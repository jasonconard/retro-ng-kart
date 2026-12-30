// @ts-expect-error: node (vitest), the types come without it
import { readFileSync } from "node:fs";
import type { BufferGeometry } from "three";
import { cragAt } from "../progression/climber";
import { STADIUM_FOLK, stadiumNpcs } from "./stadium-folk";
import {
  LEVEL,
  MID,
  MUD,
  STACKS,
  STADIUM_ID,
  TRUCK_HOME,
  WALL,
  floorAt,
  inGate,
  inStadium,
  polar,
  stadiumCrags,
} from "./stadium-layout";
import {
  CROWDS,
  crowdModel,
  gatesModel,
  haulModel,
  jibModel,
  mudModel,
  plateModel,
  standsModel,
  truckModel,
  wallModel,
  yardModel,
} from "./stadium-models";
import { StadiumShow } from "./stadium-show";

const crags = stadiumCrags();
const topAt = (x: number, y: number) =>
  Math.max(
    LEVEL - 20,
    ...crags.map((c) => cragAt(c, x, y)).filter((h) => !Number.isNaN(h))
  );
const triangles = (g: BufferGeometry) => g.getAttribute("position").count / 3;

describe("le Stade de la Casse", () => {
  it("a les mêmes flaques et le même milieu que l'outil qui pose son sol", () => {
    const { arenas } = JSON.parse(
      readFileSync("src/assets/hub/island1/arenas.json", "utf8")
    ) as { arenas: { id: string; mud?: number[][] }[] };
    const mud = arenas.find((one) => one.id === STADIUM_ID)?.mud ?? [];
    expect(mud).toHaveLength(MUD.length);
    for (const [k, [angle, away, r]] of MUD.entries()) {
      const [x, y] = polar(angle, away);
      expect(Math.hypot(mud[k][0] - x, mud[k][1] - y)).toBeLessThan(1);
      expect(mud[k][2]).toBe(r);
    }
  });

  it("ferme la piste de pneus, sauf à ses deux portes", () => {
    const open: number[] = [];
    for (let a = 0; a < 360; a += 1) {
      const [x, y] = polar(a, WALL + 5);
      if (topAt(x, y) < LEVEL) {
        open.push(a);
        expect(inGate(a) || inGate(a - 4) || inGate(a + 4), `${a}`).toBe(true);
      }
    }
    // (l'est et le nord, chacune plus large que trois karts)
    const wide = (from: number, to: number) =>
      (open.filter((a) => a >= from && a <= to).length * WALL * Math.PI) / 180;
    expect(wide(250, 290)).toBeGreaterThan(48);
    expect(wide(0, 20) + wide(340, 359)).toBeGreaterThan(48);
  });

  it("laisse passer un kart et la dépanneuse par les portes", () => {
    for (let d = 0; d < 520; d += 4) {
      for (const s of [-9, 0, 9]) {
        expect(topAt(MID.x + s, MID.y - d), `nord ${d}`).toBeLessThan(LEVEL);
        expect(topAt(MID.x + d, MID.y + s), `est ${d}`).toBeLessThan(LEVEL);
      }
    }
  });

  it("ne met jamais la boue sur toute la largeur de la piste", () => {
    for (let a = 0; a < 360; a += 3) {
      let muddy = 0;
      for (let r = 90; r < WALL; r += 2) {
        const [x, y] = polar(a, r);
        muddy += MUD.some(([b, away, size]) => {
          const [mx, my] = polar(b, away);
          return Math.hypot(x - mx, y - my) < size;
        })
          ? 2
          : 0;
      }
      expect(muddy, `${a}°`).toBeLessThan((WALL - 90) / 2);
    }
  });

  it("met ses gens hors des murs, chacun avec quelque chose à dire", () => {
    expect(stadiumNpcs()).toHaveLength(STADIUM_FOLK.length);
    for (const one of stadiumNpcs()) {
      expect(topAt(one.x, one.y), one.id).toBeLessThan(LEVEL);
      expect(one.lines).toHaveLength(one.linesEn!.length);
    }
    expect(inStadium(MID.x, MID.y, LEVEL)).toBe(true);
    expect(inStadium(STACKS[0].x, STACKS[0].y, LEVEL)).toBe(true);
    expect(inStadium(MID.x, MID.y - 700, LEVEL)).toBe(false);
  });

  it("tient dans son budget de triangles", () => {
    const crowd = Array.from({ length: CROWDS }, (_, k) =>
      triangles(crowdModel(k))
    ).reduce((a, b) => a + b, 0);
    const near = [
      standsModel(),
      wallModel(),
      gatesModel(),
      yardModel(),
      mudModel(),
      plateModel(),
      jibModel(),
      truckModel(),
      haulModel(),
    ]
      .map(triangles)
      .reduce((a, b) => a + b, 0);
    const far = [
      standsModel(true),
      wallModel(true),
      gatesModel(true),
      yardModel(true),
    ]
      .map(triangles)
      .reduce((a, b) => a + b, 0);
    expect(near + crowd).toBeLessThan(70_000);
    expect(far).toBeLessThan(7000);
  });
});

describe("le spectacle du stade", () => {
  const game = {
    between: false,
    thrill: 0,
    wreckSpot: () => ({ x: MID.x - 180, y: MID.y + 90 }),
  };
  const play = (show: StadiumShow, seconds: number, on = game) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      show.tick(1 / 60, on);
      expect(Math.abs(show.truck.pitch)).toBeLessThan(0.6);
      expect(show.truck.h).toBeCloseTo(floorAt(show.truck.x, show.truck.y), 5);
      expect(topAt(show.truck.x, show.truck.y)).toBeLessThan(LEVEL);
    }
  };

  it("enflamme le public au choc, puis il se rassoit", () => {
    const show = new StadiumShow();
    show.tick(1 / 60, { ...game, thrill: 1 });
    expect(show.roar).toBe(1);
    play(show, 3);
    expect(show.roar).toBe(0);
  });

  it("envoie la dépanneuse chercher une épave entre deux manches", () => {
    const show = new StadiumShow();
    play(show, 1);
    expect(show.errand).toBe("home");
    play(show, 4, { ...game, between: true });
    expect(show.errand).not.toBe("home");
    // (la manche suivante s'annonce : elle ressort chargée)
    play(show, 0.6);
    expect(show.truck.loaded).toBe(true);
    play(show, 5);
    expect(show.errand).toBe("home");
    expect(show.truck.loaded).toBe(false);
    expect(
      Math.hypot(show.truck.x - TRUCK_HOME.x, show.truck.y - TRUCK_HOME.y)
    ).toBeLessThan(2);
  });

  it("reste à la casse sans épave, et sans partie", () => {
    const show = new StadiumShow();
    show.tick(1 / 60, { between: true, thrill: 0, wreckSpot: () => null });
    show.tick(1 / 60, null);
    expect(show.errand).toBe("home");
  });
});
