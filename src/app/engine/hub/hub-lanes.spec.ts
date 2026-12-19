import { Mesh, Scene } from "three";
import { describe, expect, it } from "vitest";
import type { AiState } from "../models/racer";
import type { RacingLine } from "../ai/racing-line";
import { DeckBelt, HubLanes, LaneKart, beltState } from "./hub-lanes";
import type { IslandDeck } from "./hub-platforms";

describe("hub lanes: a deck's conveyor belts, two lanes swapping", () => {
  // (a straight deck heading east at 100 px, a point every 16 px; its left: north)
  const belt: DeckBelt = {
    from: 10,
    to: 40,
    first: 1,
    cycle: 6,
    notice: 1,
    phase: 0,
    fast: 1.25,
    slow: 0.7,
  };
  const deck: IslandDeck = {
    id: "test",
    style: "iron",
    half: 52,
    rim: 8,
    line: Array.from({ length: 51 }, (_, k): [number, number, number] => [
      k * 16,
      0,
      100,
    ]),
    rails: [[0, 50, 3]],
    piers: [],
    belts: [belt],
  };
  const kart = (y: number, h = 100): LaneKart => ({
    x: 400,
    y,
    h,
    airborne: false,
    belt: undefined,
    ai: undefined,
  });

  it("swaps every cycle, told before, from its phase", () => {
    expect(beltState(belt, 0)).toEqual({ fast: 1, told: false });
    expect(beltState(belt, 4.9)).toEqual({ fast: 1, told: false });
    expect(beltState(belt, 5.2)).toEqual({ fast: 1, told: true });
    expect(beltState(belt, 6.1)).toEqual({ fast: 2, told: false });
    expect(beltState(belt, 12.1)).toEqual({ fast: 1, told: false });
    // (before its phase, the other way round; another phase, another lane first)
    expect(beltState(belt, -1).fast).toBe(2);
    expect(beltState({ ...belt, first: 2, phase: 3 }, 4).fast).toBe(2);
    expect(beltState({ ...belt, first: 2, phase: 3 }, 1).fast).toBe(1);
  });

  it("carries the kart on the fast lane, holds it back on the slow one, eased", () => {
    const lanes = new HubLanes(null, [deck]);
    const left = kart(-20);
    const right = kart(20);
    lanes.tick([left, right], 0);
    expect(left.belt).toBeGreaterThan(1);
    expect(left.belt).toBeLessThan(1.25);
    expect(right.belt).toBeLessThan(1);
    expect(right.belt).toBeGreaterThan(0.7);
    for (let n = 0; n < 20; n++) {
      lanes.tick([left, right], 0.1);
    }
    expect(left.belt).toBe(1.25);
    expect(right.belt).toBe(0.7);
    // (swapped: the other way round)
    for (let n = 0; n < 30; n++) {
      lanes.tick([left, right], 7);
    }
    expect(left.belt).toBe(0.7);
    expect(right.belt).toBe(1.25);
    // (off the belt: back to nothing)
    left.x = 100;
    for (let n = 0; n < 30; n++) {
      lanes.tick([left], 7);
    }
    expect(left.belt).toBeUndefined();
  });

  it("is nothing to a kart on the ground under the deck, kept in the air", () => {
    const lanes = new HubLanes(null, [deck]);
    const under = kart(-20, 20);
    lanes.tick([under], 0);
    expect(under.belt).toBeUndefined();
    const flying = { ...kart(-20), airborne: true, belt: 0.8 };
    lanes.tick([flying], 0);
    expect(flying.belt).toBe(0.8);
  });

  it("has the AIs pick the fast lane a little ahead, their own line elsewhere", () => {
    const lanes = new HubLanes(null, [deck]);
    // (the line 10 px right of the deck's middle: south)
    const line: RacingLine = {
      points: deck.line.map(([x]) => ({ x, y: 10 })),
      clearance: deck.line.map(() => 40),
    };
    const ai = (x: number): LaneKart => ({
      ...kart(10),
      x,
      ai: { lineIndex: Math.round(x / 16), offset: 0 } as AiState,
    });
    const racer = ai(400);
    lanes.tick([racer], 0, line);
    // (the left lane's middle, 26 px north of the deck's: 36 px left of the line,
    // offsetPoint's negative)
    expect(racer.ai!.lane).toBeCloseTo(-36);
    lanes.tick([racer], 5.5, line);
    expect(racer.ai!.lane).toBeCloseTo(16);
    // (before the stretch on its deck: already; off the deck: none)
    const before = ai(100);
    lanes.tick([before], 0, line);
    expect(before.ai!.lane).toBeCloseTo(-36);
    const far = { ...ai(400), y: 80 };
    lanes.tick([far], 0, line);
    expect(far.ai!.lane).toBeUndefined();
  });

  it("draws one mesh a stretch, its lanes' looks swapped with them and blinking before", () => {
    const scene = new Scene();
    const lanes = new HubLanes(scene, [deck]);
    expect(scene.children.length).toBe(1);
    const mesh = scene.children[0] as Mesh;
    const uv = () => [...mesh.geometry.getAttribute("uv").array];
    // (31 points, two lanes of two edges; 30 segments, two quads each)
    expect(mesh.geometry.getAttribute("position").count).toBe(31 * 4);
    expect(mesh.geometry.index!.count).toBe(30 * 2 * 6);
    lanes.render(0);
    const first = uv();
    // (the left lane on the fast column, along the way; the right on the slow one)
    expect(first[0]).toBeLessThan(0.5);
    expect(first[4]).toBeGreaterThan(0.5);
    lanes.render(6.5);
    const second = uv();
    expect(second[0]).toBeGreaterThan(0.5);
    expect(second).not.toEqual(first);
    // (told: blinking between the two looks)
    const looks = new Set<number>();
    for (let t = 5.05; t < 6; t += 0.05) {
      lanes.render(t);
      looks.add(uv()[0]);
    }
    expect(looks.size).toBe(2);
    lanes.dispose();
    expect(scene.children.length).toBe(0);
  });
});
