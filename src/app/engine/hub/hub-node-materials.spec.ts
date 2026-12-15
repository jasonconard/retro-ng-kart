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
  hubRendererFlag,
  isNodeRenderer,
} from "./hub-node-materials";

describe("the island's node renderer (debug only)", () => {
  it("is asked by the debug flag alone, WebGL otherwise", () => {
    expect(hubRendererFlag("", "")).toBe("webgl");
    expect(hubRendererFlag("?hubRenderer=nodes", "")).toBe("nodes");
    expect(hubRendererFlag("", "#/hub?hubRenderer=nodes")).toBe("nodes");
    expect(
      hubRendererFlag("", "#/hub?hubView=village&hubRenderer=nodes-webgpu")
    ).toBe("nodes-webgpu");
    expect(hubRendererFlag("", "#/hub", "nodes")).toBe("nodes");
    expect(hubRendererFlag("?hubRenderer=webgpu", "")).toBe("webgl");
    expect(hubRendererFlag("?hubRenderer=webgl", "", "nodes")).toBe("webgl");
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
