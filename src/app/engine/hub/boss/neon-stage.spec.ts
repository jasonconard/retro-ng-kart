import { TunnelTerrain } from "../hub-tunnels";
import { KartClimb } from "../progression/kart-climb";
import { readIsland } from "../tiny/island-bench";
import {
  drawFigure,
  fair,
  goldTiles,
  playable,
  RED_MOST,
} from "./neon-patterns";
import { sequence } from "./dj-neon-sim";
import { NeonBeat } from "./neon-beat";
import {
  BOOTH,
  NEIGHBOURS,
  NEON_ARENA,
  NEON_DOOR,
  neonBoxes,
  PLUGS,
  SPEAKER_RADIUS,
  SPEAKERS,
  STAGE_RADIUS,
  stageCrag,
  TILE,
  tileAt,
  TILES,
  withNeonStage,
} from "./neon-stage";

const apart = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

describe("la scène de DJ Néon", () => {
  it("au-dessus de tout le toit, dans son parapet ; l'entrée, sur l'héliport", async () => {
    const { x, y, floor } = NEON_ARENA;
    const { island } = await readIsland([{ x, y, r: 400 }]);
    let top = 0;
    for (let a = 0; a < 360; a += 6) {
      for (let r = 0; r <= 316; r += 12) {
        const h = island.heightAt(
          x + Math.cos((a * Math.PI) / 180) * r,
          y + Math.sin((a * Math.PI) / 180) * r
        );
        // (toujours au-dessus du toit, jamais du vide)
        expect(h).toBeGreaterThan(560);
        top = Math.max(top, h);
      }
    }
    // (les lampadaires du niveau haut : 22 px)
    expect(floor! - top).toBeGreaterThanOrEqual(22);
    expect(floor! - top).toBeLessThan(40);
    expect(island.heightAt(NEON_DOOR.x, NEON_DOOR.y)).toBeCloseTo(
      NEON_DOOR.h,
      -1
    );
  });

  it("tendue, on y roule partout, voitures et lampadaires dessous ; ôtée, le toit revient", async () => {
    const { x, y, floor } = NEON_ARENA;
    const { island } = await readIsland([{ x, y, r: 400 }]);
    const terrain = new TunnelTerrain(island);
    const climb = new KartClimb();
    terrain.crags = climb.crags;
    const roof = terrain.heightAt(x + 100, y);
    climb.crags.set("scene", [stageCrag()]);
    for (let a = 0; a < 360; a += 5) {
      for (let r = 0; r <= 316; r += 8) {
        const px = x + Math.cos((a * Math.PI) / 180) * r;
        const py = y + Math.sin((a * Math.PI) / 180) * r;
        // (comme en jeu : le sol demandé à la hauteur du kart)
        terrain.attend(floor!);
        expect(terrain.heightAt(px, py)).toBe(floor);
        expect(terrain.ground(px, py)).toBeGreaterThan(0.8);
        expect(terrain.isWater(px, py)).toBe(false);
      }
    }
    climb.crags.set("scene", []);
    terrain.attend(roof);
    expect(terrain.heightAt(x + 100, y)).toBeCloseTo(roof);
  });

  it("l'arène ajoutée à celles de l'île, une seule fois, avec sa porte", () => {
    const [own] = withNeonStage([]);
    expect(own.door).toEqual(NEON_DOOR);
    expect(withNeonStage(withNeonStage([]))).toEqual([own]);
    const crag = stageCrag();
    expect(crag).toMatchObject({ kind: "round", top: NEON_ARENA.floor });
    // (le sol va plus loin que le dôme : jamais de vide sous une roue)
    expect(STAGE_RADIUS).toBeGreaterThan(NEON_ARENA.radius + 26);
  });

  it("chaque point de la piste a sa dalle ; la platine n'en a pas", () => {
    expect(TILES).toHaveLength(44);
    expect(tileAt(5, -8)).toBe(-1);
    for (const [k, tile] of TILES.entries()) {
      expect(tileAt(tile.x + 30, tile.y - 30)).toBe(k);
      expect(NEIGHBOURS[k].length).toBeGreaterThanOrEqual(2);
    }
    for (let a = 0; a < 6.28; a += 0.05) {
      expect(tileAt(Math.cos(a) * 310, Math.sin(a) * 310)).toBeGreaterThan(-1);
    }
  });

  it("prises, caisses, enceintes, platine : rien l'un sur l'autre", () => {
    const boxes = neonBoxes({ ...NEON_ARENA, x: 0, y: 0 });
    for (const [k, two] of PLUGS.entries()) {
      for (const plug of two) {
        expect(Math.hypot(plug.x, plug.y)).toBeGreaterThan(BOOTH + 40);
        expect(Math.hypot(plug.x, plug.y)).toBeLessThan(250);
        expect(apart(plug, SPEAKERS[k])).toBeGreaterThan(SPEAKER_RADIUS + 40);
        for (const box of boxes) {
          expect(apart(plug, box)).toBeGreaterThan(48);
        }
      }
    }
  });
});

describe("les figures de la piste", () => {
  it("jamais trop de rouge, une dalle sûre à côté de chaque rouge", () => {
    expect(playable().length).toBeGreaterThan(20);
    for (const { red } of playable()) {
      expect(fair(red)).toBe(true);
      expect(red.filter(Boolean).length / TILES.length).toBeLessThan(RED_MOST);
    }
    expect(fair(TILES.map(() => true))).toBe(false);
  });

  it("la dalle du kart en est toujours, et jamais deux fois la même figure", () => {
    const luck = sequence(9);
    let last = null as ReturnType<typeof drawFigure>["figure"] | null;
    for (let n = 0; n < 400; n++) {
      const under = Math.floor(luck() * TILES.length);
      const { figure, red } = drawFigure(under, last, luck);
      expect(red[under]).toBe(true);
      expect(figure).not.toBe(last);
      last = figure;
    }
  });

  it("les dorées : sûres, à portée, ailleurs que sous le kart", () => {
    const luck = sequence(5);
    for (let n = 0; n < 400; n++) {
      const a = luck() * 6.28;
      const r = 60 + luck() * 230;
      const kart = { x: Math.cos(a) * r, y: Math.sin(a) * r, way: luck() * 6 };
      const under = tileAt(kart.x, kart.y);
      const { red } = drawFigure(under, null, luck);
      const gold = goldTiles(kart, red, 172, 2, luck);
      expect(gold.length).toBeGreaterThan(0);
      for (const k of gold) {
        expect(red[k]).toBe(false);
        expect(k).not.toBe(under);
        expect(apart(TILES[k], kart)).toBeGreaterThan(TILE * 0.9);
        expect(apart(TILES[k], kart)).toBeLessThan(172);
      }
    }
  });
});

describe("l'horloge du morceau", () => {
  it("les temps, la prochaine mesure, une pause, un autre tempo", () => {
    const beat = new NeonBeat(1000, 120);
    expect(beat.at(2000)).toBe(2);
    expect(beat.when(4)).toBe(3000);
    expect(beat.nextBar(2100)).toBe(4);
    expect(beat.nextBar(2900, 1)).toBe(8);
    expect(beat.pulse(1500)).toBeCloseTo(1);
    expect(beat.pulse(500)).toBe(0);
    beat.shift(700);
    expect(beat.at(2700)).toBe(2);
    beat.change(5000, 100);
    expect(beat.at(5600)).toBeCloseTo(1);
  });
});
