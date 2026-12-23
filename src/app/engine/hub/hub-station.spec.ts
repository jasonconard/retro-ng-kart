import { describe, expect, it } from "vitest";
import info from "../../../assets/hub/island1/island.json";
import { PAD_LENGTH, PAD_WIDTH } from "./hub-boost";
import {
  AntiGravitySection,
  isRibbon,
  prepareRibbon,
} from "../world/antigravity";
import { DeckMesh, deckMesh, warpDeckMesh } from "./hub-decks";
import type { IslandDeck } from "./hub-platforms";
import { SOLAR_HALF, solarPanels } from "./hub-station";

const station = info.station;
const deck = info.decks.find((d) => d.id === "station-circuit")!;
const line = deck.line as number[][];
const [x0, y0] = station.box;

describe("la Station orbitale : son décor et ses planches", () => {
  it("garde ses panneaux solaires hors de la route", () => {
    for (const [u, v] of solarPanels()) {
      for (const [x, y] of line) {
        const dx = Math.abs(x - x0 - u) - SOLAR_HALF[0];
        const dy = Math.abs(y - y0 - v) - SOLAR_HALF[1];
        const room = Math.hypot(Math.max(0, dx), Math.max(0, dy));
        // (le bord du muret, et de quoi passer)
        expect(room, `panneau (${u}, ${v})`).toBeGreaterThan(
          deck.half + deck.rim + 20
        );
      }
    }
  });

  it("pose ses planches à plat sur la route, la moitié au plus", () => {
    const [px0, py0, px1, py1] = station.plaza;
    expect(station.boosts.length).toBe(3);
    for (const [x, y, , back, front] of station.boosts) {
      expect(Math.abs(front - back)).toBeLessThan(PAD_LENGTH * 0.3);
      if (x > px0 && x < px1 && y > py0 && y < py1) {
        expect(back).toBe(station.z);
        continue;
      }
      const near = Math.min(
        ...line.map(([lx, ly]) => Math.hypot(lx - x, ly - y))
      );
      expect(near + PAD_WIDTH / 2).toBeLessThanOrEqual(deck.half);
      expect(PAD_WIDTH).toBeLessThanOrEqual(deck.half);
    }
  });

  it("dessine sa route tordue sur la surface où les karts roulent", async () => {
    const features = (await import("../../../assets/hub/island1/features.json"))
      .default as unknown as {
      circuits: { id: string; antiGravity?: AntiGravitySection[] }[];
    };
    const tracks = features.circuits
      .find((c) => c.id === "orbital-station")!
      .antiGravity!.filter(isRibbon)
      .map((ribbon) => prepareRibbon(ribbon));
    const track = deck as unknown as IslandDeck;
    /** La route dessinée et la vraie, au milieu de ses diagonales : leurs écarts */
    const gaps = ({ position, color }: DeckMesh) => {
      const plates = new Set([0x8d, 0x85].map((c) => (c / 255).toFixed(3)));
      const bent = [...position];
      warpDeckMesh(bent, tracks);
      const out: number[] = [];
      for (let v = 0; v < position.length; v += 9) {
        // (la route seule, à la couleur de ses plaques)
        const flat = middle(position, v);
        const drawn = middle(bent, v);
        if (plates.has(color[v].toFixed(3)) && warpDeckMesh(flat, tracks)) {
          out.push(Math.hypot(...flat.map((c, k) => c - drawn[k])));
        }
      }
      return out.sort((a, b) => b - a);
    };
    const plain = deckMesh(track);
    const cut = deckMesh(track, tracks);
    // (coupée plus fin là où elle se tord : quelques milliers de triangles au plus)
    const more = (cut.position.length - plain.position.length) / 9;
    expect(more).toBeGreaterThan(0);
    expect(more).toBeLessThan(5000);
    const [before, after] = [gaps(plain), gaps(cut)];
    expect(before[0]).toBeGreaterThan(2);
    expect(after[Math.floor(after.length * 0.05)]).toBeLessThan(0.6);
  });
});

/** Le milieu du premier et du troisième sommet d'un triangle */
function middle(position: ArrayLike<number>, v: number): number[] {
  return [0, 1, 2].map((c) => (position[v + c] + position[v + 6 + c]) / 2);
}
