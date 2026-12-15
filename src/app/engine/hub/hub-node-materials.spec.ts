import { describe, expect, it } from "vitest";
import {
  hubNodePlan,
  hubRendererFlag,
  untranslated,
} from "./hub-node-materials";

describe("the island's renderer", () => {
  it("reads the debug flag, null without it", () => {
    expect(hubRendererFlag("", "")).toBeNull();
    expect(hubRendererFlag("?hubRenderer=nodes", "")).toBe("nodes");
    expect(hubRendererFlag("", "#/hub?hubRenderer=nodes")).toBe("nodes");
    expect(
      hubRendererFlag("", "#/hub?hubView=village&hubRenderer=nodes-webgpu")
    ).toBe("nodes-webgpu");
    expect(hubRendererFlag("", "#/hub", "nodes")).toBe("nodes");
    expect(hubRendererFlag("?hubRenderer=webgpu", "")).toBeNull();
    // (the classic WebGL is gone: its old flag ignored)
    expect(hubRendererFlag("?hubRenderer=webgl", "")).toBeNull();
  });

  it("follows the setting, the debug flag first, WebGL 2 after a device lost", () => {
    expect(hubNodePlan(null, "auto")).toEqual({
      choice: "auto",
      forceWebGL: false,
    });
    expect(hubNodePlan(null, "webgpu")).toEqual({
      choice: "webgpu",
      forceWebGL: false,
    });
    expect(hubNodePlan(null, "webgl2")).toEqual({
      choice: "webgl2",
      forceWebGL: false,
    });
    // (the debug flag: to compare, whatever the setting)
    expect(hubNodePlan("nodes", "auto")).toEqual({
      choice: "webgpu",
      forceWebGL: true,
    });
    expect(hubNodePlan("nodes-webgpu", "webgl2")).toEqual({
      choice: "webgpu",
      forceWebGL: false,
    });
    // (the device lost: the WebGL 2 backend until reloaded)
    expect(hubNodePlan(null, "webgpu", true)).toEqual({
      choice: "webgpu",
      forceWebGL: true,
    });
  });

  it("stands in a hidden material while the TSL materials are not installed", () => {
    const uniforms = { uTime: { value: 0 } };
    const material = untranslated(uniforms);
    expect(material.visible).toBe(false);
    expect(material.uniforms).toBe(uniforms);
  });
});
