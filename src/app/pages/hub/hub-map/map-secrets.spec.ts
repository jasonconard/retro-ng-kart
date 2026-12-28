import { CARNET_PLACES } from "../../../engine/hub/carnet/carnet-catalog";
import { DEEP_GATES } from "../../../engine/hub/deep/deep-layout";
import { SKY_ISLETS } from "../../../engine/hub/progression/glide-places";
import { SKY_ISLES } from "../../../engine/hub/sky-garden/sky-isles";
import {
  FAN_ZOOM,
  type MapPen,
  drawPassages,
  drawSky,
  gardenPois,
  secretPois,
} from "./map-secrets";

const pois = (
  places: Record<string, { points: number[] }>,
  zones: string[] = [],
  english = false
) => secretPois(places, new Set(zones), english, CARNET_PLACES);

/** Un faux canevas : les ronds dessinés, où */
function pen(zoom = 1) {
  const discs: { x: number; y: number; r: number }[] = [];
  const ctx = new Proxy(
    {},
    {
      get: (_, key) =>
        key === "createRadialGradient"
          ? () => ({ addColorStop: () => undefined })
          : key === "arc" || key === "ellipse"
            ? (x: number, y: number, r: number) => discs.push({ x, y, r })
            : () => undefined,
      set: () => true,
    }
  ) as CanvasRenderingContext2D;
  const scale = 0.03 * zoom;
  const at = (x: number, y: number): [number, number] => [x * scale, y * scale];
  const drawn = { ctx, at, scale, ratio: 1, zoom } satisfies MapPen;
  return { pen: drawn, discs, scale };
}

describe("ce que la carte laisse deviner", () => {
  it("aucun nom avant d'y être allé", () => {
    expect(pois({})).toEqual([]);
  });

  it("une île de l'archipel trouvée : elle seule, et où l'on y monte", () => {
    const [one, ...others] = pois({ "archipel-ciel": { points: [2] } });
    expect(others).toEqual([]);
    expect(one).toMatchObject({
      kind: "sky",
      name: "Le Moulin des Courants d'air",
      land: { x: 25_660, y: 20_400 },
    });
    const [nest] = pois({ "nid-montgolfieres": { points: [0] } }, [], true);
    expect(nest.land).toEqual({ x: 6650, y: 13_150 });
    expect(nest.name).not.toContain("nid");
  });

  it("chaque île du ciel est au carnet : toutes finissent par avoir leur nom", () => {
    const all = Object.fromEntries(
      CARNET_PLACES.map((one) => [
        one.id,
        { points: one.points.map((_, k) => k) },
      ])
    );
    expect(pois(all)).toHaveLength(SKY_ISLETS.length);
  });

  it("les Jardins suspendus : les îles déjà foulées, et où l'on y monte", () => {
    expect(gardenPois([], false)).toEqual([]);
    const [isle, ...others] = gardenPois(["jardins"], true);
    expect(others).toEqual([]);
    expect(isle).toMatchObject({ kind: "sky", name: "The Great Gardens" });
    expect(isle.land!.y).toBeLessThan(11_440 - 105);
  });

  it("un passage, une fois sa zone vue ; Coquilleville n'en montre aucun", () => {
    expect(pois({}, ["village"])).toEqual([]);
    const [reef] = pois({}, ["coraux"]);
    expect(reef).toMatchObject({ kind: "deep", x: 27_900, y: 12_450 });
  });

  it("dessinés sans rien avoir trouvé, assez grands carte entière", () => {
    const sea = pen();
    drawPassages(sea.pen);
    for (const gate of DEEP_GATES) {
      const own = sea.discs.filter(
        ({ x, y }) =>
          Math.hypot(x - gate.sea.x * sea.scale, y - gate.sea.y * sea.scale) < 8
      );
      expect(Math.max(...own.map((one) => one.r))).toBeGreaterThan(10);
    }
    const sky = pen();
    drawSky(sky.pen, () => false);
    for (const islet of [...SKY_ISLETS, ...SKY_ISLES]) {
      expect(
        sky.discs.some(
          ({ x, y, r }) =>
            x === islet.x * sky.scale && y === islet.y * sky.scale && r > 5
        )
      ).toBe(true);
    }
  });

  it("les ventilateurs de près seulement, celui qui dort jamais", () => {
    const count = (zoom: number, awake: boolean) => {
      const sky = pen(zoom);
      drawSky(sky.pen, () => awake);
      return sky.discs.length;
    };
    expect(count(FAN_ZOOM, false)).toBeGreaterThan(count(1, false));
    expect(count(FAN_ZOOM, true)).toBeGreaterThan(count(FAN_ZOOM, false));
  });
});
