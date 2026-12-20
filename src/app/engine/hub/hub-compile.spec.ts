import {
  AmbientLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  RenderTarget,
  Scene,
} from "three";
import {
  WARM_LAYER,
  compileEverywhere,
  hiddenRoots,
  keepCompiled,
} from "./hub-compile";
import type { HubRenderer } from "./hub-node-materials";

/** A renderer noting what compileAsync saw: its target, the objects' state */
function fakeRenderer(scene: Scene) {
  let target: RenderTarget | null = null;
  const seen: {
    target: RenderTarget | null;
    shown: string[];
    culled: string[];
  }[] = [];
  let finish: () => void = () => undefined;
  const renderer = {
    getRenderTarget: () => target,
    setRenderTarget: (next: RenderTarget | null) => {
      target = next;
    },
    compileAsync: (_object: unknown, camera: PerspectiveCamera) => {
      const shown: string[] = [];
      const culled: string[] = [];
      scene.traverse((child) => {
        const material = (child as Mesh).material as
          MeshBasicMaterial | undefined;
        if (child.visible && (material?.visible ?? true)) {
          shown.push(child.name);
        }
        if (child.frustumCulled) {
          culled.push(child.name);
        }
      });
      seen.push({ target, shown, culled });
      expect(camera.layers.isEnabled(WARM_LAYER)).toBe(true);
      // (three's steps put back the target it found)
      const found = target;
      return new Promise<void>((resolve) => {
        finish = () => {
          target = found;
          resolve();
        };
      });
    },
  };
  return {
    renderer: renderer as unknown as HubRenderer,
    seen,
    finish: () => finish(),
    target: () => target,
  };
}

describe("compileEverywhere: the island's warm-up", () => {
  function island() {
    const scene = new Scene();
    const far = new Mesh();
    far.name = "far";
    const hidden = new Mesh();
    hidden.name = "hidden";
    hidden.visible = false;
    const lamps = new Group();
    lamps.name = "lamps";
    lamps.visible = false;
    lamps.add(new AmbientLight());
    const waiting = new Mesh(
      undefined,
      new MeshBasicMaterial({ visible: false })
    );
    waiting.name = "waiting";
    scene.add(far, hidden, lamps, waiting);
    return { scene, far, hidden, lamps, waiting };
  }

  it("compiles every object, seen or not, never the hidden lights, all set back", async () => {
    const { scene, far, hidden, lamps, waiting } = island();
    const camera = new PerspectiveCamera();
    const { renderer, seen, finish } = fakeRenderer(scene);
    const done = compileEverywhere(renderer, scene, camera, null, {
      everywhere: true,
    });
    expect(seen[0].shown).toContain("hidden");
    expect(seen[0].shown).toContain("waiting");
    expect(seen[0].shown).not.toContain("lamps");
    expect(seen[0].culled).toEqual([]);
    // (at once, before three's first wait: everything as it was)
    expect(hidden.visible).toBe(false);
    expect(lamps.visible).toBe(false);
    expect((waiting.material as MeshBasicMaterial).visible).toBe(false);
    expect(far.frustumCulled).toBe(true);
    expect(camera.layers.isEnabled(WARM_LAYER)).toBe(false);
    finish();
    await done;
  });

  it("leaves the hidden ones out at the loading's first compile", async () => {
    const { scene, far } = island();
    const { renderer, seen, finish } = fakeRenderer(scene);
    const done = compileEverywhere(
      renderer,
      scene,
      new PerspectiveCamera(),
      null,
      {
        everywhere: true,
        keepHidden: true,
      }
    );
    expect(seen[0].shown).not.toContain("hidden");
    expect(seen[0].shown).not.toContain("waiting");
    expect(seen[0].culled).toEqual([]);
    expect(far.frustumCulled).toBe(true);
    finish();
    await done;
  });

  it("finds the hidden objects to prepare later, never a light, nor those skipped", () => {
    const { scene, hidden, lamps, waiting } = island();
    const skipped = new Mesh();
    skipped.visible = false;
    const inLamps = new Mesh();
    inLamps.visible = false;
    lamps.add(inLamps);
    scene.add(skipped);
    const found = hiddenRoots(scene, new Set([skipped]));
    expect(found).toContain(hidden);
    expect(found).toContain(waiting);
    expect(found).toContain(inLamps);
    expect(found).not.toContain(lamps);
    expect(found).not.toContain(skipped);
    expect(found.length).toBe(3);
  });

  it("compiles for another image, the screen's put back once three is done", async () => {
    const { scene } = island();
    const image = new RenderTarget(4, 4);
    const { renderer, seen, finish, target } = fakeRenderer(scene);
    const done = compileEverywhere(
      renderer,
      scene,
      new PerspectiveCamera(),
      null,
      { target: image }
    );
    expect(seen[0].target).toBe(image);
    expect(seen[0].shown).not.toContain("hidden");
    // (three's last step put the image back: the screen again once done)
    finish();
    await done;
    expect(target()).toBeNull();
  });
});

describe("keepCompiled: nothing compiled let go while the island lives", () => {
  it("counts each pipeline, its shaders and its TSL build once more, once", () => {
    const vertexProgram = { usedTimes: 1 };
    const fragmentProgram = { usedTimes: 1 };
    const pipeline = { usedTimes: 1, vertexProgram, fragmentProgram };
    const state = { usedTimes: 1 };
    const renderer = {
      _pipelines: { getForRender: () => pipeline },
      _nodes: { getForRender: () => state },
    };
    keepCompiled(renderer as unknown as HubRenderer);
    // (two objects drawn with them: kept once)
    for (let k = 0; k < 2; k++) {
      expect(renderer._pipelines.getForRender()).toBe(pipeline);
      expect(renderer._nodes.getForRender()).toBe(state);
    }
    expect(pipeline.usedTimes).toBe(2);
    expect(vertexProgram.usedTimes).toBe(2);
    expect(fragmentProgram.usedTimes).toBe(2);
    expect(state.usedTimes).toBe(2);
  });

  it("leaves a renderer without those insides as it is", () => {
    expect(() => keepCompiled({} as unknown as HubRenderer)).not.toThrow();
  });
});
