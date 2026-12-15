import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DoubleSide,
  Material,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Texture,
  Vector2,
} from "three";
import { afterEach, describe, expect, it } from "vitest";
import { HubMirror } from "../hub-mirror";
import { hubNodes, setHubNodes } from "../hub-node-materials";
import { shaftRay } from "../hub-shaft-ray";
import { wadeSprite } from "../hub-wade";
import { HubDome } from "../race/hub-dome";
import {
  HUB_NODE_MATERIALS,
  domeMaterial,
  faunaSeedMaterial,
  farHoleLit,
  mirrorQuadMaterial,
  padColumnMaterial,
  shaftRayMaterial,
  wadeNodes,
} from "./hub-materials.tsl";
import { hubLitMaterial } from "./hub-lit.tsl";
import { TslBackend, compileMaterial } from "./tsl-test-kit";

const BACKENDS: TslBackend[] = ["glsl", "wgsl"];

/** A square outline (the race's dome round it) */
const OUTLINE = [
  { x: 0, y: 0 },
  { x: 400, y: 0 },
  { x: 400, y: 400 },
  { x: 0, y: 400 },
];

/** The flags a twin must share with its GLSL material */
function flags(material: Material) {
  return {
    transparent: material.transparent,
    depthWrite: material.depthWrite,
    depthTest: material.depthTest,
    blending: material.blending,
    side: material.side,
    forceSinglePass: material.forceSinglePass,
  };
}

/** The GLSL material and its TSL twin, by the island's own module */
function both<T>(make: () => T): [T, T] {
  setHubNodes(null);
  const glsl = make();
  setHubNodes(HUB_NODE_MATERIALS);
  const tsl = make();
  setHubNodes(null);
  return [glsl, tsl];
}

