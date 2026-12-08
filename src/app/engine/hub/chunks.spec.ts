import { Group, Mesh } from "three";
import { CHUNK, Chunks } from "./chunks";
import type { Island } from "./island";

/** A flat meadow of 3 × 3 chunks, all loaded, one road across it */
function fakeIsland(): Island {
  const cols = CHUNK * 3 + 1;
  return {
    info: {
      cols,
      rows: cols,
      cell: 16,
      region: CHUNK * 3,
      heightUnit: 1,
      biomes: [{ id: "meadow", name: "Prairie", color: [110, 160, 80] }],
      roadColor: [90, 90, 90],
      bridgeColor: [120, 100, 80],
      lavaColor: [200, 60, 20],
      waterColor: [40, 90, 160],
      iceColor: [200, 220, 240],
      roads: [
        [
          [0, 1500],
          [3000, 1500],
        ],
      ],
      tunnels: [],
    },
    region: () => ({}),
    ensureRegion: () => Promise.resolve(null),
    pointHeight: () => 20,
    pointAttr: () => 0,
    pointShore: () => 0,
    pointLoaded: () => true,
    heightAt: () => 20,
    attrAt: () => 0,
  } as unknown as Island;
}

function meshes(parent: Group): Mesh[] {
  return parent.children.filter(
    (child): child is Mesh => child instanceof Mesh
  );
}

describe("Chunks", () => {
  // The kart in the middle chunk (1, 1): 1024 map px a chunk
  const x = 1500;
  const y = 1500;

  it("builds a chunk in slices across frames when the budget is spent", () => {
    const parent = new Group();
    const chunks = new Chunks(fakeIsland(), parent, 1, 1, 0);
    // (no time at all a frame: one slice each, the kart's chunk not done at once)
    chunks.update(x, y);
    expect(chunks.ready(x, y)).toBe(false);
    let frames = 1;
    while (!chunks.ready(x, y) && frames < 1000) {
      chunks.update(x, y);
      frames++;
    }
    expect(chunks.ready(x, y)).toBe(true);
    expect(frames).toBeGreaterThan(CHUNK);
    expect(meshes(parent).length).toBe(1);
    chunks.dispose();
  });

  it("builds every chunk around at once with time enough (a teleport)", () => {
    const parent = new Group();
    const chunks = new Chunks(fakeIsland(), parent, 1, 1, 0);
    chunks.update(x, y, Infinity);
    expect(chunks.ready(x, y)).toBe(true);
    expect(meshes(parent).length).toBe(9);
    // (the fine chunks' road ribbons laid on them)
    const center = meshes(parent).find(
      (mesh) => mesh.position.x === 1024 && mesh.position.y === -1024
    );
    expect(center?.children.length).toBeGreaterThan(0);
    chunks.dispose();
  });

  it("draws no ribbon along a road's stretch through the town (its avenue painted)", () => {
    const island = fakeIsland();
    island.info.roadTown = [[[600, 2400]]];
    const parent = new Group();
    const chunks = new Chunks(island, parent, 1, 1, 0);
    chunks.update(x, y, Infinity);
    // (the middle chunk, 1024 to 2048 px along the road: all of it in town)
    const center = meshes(parent).find(
      (mesh) => mesh.position.x === 1024 && mesh.position.y === -1024
    );
    expect(center?.children.length).toBe(0);
    // (the first chunk: its ribbon up to the town)
    const first = meshes(parent).find(
      (mesh) => mesh.position.x === 0 && mesh.position.y === -1024
    );
    expect(first?.children.length).toBeGreaterThan(0);
    chunks.dispose();
  });

  it("drops the chunk under way when the kart has gone on", () => {
    const parent = new Group();
    const chunks = new Chunks(fakeIsland(), parent, 0, 0, 0);
    chunks.update(x, y);
    expect(chunks.ready(x, y)).toBe(false);
    // (now in the first chunk: the middle one no longer wanted, the first one built)
    const far = 500;
    for (let k = 0; k < 1000 && !chunks.ready(far, far); k++) {
      chunks.update(far, far);
    }
    expect(chunks.ready(far, far)).toBe(true);
    expect(chunks.ready(x, y)).toBe(false);
    chunks.dispose();
  });
});
