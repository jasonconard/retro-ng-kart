import { routes } from "../../app.routes";
import { DEFAULT_SETTINGS } from "../../shared/services/settings.service";
import { OUTFITS } from "../../menu/outfits";
import { SPLIT_VARIANTS, propTypeNames } from "../../engine/hub/hub-props";
import {
  CATEGORIES,
  buildInventory,
  matchesSearch,
  matchingVariant,
} from "./model-inventory";
import {
  optionsFromSettings,
  outlinesOn,
  settingsChange,
} from "./display-options";
import { ISLAND_PROP_INDEX } from "./models-index";
import { propTriangles } from "./model-stats";

describe("/debug/models", () => {
  it("is a lazy route before the catch-all", () => {
    const index = routes.findIndex((route) => route.path === "debug/models");
    expect(index).toBeGreaterThanOrEqual(0);
    expect(routes[index].loadComponent).toBeTypeOf("function");
    expect(index).toBeLessThan(routes.findIndex((r) => r.path === "**"));
  });

  it("lists every category with models, each model once", () => {
    const inventory = buildInventory();
    expect(inventory.length).toBeGreaterThan(200);
    for (const category of CATEGORIES) {
      expect(
        inventory.filter((entry) => entry.category === category.id).length,
        category.name
      ).toBeGreaterThan(0);
    }
    expect(new Set(inventory.map((entry) => entry.id)).size).toBe(
      inventory.length
    );
  });

  it("has every island prop type and every creature", () => {
    const ids = new Set(buildInventory().map((entry) => entry.id));
    const { models, fauna } = propTypeNames();
    for (const type of [...models, ...fauna]) {
      expect(ids.has(`prop:${type}`), type).toBe(true);
    }
    for (const type of Object.keys(ISLAND_PROP_INDEX)) {
      expect(ids.has(`prop:${type}`), type).toBe(true);
    }
  });

  it("gives the split types their own variants, the creatures their category", () => {
    const inventory = buildInventory();
    const mars = inventory.find((entry) => entry.key === "marsbase");
    expect(mars?.split).toBe(true);
    expect(mars?.variants).toEqual([...SPLIT_VARIANTS["marsbase"]]);
    expect(inventory.find((entry) => entry.key === "fox")?.category).toBe(
      "faune"
    );
    expect(inventory.find((entry) => entry.key === "castle")?.far).toBe(true);
  });

  it("has every driver's outfit, on its driver", () => {
    const outfits = buildInventory().filter((e) => e.group === "Tenues");
    expect(outfits).toHaveLength(OUTFITS.length);
    for (const { look, tools } of outfits) {
      expect(look?.outfit).toBe(`${look?.driver}-tenue`);
      expect(tools).toContain(`assets/models/${look?.outfit}.glb`);
    }
  });

  it("finds a model by its name, without accents nor case", () => {
    const pine = buildInventory().find((entry) => entry.key === "pine");
    expect(pine).toBeDefined();
    if (pine) {
      expect(matchesSearch(pine, "PIN")).toBe(true);
      expect(matchesSearch(pine, "taïga")).toBe(true);
      expect(matchesSearch(pine, "castle")).toBe(false);
    }
  });

  it("counts a prop's triangles, near and far", () => {
    const castle = propTriangles("castle", false);
    expect(castle.near).toBeGreaterThan(0);
    expect(castle.far ?? 0).toBeGreaterThan(0);
    expect(castle.far ?? 0).toBeLessThan(castle.near);
    expect(propTriangles("pine", false).far).toBeNull();
  });

  it("starts from the player's settings", () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      drawStyle: true,
      drawOutlines: "on" as const,
    };
    const options = optionsFromSettings(settings, "tablet");
    expect(options.drawStyle).toBe(true);
    expect(options.drawOutlines).toBe("on");
    expect(options.profile).toBe("tablet");
    expect(outlinesOn(options, settings)).toBe(true);
    // (« Profil » : ceux du profil, coupés sur tablette, tracés sur ordinateur)
    const profile = { ...options, drawOutlines: "profile" as const };
    expect(outlinesOn(profile, settings)).toBe(false);
    expect(outlinesOn({ ...profile, profile: "desktop" }, settings)).toBe(true);
    // (style éteint : jamais de contours)
    expect(outlinesOn({ ...options, drawStyle: false }, settings)).toBe(false);
  });

  it("finds the named variants (the farm animals, the pieces' bits)", () => {
    const inventory = buildInventory();
    const found = (search: string) =>
      inventory.filter((entry) => matchesSearch(entry, search));
    const livestock = inventory.find((entry) => entry.key === "livestock");
    expect(livestock).toBeDefined();
    for (const [search, variant] of [
      ["cochon", 3],
      ["Vache", 1],
      ["mouton", 0],
    ] as const) {
      expect(
        found(search).map((entry) => entry.key),
        search
      ).toContain("livestock");
      expect(matchingVariant(livestock!, search)).toBe(variant);
    }
    expect(found("hermitage").map((entry) => entry.key)).toContain(
      "alpinesite"
    );
    // (every named variant one of its type's)
    for (const entry of inventory) {
      for (const v of Object.keys(entry.variantNames).map(Number)) {
        expect(entry.variants, `${entry.key} ${v}`).toContain(v);
      }
    }
  });

  it("writes only the style, its outlines and a changed profile", () => {
    const settings = { ...DEFAULT_SETTINGS, hubProfile: "desktop" as const };
    const options = optionsFromSettings(settings);
    // (le style dessiné par défaut : la page part allumée)
    expect(options.drawStyle).toBe(true);
    expect(settingsChange(options, settings)).toEqual({
      drawStyle: true,
      drawOutlines: "profile",
    });
    expect(
      settingsChange({ ...options, profile: "phone" }, settings).hubProfile
    ).toBe("phone");
  });
});
