import { HITCH_MS, HubCompileWatch, compileReport } from "./hub-compile-watch";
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
});
