import { Group, Mesh } from "three";
import { CHUNK, Chunks, chunkSpans, flatFacets, nearRiver } from "./chunks";
import { ATTR_WATER } from "./island";
import type { Island } from "./island";

/** A flat meadow of 3 × 3 chunks, all loaded, one road across it */
function fakeIsland(cols = CHUNK * 3 + 1, rows = cols): Island {
  return {
    info: {
      cols,
      rows,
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
    groundHeight: () => 20,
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

  it("tiles the map to its last point: a last column's chunk as tall as the others", () => {
    // (the island's own grid: 1792 x 1280 points, 63 cells in its last column's and
    // last row's chunks; one count for both axes left those a row or a column short,
    // a trench a cell wide along their side)
    const info = { cols: 1792, rows: 1280 };
    for (const step of [1, 2, 4, 8]) {
      expect(chunkSpans(info, 27, 8, step)).toEqual([
        Math.ceil(63 / step),
        CHUNK / step,
      ]);
      expect(chunkSpans(info, 3, 19, step)).toEqual([
        CHUNK / step,
        Math.ceil(63 / step),
      ]);
    }
    expect(chunkSpans(info, 0, 0, 1)).toEqual([CHUNK, CHUNK]);
    // The mesh itself: 3 chunks across (the last one 63 cells wide), 3 down
    const parent = new Group();
    const chunks = new Chunks(
      fakeIsland(CHUNK * 3, CHUNK * 3 + 1),
      parent,
      1,
      1,
      0
    );
    chunks.update(x, y, Infinity);
    const last = meshes(parent).find(
      (mesh) => mesh.position.x === 2048 && mesh.position.y === -1024
    );
    last?.geometry.computeBoundingBox();
    const box = last?.geometry.boundingBox;
    expect(box?.max.x).toBe(63 * 16);
    expect(box?.min.y).toBe(-CHUNK * 16);
    chunks.dispose();
  });

  it("gives a facet one biome and one paint at its three vertices (flat on WebGL and WebGPU alike)", () => {
    expect(flatFacets([1, 2, 3, 4, 4, 5])).toEqual([3, 3, 3, 5, 5, 5]);
    // (two biomes in stripes, ponds: shore facets whose corners differ)
    const island = fakeIsland();
    island.info.biomes.push({
      id: "forest",
      name: "Forêt",
      color: [40, 110, 50],
      ground: 0.8,
    });
    island.pointAttr = (i: number, j: number) =>
      (Math.floor(i / 3) % 2) | ((i + 2 * j) % 7 === 0 ? ATTR_WATER : 0);
    const parent = new Group();
    const chunks = new Chunks(island, parent, 1, 1, 0);
    chunks.update(x, y, Infinity);
    const seen = new Set<number>();
    for (const mesh of meshes(parent)) {
      for (const name of ["hubBiome", "hubPlain"]) {
        const values = mesh.geometry.getAttribute(name).array;
        for (let k = 0; k < values.length; k += 3) {
          expect(values[k], name).toBe(values[k + 2]);
          expect(values[k + 1], name).toBe(values[k + 2]);
          seen.add(values[k]);
        }
      }
    }
    expect(seen.has(0) && seen.has(1)).toBe(true);
    chunks.dispose();
    // (a whole chunk built and read: slow on the CI runners)
  }, 30_000);

  it("refait ensemble les morceaux dont le sol a changé, l'ancien montré d'ici là", () => {
    const parent = new Group();
    const island = fakeIsland();
    let height = 20;
    island.pointHeight = () => height;
    const chunks = new Chunks(island, parent, 1, 1, 0);
    chunks.update(x, y, Infinity);
    const before = meshes(parent);
    height = 80;
    // (deux morceaux, tout juste)
    chunks.redo([0, 0, 2048, 1024]);
    expect(chunks.busy).toBe(true);
    const top = (mesh: Mesh) => {
      const { array } = mesh.geometry.getAttribute("position");
      return Math.max(...[...array].filter((_, k) => k % 3 === 2));
    };
    let frames = 0;
    while (chunks.busy && frames < 2000) {
      const shown = meshes(parent);
      expect(shown.filter((mesh) => top(mesh) > 60)).toHaveLength(0);
      chunks.update(x, y);
      frames++;
    }
    expect(frames).toBeGreaterThan(CHUNK);
    const after = meshes(parent);
    expect(after).toHaveLength(before.length);
    expect(after.filter((mesh) => !before.includes(mesh))).toHaveLength(2);
    expect(after.filter((mesh) => top(mesh) > 60)).toHaveLength(2);
    // (refaire pendant qu'on refait : le dernier sol gagne, rien ne reste en trop)
    height = 120;
    chunks.redo([0, 0, 2048, 1024]);
    chunks.update(x, y);
    height = 200;
    chunks.redo([0, 0, 2048, 1024]);
    chunks.update(x, y, Infinity);
    expect(chunks.busy).toBe(false);
    expect(meshes(parent)).toHaveLength(before.length);
    expect(
      meshes(parent).filter((mesh) => Math.abs(top(mesh) - 200) < 1)
    ).toHaveLength(2);
    chunks.dispose();
    expect(meshes(parent)).toHaveLength(0);
  }, 30_000);

  it("parti plus loin pendant qu'on refait : jamais l'ancien sol au retour", () => {
    const parent = new Group();
    const island = fakeIsland(CHUNK * 6 + 1);
    let height = 20;
    island.pointHeight = () => height;
    const chunks = new Chunks(island, parent, 1, 1, 0);
    const row = 2.5 * 1024;
    chunks.update(row, row, Infinity);
    height = 80;
    chunks.redo([0, 0, 6 * 1024, 6 * 1024]);
    // (un premier morceau refait, pas montré encore ; puis un morceau plus à l'est)
    for (let frame = 0; frame < 200; frame++) {
      chunks.update(row, row);
    }
    expect(chunks.busy).toBe(true);
    chunks.update(row + 1024, row, Infinity);
    chunks.update(row + 1024, row, Infinity);
    expect(chunks.busy).toBe(false);
    const top = (mesh: Mesh) => {
      const { array } = mesh.geometry.getAttribute("position");
      return Math.max(...[...array].filter((_, k) => k % 3 === 2));
    };
    const near = meshes(parent).filter(
      (mesh) => Math.abs(mesh.position.x - 3 * 1024) <= 1024
    );
    expect(near).toHaveLength(9);
    expect(near.filter((mesh) => top(mesh) < 60)).toHaveLength(0);
    chunks.dispose();
    expect(meshes(parent)).toHaveLength(0);
  }, 30_000);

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

  it("carries its road's surface along a ribbon, none on a circuit's track", () => {
    const island = fakeIsland();
    const across = (looks: (number | null)[]) => {
      island.info.roadSurfaces = looks.map((look) =>
        look === null ? null : [[0, look] as [number, number], [9000, look]]
      );
      const parent = new Group();
      const chunks = new Chunks(island, parent, 1, 1, 0);
      chunks.update(x, y, Infinity);
      const center = meshes(parent).find(
        (mesh) => mesh.position.x === 1024 && mesh.position.y === -1024
      );
      const ribbon = center?.children[0] as Mesh;
      const road = ribbon.geometry.getAttribute("hubRoad");
      const seen = {
        points: road.count,
        look: road.array[2],
        half: road.array[3],
      };
      expect(ribbon.geometry.getAttribute("position").count).toBe(road.count);
      chunks.dispose();
      return seen;
    };
    const roads = island.info.roads.length;
    const track = across(Array.from({ length: roads }, () => null));
    const earth = across(Array.from({ length: roads }, () => 1));
    expect(track.look).toBe(0);
    expect(earth.look).toBe(1);
    expect(earth.half).toBeGreaterThan(0);
    expect(earth.points).toBeGreaterThan(track.points);
  });

  it("folds no ribbon over itself in a turn tighter than its half width", () => {
    const island = fakeIsland();
    // (a circuit's wide track round a hairpin of 20 px, a trail's sharp bend)
    island.info.roads = [
      [
        [1200, 1400],
        [1500, 1400],
        [1520, 1420],
        [1500, 1440],
        [1200, 1440],
      ],
      [
        [1300, 1700],
        [1500, 1700],
        [1480, 1600],
      ],
    ];
    island.info.roadHalves = [52, 13];
    island.info.roadStyles = ["road", "trail"];
    const parent = new Group();
    const chunks = new Chunks(island, parent, 1, 1, 0);
    chunks.update(x, y, Infinity);
    const center = meshes(parent).find(
      (mesh) => mesh.position.x === 1024 && mesh.position.y === -1024
    );
    const ribbon = center?.children[0] as Mesh;
    const at = ribbon.geometry.getAttribute("position").array;
    // (each triangle's area seen from above, signed: none turned over)
    const areas: number[] = [];
    for (let v = 0; v < at.length; v += 9) {
      areas.push(
        ((at[v + 3] - at[v]) * (at[v + 7] - at[v + 1]) -
          (at[v + 6] - at[v]) * (at[v + 4] - at[v + 1])) /
          2
      );
    }
    // (seen from above with y up: the ribbon's triangles turn clockwise)
    expect(areas.length).toBeGreaterThan(100);
    expect(Math.min(...areas)).toBeLessThan(-100);
    expect(Math.max(...areas)).toBeLessThan(0.01);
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

describe("les bassins de port (style dessiné, étape 3d)", () => {
  const river: [number, number][] = [
    [0, 0],
    [1000, 0],
  ];

  it("garde l'eau près d'une grande rivière comme rivière, le reste en bassin", () => {
    expect(nearRiver([river], 500, 100, 240)).toBe(true);
    expect(nearRiver([river], 1100, 0, 240)).toBe(true);
    expect(nearRiver([river], 500, 400, 240)).toBe(false);
    expect(nearRiver([river], -300, 0, 240)).toBe(false);
    expect(nearRiver([], 0, 0, 240)).toBe(false);
  });
});
