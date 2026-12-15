import {
  BoxGeometry,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  ShaderMaterial,
} from "three";
import { describe, expect, it } from "vitest";
import {
  hideUntranslated,
  hubNodePlan,
  hubRendererFlag,
  isNodeRenderer,
} from "./hub-node-materials";

describe("the island's node renderer", () => {
  it("reads the debug flag, null without it", () => {
    expect(hubRendererFlag("", "")).toBeNull();
    expect(hubRendererFlag("?hubRenderer=nodes", "")).toBe("nodes");
    expect(hubRendererFlag("", "#/hub?hubRenderer=nodes")).toBe("nodes");
    expect(
      hubRendererFlag("", "#/hub?hubView=village&hubRenderer=nodes-webgpu")
    ).toBe("nodes-webgpu");
    expect(hubRendererFlag("", "#/hub", "nodes")).toBe("nodes");
    expect(hubRendererFlag("?hubRenderer=webgpu", "")).toBeNull();
    expect(hubRendererFlag("?hubRenderer=webgl", "", "nodes")).toBe("webgl");
  });

  it("follows the setting, the debug flag first, WebGL after a device lost", () => {
    // (the setting: WebGL as always, WebGPU on its own, auto left to the factory)
    expect(hubNodePlan(null, "webgl")).toBeNull();
    expect(hubNodePlan(null, "webgpu")).toEqual({
      choice: "webgpu",
      forceWebGL: false,
    });
    expect(hubNodePlan(null, "auto")).toEqual({
      choice: "auto",
      forceWebGL: false,
    });
    // (the debug flag: to compare, whatever the setting)
    expect(hubNodePlan("nodes", "webgl")).toEqual({
      choice: "webgpu",
      forceWebGL: true,
    });
    expect(hubNodePlan("nodes-webgpu", "webgl")).toEqual({
      choice: "webgpu",
      forceWebGL: false,
    });
    expect(hubNodePlan("webgl", "webgpu")).toBeNull();
    // (the device lost: WebGL until reloaded)
    expect(hubNodePlan(null, "webgpu", true)).toBeNull();
    expect(hubNodePlan(null, "auto", true)).toBeNull();
  });

  it("tells a node renderer from a WebGL one", () => {
    expect(isNodeRenderer(null)).toBe(false);
    expect(isNodeRenderer({} as never)).toBe(false);
    expect(isNodeRenderer({ isWebGPURenderer: true } as never)).toBe(true);
  });

  it("hides the ShaderMaterials not translated yet, nothing else", () => {
    const root = new Object3D();
    const shader = new ShaderMaterial();
    const basic = new MeshBasicMaterial();
    root.add(
      new Mesh(new BoxGeometry(), shader),
      new Mesh(new BoxGeometry(), basic)
    );
    expect(hideUntranslated(root)).toBe(1);
    expect(shader.visible).toBe(false);
    expect(basic.visible).toBe(true);
    expect(hideUntranslated(root)).toBe(0);
  });
});
