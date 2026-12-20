import {
  HITCH_MS,
  HubCompileWatch,
  compileReport,
  perfLog,
} from "./hub-compile-watch";
import type { HubRenderer } from "./hub-node-materials";

/** A renderer's insides as three has them: its backend's pipelines, its TSL builds */
function fakeRenderer() {
  const made: boolean[] = [];
  const renderer = {
    backend: {
      isWebGPUBackend: true,
      createRenderPipeline: (_object: unknown, promises: unknown) => {
        made.push(!promises);
        return "pipeline";
      },
    },
    _nodes: { getForRender: () => "nodes" },
  };
  return { renderer, made };
}

describe("HubCompileWatch: what the renderer compiles while playing", () => {
  it("counts the loading's TSL builds, and those of a code already built", () => {
    const states: unknown[] = [];
    const nodes = {
      getForRender: () => "nodes",
      _createNodeBuilderState: (builder: unknown) => {
        states.push(builder);
        return "state";
      },
    };
    const watch = new HubCompileWatch();
    watch.attach({ backend: {}, _nodes: nodes } as unknown as HubRenderer);
    const build = (code: string, name: string) =>
      nodes._createNodeBuilderState({
        vertexShader: code,
        fragmentShader: code,
        material: { name },
      });
    expect(build("a", "rock")).toBe("state");
    build("b", "tree");
    build("a", "bush");
    expect(states.length).toBe(3);
    expect(watch.loadingBuilds).toBe(3);
    expect(watch.loadingSameBuilds).toBe(1);
    expect([...watch.sameBuilds]).toEqual([["bush", 1]]);
    // (while playing: not counted)
    watch.loaded();
    build("a", "rock");
    expect(watch.loadingBuilds).toBe(3);
  });

  it("counts the pipelines made at once or in the background, from the load's end", () => {
    const { renderer, made } = fakeRenderer();
    const watch = new HubCompileWatch();
    watch.attach(renderer as unknown as HubRenderer);
    const create = renderer.backend.createRenderPipeline;
    const screen = {
      object: { name: "rock", isInstancedMesh: true },
      context: {},
    };
    const texture = {
      object: { type: "Mesh" },
      material: { type: "MeshBasicMaterial" },
      context: { renderTarget: {} },
    };

    // (the loading's warm-up: not counted)
    create(screen, []);
    expect(watch.read().sync).toBe(0);

    watch.loaded();
    expect(create(screen, null)).toBe("pipeline");
    create(texture, null);
    create(screen, []);
    expect(made).toEqual([false, true, true, false]);
    const stats = watch.read();
    expect(stats.sync).toBe(2);
    expect(stats.background).toBe(1);
    expect(stats.recent[0]).toMatchObject({
      sync: true,
      target: "screen",
      object: "rock (instances)",
    });
    expect(stats.recent[1]).toMatchObject({
      target: "texture",
      material: "MeshBasicMaterial",
    });
    expect(renderer._nodes.getForRender()).toBe("nodes");
  });

  it("counts the frames over the hitch's time while playing", () => {
    const watch = new HubCompileWatch();
    watch.frame(HITCH_MS + 10);
    watch.loaded();
    watch.frame(16);
    watch.frame(HITCH_MS + 1);
    watch.stop();
    watch.frame(200);
    expect(watch.read().hitches).toBe(1);
  });

  it("tells an anonymous mesh by its named parents and geometry, as text to copy", () => {
    const { renderer } = fakeRenderer();
    const watch = new HubCompileWatch();
    watch.attach(renderer as unknown as HubRenderer);
    watch.loaded();
    const scene = { name: "", type: "Scene", parent: null };
    const wall = { name: "gorge", type: "Group", parent: scene };
    renderer.backend.createRenderPipeline(
      {
        object: { type: "Mesh", parent: wall },
        material: { type: "MeshBasicMaterial" },
        geometry: { attributes: { position: {}, uv: {} } },
        context: {},
      },
      null
    );
    renderer.backend.createRenderPipeline({ object: { name: "far" } }, []);
    const stats = watch.read();
    expect(stats.backend).toBe("webgpu");
    expect(stats.recent[0]).toMatchObject({
      parents: "gorge",
      attributes: "position,uv",
    });
    const report = compileReport(stats, "Tablette").split("\n");
    expect(report[0]).toContain("webgpu · Tablette · 1 compil. · 1 en fond");
    // (only those made at once: the hitches')
    expect(report).toHaveLength(2);
    expect(report[1]).toContain("écran · MeshBasicMaterial · Mesh · gorge");
  });

  it("tells a slow frame's time by the frame before's stages, and what was outside", () => {
    const watch = new HubCompileWatch();
    watch.loaded();
    let now = 1000;
    const clock = vi.spyOn(performance, "now").mockImplementation(() => now);
    watch.begin();
    now += 5;
    watch.lap("terrain");
    now += 20;
    watch.lap("rendu");
    now += 1;
    watch.end();
    // (the next frame came 70 ms later: 26 of them the frame's own work)
    watch.frame(70);
    watch.frame(16);
    clock.mockRestore();
    const { slow, hitches } = watch.read();
    expect(hitches).toBe(1);
    expect(slow).toHaveLength(1);
    expect(slow[0]).toMatchObject({
      raw: 70,
      stages: [
        ["rendu", 20],
        ["terrain", 5],
        ["autre", 1],
      ],
      outside: 44,
    });
    const report = compileReport(watch.read(), "Tablette");
    expect(report).toContain(
      "70 ms : rendu 20 · terrain 5 · autre 1 · hors code 44"
    );
  });

  it("tells a note (a resolution changed) with the slow frames just after it", () => {
    const watch = new HubCompileWatch();
    watch.loaded();
    let now = 1000;
    const clock = vi.spyOn(performance, "now").mockImplementation(() => now);
    watch.note("résolution ×1.65");
    now += 100;
    watch.begin();
    watch.end();
    watch.frame(700);
    // (long after: not told)
    now += 5000;
    watch.frame(80);
    clock.mockRestore();
    const { slow } = watch.read();
    expect(slow[0].notes).toEqual(["résolution ×1.65"]);
    expect(slow[1].notes).toBeUndefined();
    expect(compileReport(watch.read(), "Tablette")).toContain(
      "hors code 700 · résolution ×1.65"
    );
  });
});

