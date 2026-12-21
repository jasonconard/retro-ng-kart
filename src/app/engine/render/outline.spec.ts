import * as webgpu from "three/webgpu";
import { describe, expect, it } from "vitest";
import { compileObject } from "../hub/tsl/tsl-test-kit";
import { overBudget } from "../hub/tsl/tsl-budget";
import { MotionBlur } from "./motion-blur";
import { HUB_PROFILES } from "../hub/hub-profile";
import {
  OUTLINE_FADE,
  OUTLINE_STRENGTH_DAY,
  OUTLINE_STRENGTH_NIGHT,
  OUTLINE_TINT_DAY,
  OUTLINE_TINT_NIGHT,
  outlineFade,
  outlinesDrawn,
  outlinesSetting,
  outlineStep,
  outlineTint,
} from "./outline";

describe("les contours du style dessiné (étape 3e)", () => {
  it("suivent le style dessiné, sauf forcés (hubDebug.outlines)", () => {
    expect(outlinesDrawn(false)).toBe(false);
    expect(outlinesDrawn(true)).toBe(true);
    expect(outlinesDrawn(false, true)).toBe(true);
    expect(outlinesDrawn(true, false)).toBe(false);
    // (« copy » : la passe sans les traits, la mesure de la variante A)
    expect(outlinesDrawn(true, "copy")).toBe(false);
  });

  it("sont coupés par défaut sur téléphone et tablette, allumés ailleurs, et forçables à la main", () => {
    expect(HUB_PROFILES.phone.outlinesOn).toBe(false);
    expect(HUB_PROFILES.tablet.outlinesOn).toBe(false);
    expect(HUB_PROFILES.desktop.outlinesOn).toBe(true);
    expect(HUB_PROFILES.ultra.outlinesOn).toBe(true);
    const tablet = HUB_PROFILES.tablet.outlinesOn;
    expect(outlinesSetting(true, "profile", tablet)).toBe(false);
    expect(outlinesSetting(true, "on", tablet)).toBe(true);
    expect(
      outlinesSetting(true, "profile", HUB_PROFILES.desktop.outlinesOn)
    ).toBe(true);
    expect(outlinesSetting(true, "off", true)).toBe(false);
    // (jamais sans le style dessiné)
    expect(outlinesSetting(false, "on", true)).toBe(false);
  });

  it("ont une épaisseur d'environ 1 px CSS, jamais sous 1 px de l'image", () => {
    expect(outlineStep(1)).toBe(1);
    expect(outlineStep(1.5)).toBe(2);
    expect(outlineStep(2)).toBe(2);
    expect(outlineStep(0.5)).toBe(1);
  });

  it("s'estompent au loin, plus tôt dans le brouillard", () => {
    expect(outlineFade(30_000)).toEqual([...OUTLINE_FADE]);
    expect(outlineFade(Infinity)).toEqual([...OUTLINE_FADE]);
    const [start, end] = outlineFade(600);
    expect(start).toBeLessThan(OUTLINE_FADE[0]);
    expect(end).toBeLessThan(OUTLINE_FADE[1]);
    expect(start).toBeLessThan(end);
  });

  it("sont d'un brun violet le jour, bleu nuit et plus légers la nuit", () => {
    const out = new webgpu.Vector4();
    outlineTint(0, out);
    expect(out.toArray()).toEqual([...OUTLINE_TINT_DAY, OUTLINE_STRENGTH_DAY]);
    outlineTint(1, out);
    expect(out.x).toBeCloseTo(OUTLINE_TINT_NIGHT[0]);
    expect(out.z).toBeCloseTo(OUTLINE_TINT_NIGHT[2]);
    expect(out.w).toBeCloseTo(OUTLINE_STRENGTH_NIGHT);
    // (jamais du noir pur : la couleur dessous assombrie, teintée)
    for (const value of [...OUTLINE_TINT_DAY, ...OUTLINE_TINT_NIGHT]) {
      expect(value).toBeGreaterThan(0.15);
    }
  });
});

describe("la passe des contours (celle du flou de chaleur)", () => {
  it("garde sa profondeur au format de l'écran (depth24plus-stencil8 : les pipelines de l'écran)", () => {
    const blur = new MotionBlur(webgpu);
    expect(blur.target.depthTexture).toBe(blur.depth);
    expect(blur.depth.format).toBe(webgpu.DepthStencilFormat);
    expect(blur.depth.type).toBe(webgpu.UnsignedInt248Type);
    expect(blur.target.stencilBuffer).toBe(true);
    blur.dispose();
  });

  it("éteinte : l'image droit à l'écran ; allumée : par la cible et le quad du flou de chaleur, même sans flou", () => {
    const blur = new MotionBlur(webgpu);
    const drawn: unknown[] = [];
    const targets: unknown[] = [];
    let current: unknown = null;
    const renderer = {
      getDrawingBufferSize: (size: webgpu.Vector2) => size.set(320, 180),
      getPixelRatio: () => 1.5,
      getRenderTarget: () => current,
      setRenderTarget: (target: unknown) => {
        current = target;
        targets.push(target);
      },
      render: (object: unknown) => drawn.push(object),
    };
    const draw = () => drawn.push("scène");
    blur.render(renderer as never, 0, draw, 0);
    expect(drawn).toEqual(["scène"]);
    expect(targets).toEqual([]);
    expect(blur.outlining).toBe(false);

    drawn.length = 0;
    blur.setOutline(
      true,
      { near: 1, far: 4000, fov: 70, aspect: 16 / 9 },
      0,
      30_000
    );
    expect(blur.outlining).toBe(true);
    blur.render(renderer as never, 0, draw, 0);
    expect(targets).toEqual([blur.target, null]);
    expect(drawn).toEqual(["scène", blur.hazePass]);
    expect(blur.outlineState()).toContain("allumés 1 2");

    // (éteinte à nouveau : un nombre, rien d'autre ; l'image droit à l'écran)
    blur.setOutline(false);
    drawn.length = 0;
    targets.length = 0;
    blur.render(renderer as never, 0, draw, 0);
    expect(drawn).toEqual(["scène"]);
    expect(targets).toEqual([]);
    blur.dispose();
  });

  it("recopie l'image sans traits quand on mesure la variante A (forceTarget)", () => {
    const blur = new MotionBlur(webgpu);
    blur.forceTarget = true;
    const drawn: unknown[] = [];
    const renderer = {
      getDrawingBufferSize: (size: webgpu.Vector2) => size.set(320, 180),
      getPixelRatio: () => 1,
      getRenderTarget: () => null,
      setRenderTarget: () => undefined,
      render: (object: unknown) => drawn.push(object),
    };
    blur.render(renderer as never, 0, () => drawn.push("scène"), 0);
    expect(drawn).toEqual(["scène", blur.hazePass]);
    expect(blur.outlining).toBe(false);
    blur.dispose();
  });

  it("compile en WGSL : la profondeur lue texel par texel, les traits derrière un uniforme", () => {
    const blur = new MotionBlur(webgpu);
    for (const quad of [blur.hazeQuad, blur.quad]) {
      const out = compileObject(quad as unknown as webgpu.Mesh, "wgsl");
      expect(out.fragment).toContain("textureLoad");
      expect(out.fragment).toMatch(/texture_depth(_multisampled)?_2d/);
      expect(overBudget(out.budget)).toEqual([]);
    }
    blur.dispose();
  });
});