describe("the island's isolated materials in TSL (step 2)", () => {
  afterEach(() => setHubNodes(null));

  it("are only chosen once installed (the WebGL path: GLSL)", () => {
    expect(hubNodes()).toBeNull();
    const parent = new Object3D();
    const dome = new HubDome(parent, OUTLINE, () => 0, 0);
    expect(dome.mesh.material.type).toBe("ShaderMaterial");
    expect(shaftRay().material.type).toBe("ShaderMaterial");
  });

  it("keep their GLSL twin's flags and uniforms", () => {
    const parent = new Object3D();
    const [glslDome, tslDome] = both(
      () => new HubDome(parent, OUTLINE, () => 0, 0).mesh.material
    );
    expect(
      (tslDome as unknown as { isNodeMaterial: boolean }).isNodeMaterial
    ).toBe(true);
    expect(flags(tslDome)).toEqual(flags(glslDome));
    expect(Object.keys(tslDome.uniforms)).toEqual(
      Object.keys(glslDome.uniforms)
    );

    const [glslRay, tslRay] = both(() => shaftRay().material);
    expect(flags(tslRay)).toEqual(flags(glslRay));
    expect(tslRay.blending).toBe(AdditiveBlending);
    expect(Object.keys(tslRay.uniforms)).toEqual(Object.keys(glslRay.uniforms));

    const [glslMirror, tslMirror] = both(() => {
      const mirror = new HubMirror(1);
      return (mirror as unknown as { quad: Mesh }).quad.material as Material & {
        uniforms: Record<string, unknown>;
      };
    });
    expect(flags(tslMirror)).toEqual(flags(glslMirror));
    expect(Object.keys(tslMirror.uniforms)).toEqual(
      Object.keys(glslMirror.uniforms)
    );
  });

  it("drive the same uniform objects (the island's code sets both alike)", () => {
    const parent = new Object3D();
    setHubNodes(HUB_NODE_MATERIALS);
    const dome = new HubDome(parent, OUTLINE, () => 0, 1000);
    dome.render(2000);
    expect(dome.mesh.material.uniforms.uShow.value).toBeGreaterThan(0.99);
    expect(dome.mesh.material.uniforms.uTime.value).toBeCloseTo(1);
  });

  describe.each(BACKENDS)("compiled for %s", (backend) => {
    it("the race's dome (rising, its bricks drifting)", () => {
      const material = domeMaterial({
        uTime: { value: 0 },
        uShow: { value: 0 },
        uColor: { value: new Color(0x44_40_f0) },
        uGlow: { value: new Color(0xa8_ec_ff) },
      });
      const parent = new Object3D();
      const geometry = new HubDome(parent, OUTLINE, () => 0, 0).mesh.geometry;
      const out = compileMaterial(material, geometry, backend);
      expect(out.vertex).toContain("aGround");
      expect(out.fragment).toMatch(/uShow/);
      expect(out.fragment).toMatch(/smoothstep/);
    });

    it("the mine's ray of light (cone, pool, motes)", () => {
      const material = shaftRayMaterial(
        {
          uStrength: { value: 1 },
          uTime: { value: 0 },
          uSky: { value: new Color(0.78, 0.88, 1) },
        },
        { foot: [3, 4], roof: 9, ray: [0.86, 0.92, 1] }
      );
      const out = compileMaterial(material, shaftRay().geometry, backend);
      expect(out.vertex).toContain("rayDust");
      expect(out.fragment).toMatch(/uStrength/);
    });

    it("the mirror's quad (its corners cut: discard)", () => {
      const material = mirrorQuadMaterial({
        tMap: { value: new Texture() },
        uSize: { value: new Vector2(160, 100) },
        uRadius: { value: 10 },
        uAlpha: { value: 1 },
      });
      const out = compileMaterial(material, new PlaneGeometry(2, 2), backend);
      expect(out.fragment).toContain("discard");
      expect(out.budget.textures).toBe(1);
    });

    it("the markers' column (its bands rising)", () => {
      const material = padColumnMaterial(
        { color: new Color(1, 0.8, 0.2), opacity: 0.4 },
        { value: 0 }
      );
      const geometry = new BufferGeometry().copy(new PlaneGeometry(2, 2));
      const out = compileMaterial(material, geometry, backend);
      expect(out.fragment).toMatch(/uPadTime/);
      expect(material.transparent).toBe(true);
      expect(material.blending).toBe(AdditiveBlending);
      expect(material.side).toBe(DoubleSide);
    });

    it("the wading sprite (veiled under the line, its depth pulled)", () => {
      const sprite = new MeshBasicMaterial({
        map: new Texture(),
        transparent: true,
        alphaTest: 0.5,
      });
      setHubNodes(HUB_NODE_MATERIALS);
      const line = wadeSprite(sprite);
      // (the twin on the sprite's own material: its node slots, its GLSL patch kept)
      expect(
        (sprite as unknown as { colorNode: unknown }).colorNode
      ).toBeTruthy();
      expect(
        (sprite as unknown as { depthNode: unknown }).depthNode
      ).toBeTruthy();
      expect(sprite.onBeforeCompile).toBeTypeOf("function");
      const out = compileMaterial(sprite, new PlaneGeometry(2, 2), backend);
      expect(out.fragment).toMatch(/uWadeLine/);
      expect(out.fragment).toMatch(
        backend === "glsl" ? /gl_FragDepth/ : /frag_depth/
      );
      expect(
        wadeNodes({ line: line.line, time: line.time }).color
      ).toBeTruthy();
    });

    it("the coarse island's hole (discard round the camera)", () => {
      const material = new MeshBasicMaterial({ vertexColors: true });
      hubLitMaterial(
        material,
        farHoleLit({
          uCamera: { value: new Vector2() },
          uHole: { value: 100 },
        })
      );
      const out = compileMaterial(material, new PlaneGeometry(2, 2), backend);
      expect(out.fragment).toContain("discard");
      expect(out.fragment).toMatch(/uHole/);
    });

    it("the creatures' seed pixel (the same hash, flat, in the vertex stage)", () => {
      const material = faunaSeedMaterial({ value: new Vector2(1234, -567) });
      const out = compileMaterial(material, new PlaneGeometry(2, 2), backend);
      expect(out.vertex).toContain("hubWindHash");
      expect(out.vertex).toMatch(/127\.1/);
      expect(out.vertex).toMatch(/311\.7/);
      expect(out.vertex).toMatch(/43758\.5/);
      expect(out.vertex).toMatch(/flat/);
      expect(out.fragment).not.toContain("hubWindHash");
    });
  });
});