describe("La console de logs (niveau Performance)", () => {
  it("lists the compiles, the hitches and the quality's changes, the last 4 in order", () => {
    const watch = new HubCompileWatch();
    watch.loaded();
    const stats = watch.read();
    stats.startedAt = new Date(2026, 11, 18, 12, 4, 30).getTime();
    stats.recent = [
      {
        at: 1000,
        sync: true,
        target: "screen",
        material: "shader eau",
        object: "",
        parents: "",
        attributes: "",
        where: "",
      },
      {
        at: 1500,
        sync: false,
        target: "screen",
        material: "fond",
        object: "",
        parents: "",
        attributes: "",
        where: "",
      },
    ];
    stats.slow = [
      { at: 3000, raw: 52, stages: [["tuile 3-2", 30]], outside: 22 },
      { at: 22_000, raw: 41, stages: [["ombres", 20]], outside: 21 },
    ];
    stats.quality = [{ at: 10_000, from: "Haute", to: "Normale" }];
    const log = perfLog(stats);
    expect(log.map((line) => line.time)).toEqual([
      "12:04:31",
      "12:04:33",
      "12:04:40",
      "12:04:52",
    ]);
    expect(log[0].text).toBe("compil. shader eau");
    expect(log[1].text).toBe("saccade 52 ms · tuile 3-2");
    expect(log[2]).toEqual(
      expect.objectContaining({
        text: "qualité Haute → Normale",
        quality: true,
      })
    );
    expect(perfLog(stats, 2).length).toBe(2);
  });

  it("tells a quality change only while playing, and only a real one", () => {
    const watch = new HubCompileWatch();
    watch.qualityChanged("Haute", "Normale");
    expect(watch.read().quality.length).toBe(0);
    watch.loaded();
    watch.qualityChanged("Haute", "Haute");
    watch.qualityChanged("Haute", "Normale");
    expect(watch.read().quality.map((q) => q.to)).toEqual(["Normale"]);
  });
});
