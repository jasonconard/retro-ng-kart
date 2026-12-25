import { describe, expect, it } from "vitest";
import type { MapPoi } from "./map-poi";
import { miniPois } from "./mini-pois";

const poi = (
  id: string,
  kind: MapPoi["kind"],
  x: number,
  more = {}
): MapPoi => ({
  id,
  kind,
  name: id,
  x,
  y: 0,
  rank: 1,
  ...more,
});
const ids = (pois: readonly MapPoi[]) => pois.map((one) => one.id);
const none = new Set<MapPoi["kind"]>();

describe("les icônes de la minimap", () => {
  it("trop proches : le plus important reste seul", () => {
    const pois = [
      poi("pont", "bridge", 0),
      poi("defi", "todo", 100),
      poi("circuit", "circuit", 200),
      poi("village", "town", 900),
    ];
    expect(ids(miniPois(pois, none, null, 600))).toEqual([
      "circuit",
      "village",
    ]);
  });

  it("les filtres de la grande carte valent ici", () => {
    const pois = [poi("circuit", "circuit", 0), poi("defi", "todo", 50)];
    expect(ids(miniPois(pois, new Set(["circuit"]), null, 600))).toEqual([
      "defi",
    ]);
  });

  it("le défi suivi est toujours là, même caché ou serré", () => {
    const pois = [poi("boss", "boss", 0), poi("defi", "todo", 50)];
    expect(ids(miniPois(pois, new Set(["todo"]), "defi", 600))).toEqual([
      "defi",
    ]);
  });

  it("ni les noms de paysages, ni les petits lieux, ni les amis", () => {
    const pois = [
      poi("foret", "nature", 0, { area: true }),
      poi("mare", "nature", 2000, { rank: 3 }),
      poi("ami", "friend", 4000),
    ];
    expect(miniPois(pois, none, null, 600)).toEqual([]);
  });
});
