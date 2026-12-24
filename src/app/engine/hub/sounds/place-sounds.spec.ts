import type { Island } from "../island";
import {
  PLACE_BOXES,
  PlaceSounds,
  PlaceView,
  boxShare,
  indoors,
} from "./place-sounds";

/** Une île d'une seule région, ses décors posés */
function islandWith(
  props: { type: string; x: number; y: number; hue?: number }[]
) {
  const propTypes = [...new Set(props.map((p) => p.type))];
  const region = {
    props: props.map((p) => ({ ...p, type: propTypes.indexOf(p.type) })),
  };
  return {
    info: { propTypes, region: 100, cell: 100 },
    region: (rx: number, ry: number) => (rx === 0 && ry === 0 ? region : null),
  } as unknown as Island;
}

const at = (
  x: number,
  y: number,
  more: Partial<PlaceView> = {}
): PlaceView => ({
  x,
  y,
  apart: false,
  airship: null,
  cars: [],
  ...more,
});

describe("les bruits des lieux", () => {
  it("le moulin tourne tout près, plus fort en approchant, muet au loin", () => {
    const island = islandWith([{ type: "watermill", x: 5000, y: 5000 }]);
    const heard = (d: number) => {
      const sounds = new PlaceSounds(() => 0.5);
      sounds.update(island, at(5000 + d, 5000), 5);
      return sounds.loops().get("lieu-moulin-eau")?.volume ?? 0;
    };
    expect(heard(20)).toBeGreaterThan(heard(200));
    expect(heard(200)).toBeGreaterThan(0);
    expect(heard(390)).toBe(0);
  });

  it("la forge frappe de temps en temps ; une fumée ne siffle pas", () => {
    const island = islandWith([
      { type: "forge", x: 5000, y: 5000 },
      { type: "gorgesteam", x: 5000, y: 5000, hue: 1 },
    ]);
    const sounds = new PlaceSounds(() => 0.5);
    const shots: string[] = [];
    for (let k = 0; k < 40; k++) {
      shots.push(
        ...sounds.update(island, at(5050, 5000), 1).map((shot) => shot.id)
      );
    }
    expect(new Set(shots)).toEqual(new Set(["lieu-forge"]));
    expect(shots.length).toBeGreaterThan(2);
    expect(shots.length).toBeLessThan(6);
  });

  it("une voiture qui passe s'entend une fois ; à l'arrêt, jamais", () => {
    const sounds = new PlaceSounds(() => 0.5);
    const island = islandWith([]);
    const car = { id: 1, x: 5030, y: 5000, speed: 80 };
    const pass = (speed: number) =>
      sounds.update(island, at(5000, 5000, { cars: [{ ...car, speed }] }), 1);
    expect(pass(0)).toEqual([]);
    expect(pass(80).map((shot) => shot.id)).toEqual(["lieu-voiture"]);
    for (let k = 0; k < 8; k++) {
      expect(pass(80)).toEqual([]);
    }
  });

  it("à Lava Works : le tapis sous les roues, l'alarme une fois par montée", () => {
    const island = islandWith([]);
    const sounds = new PlaceSounds();
    const bowl = (more: Partial<PlaceView>) =>
      sounds.update(island, at(23_400, 5400, more), 1).map((shot) => shot.id);
    expect(bowl({ belt: true })).toEqual([]);
    expect(sounds.loops().has("lava-tapis")).toBe(true);
    expect(bowl({ lavaWarn: true })).toEqual(["lava-alarme"]);
    expect(bowl({ lavaWarn: true })).toEqual([]);
    bowl({});
    // (hors du cratère : rien)
    expect(
      sounds.update(island, at(5000, 5000, { lavaWarn: true }), 1)
    ).toEqual([]);
  });

  it("dans l'espace, l'île se tait", () => {
    const island = islandWith([{ type: "windmill", x: 5000, y: 5000 }]);
    const sounds = new PlaceSounds();
    sounds.update(island, at(5000, 5000, { apart: true }), 1);
    expect(sounds.loops().size).toBe(0);
  });

  it("un lieu entier : dedans, au bord, dehors", () => {
    const [factory] = PLACE_BOXES;
    expect(boxShare(factory, 7000, 15_500)).toBe(1);
    expect(boxShare(factory, 7820, 15_500)).toBeGreaterThan(0);
    expect(boxShare(factory, 9000, 15_500)).toBe(0);
    // (la rue se tait dans le labo, pas au village)
    expect(indoors(10_700, 18_000)).toBe(1);
    expect(indoors(9200, 15_000)).toBe(1);
    expect(indoors(4300, 14_400)).toBe(1);
    expect(indoors(10_895, 11_469)).toBe(0);
  });
});
