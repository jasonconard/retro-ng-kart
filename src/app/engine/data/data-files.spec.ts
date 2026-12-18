import gameDataFile from "../../../assets/json/gamedata.json";
import startGaugeFile from "../../../data/jauge-depart.json";
import placesFile from "../../../data/lieux.json";
import driversFile from "../../../data/pilotes.json";
import { vi } from "vitest";
import { IslandPlace } from "../hub/carnet/island-places";
import { ISLAND_PLACES, applyPlaceNames } from "../hub/carnet/place-names";
import { GameData } from "../models/gameData";
import {
  START_GOOD_FROM,
  START_STALL_FROM,
  START_TURBO_FROM,
  startZone,
} from "../race/start-gauge";
import { DriverService } from "../services/driver.service";
import { readDriverData, readPlaceNames, readStartGauge } from "./data-files";

const FILES: Record<string, unknown> = {
  "jauge-depart.json": startGaugeFile,
  "lieux.json": placesFile,
  "pilotes.json": driversFile,
};
const file = (name: string) => FILES[name] as Record<string, object>;
const gameData = () => structuredClone(gameDataFile) as unknown as GameData;

describe("src/data files", () => {
  afterEach(() => vi.restoreAllMocks());

  it("the start gauge reads its bounds from jauge-depart.json", () => {
    const raw = startGaugeFile as Record<string, number>;
    expect(START_GOOD_FROM).toBe(raw["bonDepartDes"]);
    expect(START_TURBO_FROM).toBe(raw["turboDes"]);
    expect(START_STALL_FROM).toBe(raw["caleDes"]);
    expect(startZone(raw["turboDes"])).toBe("green");
  });

  it("a changed bound moves the zone; bad values fall back, warned", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const edited = readStartGauge({
      ...file("jauge-depart.json"),
      turboDes: 0.65,
    });
    expect(edited.turboFrom).toBe(0.65);
    expect(warn).not.toHaveBeenCalled();
    const bad = readStartGauge({
      bonDepartDes: "x",
      turboDes: 2,
      monteeMs: -1,
    });
    expect(bad.goodFrom).toBe(0.6);
    expect(bad.turboFrom).toBe(0.7);
    expect(bad.riseTime).toBe(1200);
    // Out of order: the three bounds back to their defaults
    const swapped = readStartGauge({
      bonDepartDes: 0.8,
      turboDes: 0.7,
      caleDes: 0.75,
    });
    expect(swapped.goodFrom).toBe(0.6);
    expect(warn).toHaveBeenCalled();
  });

  it("the places take lieux.json's names", () => {
    const names = placesFile as Record<string, string>;
    const place = ISLAND_PLACES.find((p) => names[p.id]);
    expect(place?.name).toBe(names[place!.id]);
    const copy: IslandPlace[] = [{ ...ISLAND_PLACES[0] }];
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    applyPlaceNames(copy, readPlaceNames({ [copy[0].id]: "Phare Test", x: 3 }));
    expect(copy[0].name).toBe("Phare Test");
    applyPlaceNames(copy, readPlaceNames({ [copy[0].id]: "" }));
    expect(copy[0].name).toBe("Phare Test");
  });

  it("the drivers take pilotes.json's names and stats, bad ones their defaults", () => {
    const data = gameData();
    const first = data.drivers[0];
    const service = new DriverService();
    service.loadDrivers(data.drivers, {
      [first.id]: {
        ...file("pilotes.json")[first.id],
        nom: "Renommé",
        speed: 6,
      },
    });
    expect(service.drivers()[0].name).toBe("Renommé");
    expect(service.drivers()[0].stats.speed).toBe(6);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const bad = readDriverData({ [first.id]: { speed: "vite" } }, data.drivers);
    expect(bad.get(first.id)?.stats.speed).toBe(first.stats.speed);
    expect(bad.get(first.id)?.name).toBe(first.name);
    // The file as shipped: every driver listed, no warning
    const warn = vi.spyOn(console, "warn");
    warn.mockClear();
    expect(readDriverData(file("pilotes.json"), data.drivers).size).toBe(
      data.drivers.length
    );
    expect(warn).not.toHaveBeenCalled();
  });
});
