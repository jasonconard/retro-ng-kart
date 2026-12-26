import { starlit, StarlitPlaces } from "./starlit";

const nowhere: StarlitPlaces = {
  night: 0,
  deep: false,
  terrain: null,
  ship: null,
  station: null,
  halls: [],
};
const kart = { x: 100, y: 100, h: 5 };

describe("sous les étoiles : la nuit et les lieux sans soleil", () => {
  it("le jour, dehors : non ; la nuit : oui, dès qu'elle est bien tombée", () => {
    expect(starlit(kart, nowhere)).toBe(false);
    expect(starlit(kart, { ...nowhere, night: 0.4 })).toBe(false);
    expect(starlit(kart, { ...nowhere, night: 0.6 })).toBe(true);
  });

  it("au grand fond, dans une halle (la mine), le vaisseau, la station : toujours", () => {
    expect(starlit(kart, { ...nowhere, deep: true })).toBe(true);
    const halls = [[50, 50, 150, 150]];
    expect(starlit(kart, { ...nowhere, halls })).toBe(true);
    expect(starlit({ ...kart, x: 160 }, { ...nowhere, halls })).toBe(false);
    // (en l'air seulement : dessous, au soleil)
    const high = {
      inside: (_x: number, _y: number, h: number) => h > 1000,
    };
    expect(starlit(kart, { ...nowhere, ship: high })).toBe(false);
    expect(starlit({ ...kart, h: 1500 }, { ...nowhere, ship: high })).toBe(
      true
    );
    expect(starlit({ ...kart, h: 2600 }, { ...nowhere, station: high })).toBe(
      true
    );
  });

  it("dans un tunnel, lu à la hauteur du kart : pas pour qui roule au-dessus", () => {
    let level = 0;
    const terrain = {
      attend: (h: number) => {
        level = h;
      },
      sheltered: () => level < 20,
    };
    expect(starlit(kart, { ...nowhere, terrain })).toBe(true);
    expect(starlit({ ...kart, h: 60 }, { ...nowhere, terrain })).toBe(false);
  });
});
