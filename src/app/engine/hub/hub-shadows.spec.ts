import { BoxGeometry, BufferAttribute, Object3D, Vector4 } from "three";
import { describe, expect, it } from "vitest";
import {
  CONTACT_ALPHA,
  HubShadows,
  MAX_STRETCH,
  SUN_ALPHA,
  ShadowSource,
  shadowBox,
  shadowLevel,
  shadowLight,
} from "./hub-shadows";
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

  it("coupe les ombres sur téléphone, les donne au contact sur tablette, au soleil au-delà", () => {
    expect(HUB_PROFILES.phone.shadows).toBe("off");
    expect(HUB_PROFILES.tablet.shadows).toBe("contact");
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

  it("allonge l'ombre à l'opposé du soleil, plus le soleil est bas, bornée", () => {
    const out = new Vector4();
    const moon = { x: 0, y: 0, z: -1 };
    shadowLight("sun", { x: 0.5, y: 0, z: 0.5 }, moon, 1, out);
    expect(out.x).toBeCloseTo(-1);
    expect(out.y).toBeCloseTo(0);
    expect(out.z).toBeCloseTo(1);
    expect(out.w).toBeCloseTo(SUN_ALPHA);
    shadowLight("sun", { x: 0, y: 1, z: 0.05 }, moon, 1, out);
    expect(out.z).toBe(MAX_STRETCH);
    expect(out.w).toBeLessThan(SUN_ALPHA);
  });

  it("pâlit l'ombre sous un ciel couvert et la donne à la lune la nuit", () => {
    const out = new Vector4();
    const sun = { x: 0.3, y: 0, z: 0.9 };
    shadowLight("sun", sun, { x: 0, y: 0, z: -1 }, 0.4, out);
    expect(out.w).toBeCloseTo(SUN_ALPHA * 0.4);
    shadowLight("sun", { x: 0, y: 0, z: -1 }, { x: 0, y: 0.5, z: 0.8 }, 1, out);
    expect(out.y).toBeCloseTo(-1);
    expect(out.w).toBeGreaterThan(0);
    expect(out.w).toBeLessThan(SUN_ALPHA * 0.5);
  });

  it("garde la tache de contact sans allongement, plus pâle la nuit", () => {
    const out = new Vector4();
    const moon = { x: 0, y: 0, z: -1 };
    shadowLight("contact", { x: 0.5, y: 0, z: 0.8 }, moon, 1, out);
    expect(out.z).toBe(0);
    expect(out.w).toBeCloseTo(CONTACT_ALPHA);
    shadowLight("contact", { x: 0, y: 0, z: -1 }, moon, 1, out);
    expect(out.w).toBeGreaterThan(0);
    expect(out.w).toBeLessThan(CONTACT_ALPHA);
    shadowLight("off", { x: 0.5, y: 0, z: 0.8 }, moon, 1, out);
    expect(out.w).toBe(0);
  });

  it("place une ombre par décor proche qui en a une, rien quand c'est coupé", () => {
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
    const shadows = new HubShadows(island, new Object3D(), source, 500);
    const sun = { x: 0.4, y: 0.2, z: 0.8 };
    const moon = { x: 0, y: 0, z: -1 };
    shadows.tick("sun", 100, 100, sun, moon, 1, null);
    expect(shadows.count).toBe(1);
    expect(shadows.mesh.visible).toBe(true);
    shadows.tick("off", 100, 100, sun, moon, 1, null);
    expect(shadows.mesh.visible).toBe(false);
    shadows.dispose();
  });

  it("donne aussi une ombre aux objets fixes hors des décors (donneurs, relais, guérite)", () => {
    const island = {
      info: { region: 128, cell: 16, propTypes: [] },
      width: 4096,
      height: 4096,
      region: () => ({ props: [] }),
      ensureRegion: () => Promise.resolve(null),
      heightAt: () => 10,
    } as unknown as Island;
    const source: ShadowSource = { shadowSource: () => null };
    const shadows = new HubShadows(island, new Object3D(), source, 500);
    const sun = { x: 0.4, y: 0.2, z: 0.8 };
    const moon = { x: 0, y: 0, z: -1 };
    shadows.setFixed([
      { geometry: box(5, 4, 10), x: 100, y: 100, rotation: 0.5, scale: 1.4 },
      { geometry: box(5, 4, 10), x: 3000, y: 3000, rotation: 0, scale: 1 },
      { geometry: box(30, 30, 1), x: 120, y: 100, rotation: 0, scale: 1 },
    ]);
    shadows.tick("contact", 100, 100, sun, moon, 1, null);
    // (le proche seul : le lointain hors de portée, la dalle plate sans ombre)
    expect(shadows.count).toBe(1);
    expect(shadows.describe()).toContain("1re : 100, -100");
    shadows.dispose();
  });
});
