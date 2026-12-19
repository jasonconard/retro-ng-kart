import {
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Scene,
} from "three";
import { describe, expect, it } from "vitest";
import { CraterCull } from "./hub-crater-cull";
import { LAVA_CRATER } from "./hub-crater";
import { HubDecks } from "./hub-decks";
import type { IslandDeck } from "./hub-platforms";
import type { IslandTunnel } from "./hub-tunnels";

/** The forges' tunnel through the wall (island1: inner portal in the bowl) */
const FORGES: IslandTunnel = {
  a: [24_513, 7342, 98.6],
  b: [24_142, 6602, 163.3],
  half: 30,
  width: 48,
};
/** The arch's tunnel, in the bowl: not through the wall */
const ARCH: IslandTunnel = {
  a: [24_497, 5287, 345],
  b: [24_517, 5017, 345],
  half: 30,
  width: 48,
};

/** A small flat mesh round (x, y) (map px) at height z */
function patch(x: number, y: number, z: number): Mesh {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute(
      [x - 5, -y, z, x + 5, -y, z, x, -y - 5, z].map(Number),
      3
    )
  );
  return new Mesh(geometry, new MeshBasicMaterial());
}

describe("hub crater cull: Lava Works' bowl out of sight from outside", () => {
  const cull = new CraterCull([FORGES, ARCH]);
  const { x: cx, y: cy } = LAVA_CRATER;

  it("hides the bowl from outside under the crest, not from inside nor above", () => {
    // (south-east of the volcano, off the tunnel's line, on the ground)
    expect(cull.update(25_200, 7200, 300)).toBe(1);
    expect(cull.hidden).toBe(true);
    // (in the crater, on the crest, high above it)
    expect(cull.update(cx, cy + 900, 200)).toBe(0);
    expect(cull.update(cx + 1600, cy, 640)).toBe(0);
    expect(cull.update(25_200, 7200, 900)).toBe(0);
    expect(cull.hidden).toBe(false);
  });

  it("draws all of it from inside the forges' tunnel", () => {
    // (half way through it)
    expect(cull.update(24_330, 6970, 140)).toBe(0);
  });

  it("keeps what is seen through the tunnel from in front of its mouth", () => {
    // (on its axis, 390 px before its outer portal, low: it looks through)
    expect(cull.update(24_687, 7689, 76)).toBe(2);
    expect(cull.hider).not.toBeNull();
    // (just beyond its inner portal, on its axis: seen; across the bowl, off it: not)
    expect(cull.levelOf(24_100, 6520, 10, 190, 170)).toBe(1);
    expect(cull.levelOf(22_700, 6300, 10, 190, 170)).toBe(2);
    // (far along its axis but high: over its sight)
    expect(cull.levelOf(23_400, 5050, 10, 520, 500)).toBe(2);
    expect(cull.hides(1)).toBe(false);
    expect(cull.hides(2)).toBe(true);
    // (beside its mouth, off its line: none seen through it)
    expect(cull.update(24_900, 7500, 120)).toBe(1);
    expect(cull.hides(1)).toBe(true);
  });

  it("never hides what stands over the crest or beyond the bowl", () => {
    // (a tall chimney on the wall, a thing on the outer slope)
    expect(cull.levelOf(cx + 1000, cy, 20, 700, 300)).toBe(0);
    expect(cull.levelOf(cx + 1700, cy, 20, 400, 300)).toBe(0);
    expect(cull.levelOfMesh(patch(cx - 600, cy, 200))).toBe(2);
    expect(cull.levelOfMesh(patch(cx - 600, cy, 600))).toBe(0);
  });

  it("hides a deck in the bowl, not one elsewhere, from outside", () => {
    const scene = new Scene();
    const far = new Scene();
    const deck = (id: string, x: number, y: number): IslandDeck => ({
      id,
      style: "iron",
      half: 20,
      rim: 4,
      line: [0, 1, 2, 3, 4].map((k): [number, number, number] => [
        x + k * 40,
        y,
        200,
      ]),
      rails: [],
      piers: [],
    });
    const decks = new HubDecks(
      scene,
      far,
      [deck("in", cx - 700, cy), deck("out", 12_000, 12_000)],
      () => 0,
      (mesh) => cull.levelOfMesh(mesh)
    );
    const [inBowl, elsewhere] = scene.children as Mesh[];
    cull.update(25_200, 7200, 300);
    decks.update(25_200, -7200, 3000, 0, Infinity, (level) =>
      cull.hides(level)
    );
    expect(inBowl.visible).toBe(false);
    expect(elsewhere.visible || far.children[1].visible).toBe(true);
    cull.update(cx, cy, 200);
    decks.update(cx, -cy, 3000, 0, Infinity, (level) => cull.hides(level));
    expect(inBowl.visible).toBe(true);
  });
});
