import { ZONE_MERCHANTS } from "../../../engine/hub/village/zone-merchants";
import { miniPois } from "./mini-pois";
import { shopPois } from "./map-shops";

describe("les marchands sur la carte", () => {
  it("un point par zone, là où il se tient, son nom", () => {
    const shops = shopPois(false);
    expect(shops).toHaveLength(13);
    expect(new Set(shops.map(({ id }) => id)).size).toBe(13);
    for (const { id, name, x, y } of ZONE_MERCHANTS) {
      expect(shops.find((shop) => shop.id === `shop-${id}`)).toMatchObject({
        kind: "shop",
        name,
        x,
        y,
      });
    }
    expect(shopPois(true).map(({ name }) => name)).toContain(
      "Clémence the mechanic"
    );
  });

  it("sur la minimap aussi, sauf si la légende les cache", () => {
    const shops = shopPois(false);
    expect(miniPois(shops, new Set(), null, 100)).toHaveLength(13);
    expect(miniPois(shops, new Set(["shop"]), null, 100)).toHaveLength(0);
  });
});
