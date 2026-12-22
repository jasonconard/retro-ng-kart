import { BoxGeometry, BufferAttribute, Vector4 } from "three";
import { describe, expect, it } from "vitest";
import {
  CONTACT_ALPHA,
  HubShadows,
  MAX_STRETCH,
  REPLACE,
  SHADOW_QUAD_MARGIN,
  SUN_ALPHA,
  ShadowSource,
  shadowBox,
  shadowLevel,
  shadowLight,
  shadowShape,
  shadowSlice,
} from "./hub-shadows";
import {
  HUB_SHADOW_MAP,
  SHADOW_TOP_BIAS,
  shadowAboveShare,
  shadowMapStale,
  shadowTopCode,
  snapShadowBox,
} from "./hub-shadow-map";
import { HUB_PROFILES } from "./hub-profile";
import type { Island } from "./island";

/** Une boîte posée au sol (pied en 0), centrée en (x, y) */
function box(w: number, d: number, h: number, x = 0, y = 0) {
  const geometry = new BoxGeometry(w, d, h);
  geometry.translate(x, y, h / 2);
  return geometry;
}

describe("hub-shadows", () => {
  it("prend le niveau du profil sous « Profil », sinon le réglage", () => {
    expect(shadowLevel("profile", "contact")).toBe("contact");
    expect(shadowLevel("sun", "off")).toBe("sun");
    expect(shadowLevel("off", "sun")).toBe("off");
  });

  it("coupe les ombres sur téléphone et tablette, les donne au soleil au-delà", () => {
    expect(HUB_PROFILES.phone.shadows).toBe("off");
    expect(HUB_PROFILES.tablet.shadows).toBe("off");
    expect(HUB_PROFILES.desktop.shadows).toBe("sun");
    expect(HUB_PROFILES.ultra.shadows).toBe("sun");
  });

  it("mesure la boîte d'un bâtiment : son centre, ses demi-largeurs, sa masse depuis le sol, en coins", () => {
    const found = shadowBox(box(20, 10, 15, 4, -2), 0);
    expect(found).not.toBeNull();
    expect(found!.cx).toBeCloseTo(4);
    expect(found!.cy).toBeCloseTo(-2);
    expect(found!.hx).toBeCloseTo(10);
    expect(found!.hy).toBeCloseTo(5);
    expect(found!.mb).toBeCloseTo(0);
    expect(found!.mt).toBeCloseTo(15);
    expect(found!.corner).toBe(1);
  });

  it("prend la masse d'un arbre à son feuillage, pas à son tronc", () => {
    const trunk = box(2, 2, 12);
    const crown = box(16, 16, 10);
    crown.translate(0, 0, 12);
    const positions = [
      ...trunk.getAttribute("position").array,
      ...crown.getAttribute("position").array,
    ];
    const tree = new BoxGeometry();
    tree.setIndex(null);
    tree.setAttribute(
      "position",
      new BufferAttribute(new Float32Array(positions), 3)
    );
    const found = shadowBox(tree, 0)!;
    expect(found.mb).toBeCloseTo(12);
    expect(found.mt).toBeCloseTo(22);
  });

  it("n'a pas d'ombre pour une chose plate", () => {
    expect(shadowBox(box(40, 40, 3), 0)).toBeNull();
  });

  it("ne mesure que les pièces de la variante montrée (hubPart)", () => {
    const small = box(4, 4, 6);
    const big = box(30, 30, 20);
    big.translate(50, 0, 0);
    const count =
      small.getAttribute("position").count + big.getAttribute("position").count;
    const positions = new Float32Array(count * 3);
    positions.set(small.getAttribute("position").array as Float32Array, 0);
    positions.set(
      big.getAttribute("position").array as Float32Array,
      small.getAttribute("position").count * 3
    );
    // (masque 1 : la petite pièce montrée au bit 0, la grande au bit 1)
    const part = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      part[i * 3] = 1;
      part[i * 3 + 1] = i < small.getAttribute("position").count ? 0 : 1;
    }
    const geometry = new BoxGeometry();
    geometry.setIndex(null);
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.setAttribute("hubPart", new BufferAttribute(part, 3));
    expect(shadowBox(geometry, 0)!.hx).toBeCloseTo(2);
    expect(shadowBox(geometry, 1)!.cx).toBeCloseTo(50);
  });

  it("ne donne pas d'ombre à ce qui pend (rien près du sol : une suspente, un plafond)", () => {
    const hanging = box(10, 10, 6);
    hanging.translate(0, 0, 50);
    expect(shadowBox(hanging, 0)).toBeNull();
  });

  it("allonge l'ombre à l'opposé du soleil, plus le soleil est bas, bornée", () => {
    const out = new Vector4();
    const moon = { x: 0, y: 0, z: -1 };
    shadowLight("sun", { x: 0.5, y: 0, z: 0.5 }, moon, out);
    expect(out.x).toBeCloseTo(-1);
    expect(out.y).toBeCloseTo(0);
    expect(out.z).toBeCloseTo(1);
    expect(out.w).toBeCloseTo(SUN_ALPHA);
    shadowLight("sun", { x: 0, y: 1, z: 0.05 }, moon, out);
    expect(out.z).toBe(MAX_STRETCH);
    expect(out.w).toBeLessThan(SUN_ALPHA);
  });

  it("donne l'ombre à la lune la nuit", () => {
    const out = new Vector4();
    shadowLight("sun", { x: 0, y: 0, z: -1 }, { x: 0, y: 0.5, z: 0.8 }, out);
    expect(out.y).toBeCloseTo(-1);
    expect(out.w).toBeGreaterThan(0);
  });

  it("garde la tache de contact sans allongement ; rien quand c'est coupé", () => {
    const out = new Vector4();
    const moon = { x: 0, y: 0, z: -1 };
    shadowLight("contact", { x: 0.5, y: 0, z: 0.8 }, moon, out);
    expect(out.z).toBe(0);
    expect(out.w).toBeCloseTo(CONTACT_ALPHA);
    shadowLight("off", { x: 0.5, y: 0, z: 0.8 }, moon, out);
    expect(out.w).toBe(0);
  });

  describe("la forme des taches (shadowShape, comme le masque)", () => {
    const round = { ax: 10, ay: 0, bx: 0, by: 10 };
    const contact = new Vector4(1, 0, 0, CONTACT_ALPHA);

    it("est pleine au cœur, douce au bord, nulle dehors", () => {
      expect(shadowShape(0, 0, 0, round, 5, 20, 0, contact)).toBeCloseTo(
        CONTACT_ALPHA
      );
      const edge = shadowShape(8, 0, 0, round, 5, 20, 0, contact);
      expect(edge).toBeGreaterThan(0);
      expect(edge).toBeLessThan(CONTACT_ALPHA);
      expect(shadowShape(12, 0, 0, round, 5, 20, 0, contact)).toBe(0);
      // (ronde : le coin du carré dehors ; un bâtiment : dedans)
      expect(shadowShape(8, 8, 0, round, 5, 20, 0, contact)).toBe(0);
      expect(shadowShape(8, 8, 0, round, 5, 20, 1, contact)).toBeGreaterThan(0);
    });

    it("ne tombe pas au pied d'une falaise ni au-dessus de l'objet (sa tranche)", () => {
      // (30 px plus bas que le pied, au bord : hors de la pente permise)
      expect(shadowShape(2, 0, -30, round, 5, 20, 0, contact)).toBe(0);
      // (un peu plus bas : une pente, ombrée)
      expect(shadowShape(2, 0, -5, round, 5, 20, 0, contact)).toBeGreaterThan(
        0
      );
      // (au-dessus du sommet : un décor qui lit le masque au-dessus de lui n'a pas sa
      // propre ombre)
      expect(shadowShape(0, 0, 20 + 3, round, 5, 20, 0, contact)).toBe(0);
      // (sous le sommet : un kart sous l'arbre, ombré)
      expect(shadowShape(0, 0, 6, round, 5, 20, 0, contact)).toBeGreaterThan(0);
    });

    it("s'allonge à l'opposé du soleil, et remonte moins haut en s'éloignant", () => {
      // (le soleil à l'ouest, l'ombre vers +x, allongée de 1 px par px de hauteur)
      const sun = new Vector4(1, 0, 1, SUN_ALPHA);
      expect(shadowShape(20, 0, 0, round, 5, 20, 0, sun)).toBeGreaterThan(0);
      expect(shadowShape(-20, 0, 0, round, 5, 20, 0, sun)).toBe(0);
      const slice = shadowSlice(15, 0, 20, sun);
      expect(slice.hi).toBeCloseTo(20 - 15 + 15 * 0.7);
      // (au bout, une pente qui monte fort n'a plus d'ombre)
      expect(shadowShape(24, 0, 30, round, 5, 20, 0, sun)).toBe(0);
    });
  });

  it("agrandit le quad des taches de plus de deux texels du masque sur tous les profils", () => {
    for (const profile of Object.values(HUB_PROFILES)) {
      const texel =
        (2 * (profile.shadowRange + REPLACE)) / profile.shadowMapSize;
      expect(SHADOW_QUAD_MARGIN).toBeGreaterThan(2 * texel);
    }
  });

  describe("les grands décors (le canal a : le sommet du plus haut objet)", () => {
    it("ne lisent jamais leur propre ombre, au cœur comme au bord de leur tache", () => {
      for (const cover of [0, 0.3, 1]) {
        expect(shadowAboveShare(shadowTopCode(40, cover), 40)).toBe(0);
      }
    });

    it("lisent celle d'un objet nettement plus haut, effacée vers le bord de sa tache", () => {
      // (une maison de 40 px sous un arbre de 120 px)
      expect(shadowAboveShare(shadowTopCode(120, 1), 40)).toBe(1);
      expect(shadowAboveShare(shadowTopCode(120, 0.1), 40)).toBe(0);
      const mid = shadowAboveShare(shadowTopCode(120, 0.55), 40);
      expect(mid).toBeGreaterThan(0);
      expect(mid).toBeLessThan(1);
      // (à peine plus haut : rien)
      expect(shadowAboveShare(shadowTopCode(41, 1), 40)).toBe(0);
    });

    it("ne lisent rien sur le fond de la cible (effacé à 1)", () => {
      expect(shadowAboveShare(1, -500)).toBe(0);
      expect(SHADOW_TOP_BIAS).toBeGreaterThan(600);
    });
  });

  describe("le masque (recentrage, calage sur les texels, redessin)", () => {
    it("cale le coin du carré sur la grille des texels", () => {
      const a = snapShadowBox(1000.3, -523.7, 1920, 1024);
      const texel = 1920 / 1024;
      expect(a.x0 / texel).toBeCloseTo(Math.round(a.x0 / texel));
      expect(a.y0 / texel).toBeCloseTo(Math.round(a.y0 / texel));
      // (le kart dans le carré, à moins d'un texel du centre)
      expect(Math.abs(a.x0 + 960 - 1000.3)).toBeLessThanOrEqual(texel);
      expect(Math.abs(a.y0 + 960 + 523.7)).toBeLessThanOrEqual(texel);
      // (recentré ailleurs : la même grille, des coins multiples du texel)
      const b = snapShadowBox(1333.9, -100.2, 1920, 1024);
      expect(((b.x0 - a.x0) / texel) % 1).toBeCloseTo(0);
    });

    it("redessine quand le kart s'éloigne ou que la lumière change, pas sinon", () => {
      const sun = new Vector4(1, 0, 1, 0.9);
      const drawn = { cx: 0, cy: 0, sun: sun.clone() };
      expect(shadowMapStale(null, 0, 0, sun, 160)).toBe(true);
      expect(shadowMapStale(drawn, 50, 50, sun, 160)).toBe(false);
      expect(shadowMapStale(drawn, 170, 0, sun, 160)).toBe(true);
      const turned = new Vector4(Math.cos(0.05), Math.sin(0.05), 1, 0.9);
      expect(shadowMapStale(drawn, 0, 0, turned, 160)).toBe(true);
      const barely = new Vector4(Math.cos(0.002), Math.sin(0.002), 1, 0.9);
      expect(shadowMapStale(drawn, 0, 0, barely, 160)).toBe(false);
      expect(shadowMapStale(drawn, 0, 0, new Vector4(1, 0, 1, 0.5), 160)).toBe(
        true
      );
    });
  });

  it("place une ombre par décor proche qui en a une, le masque coupé quand c'est coupé", () => {
    const house = box(20, 16, 18);
    const flat = box(30, 30, 1);
    const props = [
      { type: 0, x: 100, y: 100, scale: 1, rotation: 0 },
      { type: 1, x: 120, y: 100, scale: 1, rotation: 0 },
      { type: 0, x: 1900, y: 1900, scale: 1, rotation: 0 },
    ];
    const island = {
      info: { region: 128, cell: 16, propTypes: ["house", "slab"] },
      width: 4096,
      height: 4096,
      region: () => ({ props }),
      ensureRegion: () => Promise.resolve(null),
      heightAt: () => 10,
    } as unknown as Island;
    const source: ShadowSource = {
      shadowSource: (type) => ({
        geometry: type === 0 ? house : flat,
        range2: Infinity,
        moving: false,
        sloped: false,
      }),
    };
    const shadows = new HubShadows(island, source, 500, 256);
    const sun = { x: 0.4, y: 0.2, z: 0.8 };
    const moon = { x: 0, y: 0, z: -1 };
    shadows.tick("contact", 100, 100, sun, moon, null);
    expect(shadows.count).toBe(1);
    expect(shadows.mesh.visible).toBe(true);
    expect(HUB_SHADOW_MAP.uShadowMapLight.value.z).toBe(1);
    expect(HUB_SHADOW_MAP.uShadowMap.value).toBe(shadows.target.texture);
    // (le coin du masque : le kart au milieu, y monde = -y carte)
    const box0 = HUB_SHADOW_MAP.uShadowMapBox.value;
    expect(box0.x + shadows.side / 2).toBeCloseTo(100, -1);
    expect(box0.y + shadows.side / 2).toBeCloseTo(-100, -1);
    expect(box0.w).toBe(10);
    // (le kart sous la maison : ombré ; loin : rien)
    expect(shadows.shadeAt(100, 100, 13)).toBeGreaterThan(0.5);
    expect(shadows.shadeAt(300, 100, 13)).toBe(0);
    // (sous un plafond : les ombres s'effacent en douceur, puis plus rien de dessiné)
    shadows.tick("contact", 100, 100, sun, moon, null, 1);
    const fading = HUB_SHADOW_MAP.uShadowMapLight.value.z;
    expect(fading).toBeGreaterThan(0);
    expect(fading).toBeLessThan(1);
    for (let i = 0; i < 200; i++) {
      shadows.tick("contact", 100, 100, sun, moon, null, 1);
    }
    expect(HUB_SHADOW_MAP.uShadowMapLight.value.z).toBe(0);
    expect(shadows.mesh.visible).toBe(false);
    expect(shadows.shadeAt(100, 100, 13)).toBe(0);
    for (let i = 0; i < 200; i++) {
      shadows.tick("contact", 100, 100, sun, moon, null, 0);
    }
    expect(HUB_SHADOW_MAP.uShadowMapLight.value.z).toBe(1);
    expect(shadows.shadeAt(100, 100, 13)).toBeGreaterThan(0.5);
    shadows.tick("off", 100, 100, sun, moon, null);
    expect(HUB_SHADOW_MAP.uShadowMapLight.value.z).toBe(0);
    expect(shadows.mesh.visible).toBe(false);
    expect(shadows.shadeAt(100, 100, 13)).toBe(0);
    shadows.dispose();
    expect(HUB_SHADOW_MAP.uShadowMap.value).not.toBe(shadows.target.texture);
  });

  it("ne donne pas d'ombre aux pièces du plafond du labo", () => {
    const piece = box(20, 16, 18);
    const props = [
      { type: 0, x: 100, y: 100, scale: 1, rotation: 0, hue: 2 },
      { type: 0, x: 140, y: 100, scale: 1, rotation: 0, hue: 8 },
    ];
    const island = {
      info: { region: 128, cell: 16, propTypes: ["laboprop"] },
      width: 4096,
      height: 4096,
      region: () => ({ props }),
      ensureRegion: () => Promise.resolve(null),
      heightAt: () => 0,
    } as unknown as Island;
    const shadows = new HubShadows(
      island,
      {
        shadowSource: () => ({
          geometry: piece,
          range2: Infinity,
          moving: false,
          sloped: false,
        }),
      },
      500,
      256
    );
    shadows.tick(
      "contact",
      100,
      100,
      { x: 0, y: 0, z: 1 },
      { x: 0, y: 0, z: -1 },
      null
    );
    expect(shadows.count).toBe(1);
    shadows.dispose();
  });
});
