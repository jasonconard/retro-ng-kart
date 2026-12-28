import {
  Float32BufferAttribute,
  AdditiveBlending,
  BufferAttribute,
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
  Vector4,
} from "three";
import { afterEach, describe, expect, it } from "vitest";
import { HubMirror } from "../hub-mirror";
import { hubNodes, setHubNodes } from "../hub-node-materials";
import { shaftRay } from "../hub-shaft-ray";
import { wadeSprite } from "../hub-wade";
import { HubDome } from "../race/hub-dome";
import { SafeDome } from "../../arena/safe-dome";
import {
  HUB_NODE_MATERIALS,
  domeMaterial,
  faunaSeedMaterial,
  farHoleLit,
  horizonLit,
  mirrorQuadMaterial,
  padColumnMaterial,
  safeDomeMaterial,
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

/** A material made by the island's own module, the TSL materials installed */
function installed<T>(make: () => T): T {
  setHubNodes(HUB_NODE_MATERIALS);
  const made = make();
  setHubNodes(null);
  return made;
}

describe("the island's isolated materials in TSL", () => {
  afterEach(() => setHubNodes(null));

  it("stand in hidden while not installed (the tests' modules)", () => {
    expect(hubNodes()).toBeNull();
    const parent = new Object3D();
    const dome = new HubDome(parent, OUTLINE, () => 0, 0);
    expect(dome.mesh.material.visible).toBe(false);
    expect(shaftRay().material.visible).toBe(false);
  });

  it("keep the flags and uniforms the old GLSL materials had", () => {
    const parent = new Object3D();
    const dome = installed(
      () => new HubDome(parent, OUTLINE, () => 0, 0).mesh.material
    );
    expect(
      (dome as unknown as { isNodeMaterial: boolean }).isNodeMaterial
    ).toBe(true);
    expect([dome.transparent, dome.depthWrite, dome.side]).toEqual([
      true,
      false,
      DoubleSide,
    ]);
    expect(Object.keys(dome.uniforms)).toEqual([
      "uTime",
      "uShow",
      "uColor",
      "uGlow",
    ]);

    const ray = installed(() => shaftRay().material);
    expect([
      ray.transparent,
      ray.depthWrite,
      ray.blending,
      ray.side,
      ray.forceSinglePass,
    ]).toEqual([true, false, AdditiveBlending, DoubleSide, true]);
    expect(Object.keys(ray.uniforms)).toEqual(["uStrength", "uTime", "uSky"]);

    const mirror = installed(() => {
      const quad = (new HubMirror(1) as unknown as { quad: Mesh }).quad;
      return quad.material as Material & { uniforms: Record<string, unknown> };
    });
    expect([mirror.transparent, mirror.depthTest, mirror.depthWrite]).toEqual([
      true,
      false,
      false,
    ]);
    expect(Object.keys(mirror.uniforms)).toEqual([
      "tMap",
      "uSize",
      "uRadius",
      "uAlpha",
    ]);
  });

  it("drive the same uniform objects (the island's code sets both alike)", () => {
    const parent = new Object3D();
    setHubNodes(HUB_NODE_MATERIALS);
    const dome = new HubDome(parent, OUTLINE, () => 0, 1000);
    dome.render(2000);
    expect(dome.mesh.material.uniforms.uShow.value).toBeGreaterThan(0.99);
    expect(dome.mesh.material.uniforms.uTime.value).toBeCloseTo(1);
    // (the Survie's safe zone: its radius, its rise, nothing made a frame)
    const safe = new SafeDome(parent);
    const uniforms = safe.mesh.material.uniforms;
    safe.render(1000, 100, 200, 30, 180, 4);
    safe.render(3000, 100, 200, 30, 120, 6);
    expect(uniforms.uRadius.value).toBe(120);
    expect(uniforms.uShow.value).toBeGreaterThan(0.99);
    expect(uniforms.uTime.value).toBe(6);
    expect(safe.mesh.position.toArray()).toEqual([100, -200, 30]);
    expect(
      (safe.mesh.material as unknown as { isNodeMaterial: boolean })
        .isNodeMaterial
    ).toBe(true);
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

    it("the Survie's safe zone (the dome's bricks, set at its radius)", () => {
      const material = safeDomeMaterial({
        uTime: { value: 0 },
        uShow: { value: 0 },
        uColor: { value: new Color(0xb0_1c_14) },
        uGlow: { value: new Color(0xff_8a_5a) },
        uRadius: { value: 200 },
      });
      const geometry = new SafeDome(new Object3D()).mesh.geometry;
      const out = compileMaterial(material, geometry, backend);
      expect(out.vertex).toContain("aLean");
      expect(out.vertex).toMatch(/uRadius/);
      expect(out.fragment).toMatch(/uRadius/);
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
      // (on the sprite's own material: its node slots)
      expect(
        (sprite as unknown as { colorNode: unknown }).colorNode
      ).toBeTruthy();
      expect(
        (sprite as unknown as { depthNode: unknown }).depthNode
      ).toBeTruthy();
      const out = compileMaterial(sprite, new PlaneGeometry(2, 2), backend);
      expect(out.fragment).toMatch(/uWadeLine/);
      expect(out.fragment).toMatch(
        backend === "glsl" ? /gl_FragDepth/ : /frag_depth/
      );
      expect(
        wadeNodes({ line: line.line, time: line.time }).color
      ).toBeTruthy();
    });

    it("the coarse island's hole (its facets drawn in, no pixel dropped)", () => {
      const material = new MeshBasicMaterial({ vertexColors: true });
      hubLitMaterial(
        material,
        farHoleLit({
          uCamera: { value: new Vector2() },
          uHole: { value: 100 },
        })
      );
      const geometry = new PlaneGeometry(2, 2);
      geometry.setAttribute(
        "hubCentre",
        new Float32BufferAttribute(new Float32Array(8), 2)
      );
      const out = compileMaterial(material, geometry, backend);
      expect(out.fragment).not.toContain("discard");
      expect(out.vertex).toMatch(/uHole/);
    });

    it("l'horizon : sorti du sol selon la distance, dans une seule des deux passes", () => {
      for (const far of [false, true]) {
        const material = new MeshBasicMaterial({ vertexColors: true });
        hubLitMaterial(
          material,
          horizonLit(
            {
              uHorizonKart: { value: new Vector2() },
              uHorizonEye: { value: new Vector2() },
              uHorizonReach: { value: new Vector4(1, 2, 3, 4) },
              uHorizonEdge: { value: 100 },
            },
            far
          )
        );
        const plane = new PlaneGeometry(2, 2);
        plane.setAttribute(
          "hubRise",
          new BufferAttribute(new Float32Array(8), 2)
        );
        const out = compileMaterial(material, plane, backend);
        expect(out.vertex).toMatch(/uHorizonReach/);
        expect(out.vertex).toMatch(/uHorizonEdge/);
        expect(out.vertex).toMatch(/hubRise/);
      }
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
