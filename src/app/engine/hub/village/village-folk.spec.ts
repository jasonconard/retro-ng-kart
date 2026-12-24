import { VILLAGE_FOLK, alongLoop, loopLength } from "./village-folk";
import { ISLAND_FOLK, villageNpcs } from "./hub-village";
import { HAMLET_FOLK, HAMLET_WELL } from "./hamlet-folk";
import { SCHOOL_SITE } from "../school/exam-specs";

describe("village-folk (les habitants du village de départ)", () => {
  it("a des identifiants uniques et autant de répliques en français qu'en anglais", () => {
    const ids = new Set(VILLAGE_FOLK.map((f) => f.id));
    expect(ids.size).toBe(VILLAGE_FOLK.length);
    for (const folk of VILLAGE_FOLK) {
      expect(folk.lines.length).toBeGreaterThan(0);
      expect(folk.linesEn?.length).toBe(folk.lines.length);
    }
  });

  it("annonce le garage ouvert et ses véhicules, la boutique de Paillette « bientôt », et l'école au sud", () => {
    const all = VILLAGE_FOLK.flatMap((f) => f.lines).join(" ");
    expect(all).toContain("garage est ouvert");
    expect(all).toContain("boutique à moi ouvre bientôt");
    expect(all).toContain("école des armes");
    expect(all).toContain("relais");
    expect(all).toContain("sceaux");
  });

  it("reste près du village, hors de la clôture du stand de tir et loin de la cuvette du prélude", () => {
    for (const folk of VILLAGE_FOLK) {
      const points = [[folk.x, folk.y], ...(folk.walk?.path ?? [])];
      for (const [x, y] of points) {
        expect(Math.hypot(x - 10_895, y - 11_700)).toBeLessThan(700);
        // (hors de la clôture du stand : le cantonnier à son entrée)
        expect(
          Math.hypot(x - SCHOOL_SITE.x, y - SCHOOL_SITE.y)
        ).toBeGreaterThan(SCHOOL_SITE.radius + 5);
        // (la cuvette : island.json prelude.box, y ≥ 19 888)
        expect(y).toBeLessThan(19_000);
      }
    }
  });

  it("garde des adultes à l'échelle réaliste (≈ 1,3 kart : 6 à 8 px)", () => {
    for (const folk of VILLAGE_FOLK.filter((f) => f.scale > 0.6)) {
      expect(9.6 * folk.scale).toBeGreaterThan(6);
      expect(9.6 * folk.scale).toBeLessThan(8);
    }
  });

  it("fait marcher un promeneur le long de sa boucle, tourné vers le point suivant", () => {
    const path = [
      [0, 0],
      [100, 0],
      [100, 100],
    ] as const;
    expect(loopLength(path)).toBeCloseTo(200 + Math.hypot(100, 100));
    const at = { x: 0, y: 0, rotation: 0 };
    alongLoop(path, 50, at);
    expect(at.x).toBeCloseTo(50);
    expect(at.y).toBeCloseTo(0);
    expect(at.rotation).toBeCloseTo(90);
    alongLoop(path, 150, at);
    expect(at.x).toBeCloseTo(100);
    expect(at.y).toBeCloseTo(50);
    expect(at.rotation).toBeCloseTo(0);
    // (en boucle : un tour de plus, au même point)
    alongLoop(path, 50 + loopLength(path), at);
    expect(at.x).toBeCloseTo(50);
  });

  it("donne ses bulles à hub-talk : les mêmes objets d'une fois à l'autre", () => {
    const npcs = villageNpcs();
    expect(npcs.length).toBe(ISLAND_FOLK.length);
    expect(villageNpcs()[0]).toBe(npcs[0]);
    // (ceux des zones : en français seulement)
    expect(
      npcs.every((n) => !n.linesEn || n.linesEn.length === n.lines.length)
    ).toBe(true);
  });
});

describe("hamlet-folk (les habitants du hameau de la corniche)", () => {
  it("a des identifiants uniques parmi tous les habitants, autant de répliques en anglais", () => {
    expect(new Set(ISLAND_FOLK.map((f) => f.id)).size).toBe(ISLAND_FOLK.length);
    expect(HAMLET_FOLK.length).toBeGreaterThanOrEqual(2);
    for (const folk of HAMLET_FOLK) {
      expect(folk.linesEn?.length).toBe(folk.lines.length);
    }
  });

  it("accueille le joueur, lui montre le village et l'école des armes, parle des relais et des sceaux", () => {
    const greeter = HAMLET_FOLK.find((f) => f.id === "hamlet-greeter")!;
    expect(greeter.lines[0]).toContain("tunnel");
    expect(greeter.lines.join(" ")).toContain("village");
    expect(greeter.lines.join(" ")).toContain("école des armes");
    const all = HAMLET_FOLK.flatMap((f) => f.lines).join(" ");
    expect(all).toContain("relais");
    expect(all).toContain("sceaux");
  });

  it("reste dans le hameau, hors de la cuvette du prélude, à l'échelle du village", () => {
    for (const folk of HAMLET_FOLK) {
      const points = [[folk.x, folk.y], ...(folk.walk?.path ?? [])];
      for (const [x, y] of points) {
        expect(Math.hypot(x - HAMLET_WELL.x, y - HAMLET_WELL.y)).toBeLessThan(
          200
        );
        expect(y).toBeLessThan(19_000);
      }
      expect([0.74, 0.5]).toContain(folk.scale);
    }
  });
});
