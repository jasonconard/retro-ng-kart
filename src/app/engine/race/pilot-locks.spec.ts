import { BOSSES_STORAGE_KEY } from "../hub/boss/boss-catalog";
import { PILOT_LOOKS } from "../kart3d/kart3d-looks";
import { NICKNAMES_EN, TALENTS_EN } from "../../menu/catalog-en";
import { PILOT_BIOS, TALENTS } from "../../menu/catalog";
import { GameData } from "../models/gameData";
import { openPilots, PILOT_LOCKS, pilotOpen } from "./pilot-locks";

const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as {
  existsSync(path: string): boolean;
  readFileSync(path: string, encoding?: string): Uint8Array & string;
};
const data = JSON.parse(
  fs.readFileSync("src/assets/json/gamedata.json", "utf8")
) as GameData;
const file = JSON.parse(
  fs.readFileSync("src/data/pilotes.json", "utf8")
) as Record<string, Record<string, number | string>>;

describe("les pilotes à gagner", () => {
  beforeEach(() => localStorage.removeItem(BOSSES_STORAGE_KEY));
  afterEach(() => localStorage.removeItem(BOSSES_STORAGE_KEY));

  it("ouvre le Capitaine, puis DJ Néon, une fois battus, jamais avant", () => {
    expect(pilotOpen("loki")).toBe(true);
    expect(pilotOpen("capitaine-fantome")).toBe(false);
    expect(openPilots(data.drivers)).toHaveLength(data.drivers.length - 2);
    localStorage.setItem(
      BOSSES_STORAGE_KEY,
      JSON.stringify({ beaten: ["capitaine"] })
    );
    expect(pilotOpen("capitaine-fantome")).toBe(true);
    expect(pilotOpen("dj-neon")).toBe(false);
    localStorage.setItem(
      BOSSES_STORAGE_KEY,
      JSON.stringify({ beaten: ["capitaine", "dj-neon"] })
    );
    expect(openPilots(data.drivers)).toHaveLength(data.drivers.length);
  });

  it("n'enferme que des pilotes qui existent, jamais le premier", () => {
    const ids = data.drivers.map((one) => one.id);
    for (const id of Object.keys(PILOT_LOCKS)) {
      expect(ids.indexOf(id)).toBeGreaterThan(0);
    }
  });
});

describe("chaque pilote est complet", () => {
  for (const driver of data.drivers) {
    it(driver.id, () => {
      const { id } = driver;
      for (const path of [
        `models/${id}.glb`,
        `img/portraits/${id}.webp`,
        `img/emblems/${id}.png`,
        `players/${id}/sprite.png`,
        `players/${id}/head.png`,
        `players/${id}/bg.png`,
      ]) {
        expect(fs.existsSync("src/assets/" + path), path).toBe(true);
      }
      expect(PILOT_LOOKS[id]).toBeDefined();
      expect(PILOT_BIOS[id]).toBeDefined();
      expect(NICKNAMES_EN[id]).toBeDefined();
      expect(TALENTS[id]).toBeDefined();
      expect(TALENTS_EN[id]).toBeDefined();
      expect(file[id]).toEqual({ nom: driver.name, ...driver.stats });
      // (des forces et des faiblesses : aucun au-dessus des autres)
      const total = Object.entries(driver.stats)
        .filter(([key]) => key !== "width")
        .reduce((sum, [, one]) => sum + one, 0);
      expect(total).toBeGreaterThanOrEqual(19);
      expect(total).toBeLessThanOrEqual(24);
    });
  }

  it("ils partagent le squelette des autres", () => {
    const bones = (id: string) => {
      const bytes: Uint8Array = fs.readFileSync(`src/assets/models/${id}.glb`);
      const view = new DataView(bytes.buffer, bytes.byteOffset);
      const json = JSON.parse(
        new TextDecoder().decode(
          bytes.subarray(20, 20 + view.getUint32(12, true))
        )
      ) as { nodes: { name: string }[]; skins: { joints: number[] }[] };
      return json.skins[0].joints.map((k) => json.nodes[k].name);
    };
    const common = bones("captain-bolt");
    for (const { id } of data.drivers) {
      expect(bones(id)).toEqual(expect.arrayContaining(common));
    }
  });
});
