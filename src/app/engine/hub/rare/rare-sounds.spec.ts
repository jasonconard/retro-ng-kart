import catalog from "../../../../../tools/sfx/sfx-catalog.json";
import { node } from "../../ai/testing/circuit-files";
import { RARE_SOUNDS, rareSound, rareSoundFiles } from "./rare-sounds";
import { RARE_KINDS } from "./rare-table";

describe("les voix des animaux rares", () => {
  const files = Object.keys(RARE_SOUNDS).flatMap(rareSoundFiles);

  it("chaque espèce a la sienne, le renard blanc est muet", () => {
    const species = Object.values(RARE_KINDS).map((kind) => kind.species);
    for (const one of species) {
      expect(rareSound(one, "leave"), one).not.toBeNull();
    }
    expect(Object.keys(RARE_SOUNDS).sort()).toEqual([...species].sort());
    expect(rareSound("renard-blanc", "leave")).toBeNull();
    expect(rareSoundFiles("renard-blanc")).toEqual([]);
  });

  it("chaque son a son fichier, et sa source au registre", async () => {
    const { fs } = await node();
    expect(files).toHaveLength(23);
    const kept = new Map(
      (catalog as { id: string; sources?: { licence: string }[] }[]).map(
        (one) => [one.id, one.sources ?? []]
      )
    );
    for (const file of files) {
      expect(fs.readFileSync("src/" + file).length, file).toBeGreaterThan(2000);
      const id = "rare-" + file.split("/").pop()!.replace(".mp3", "");
      expect(kept.get(id)?.length, id).toBeGreaterThan(0);
      for (const source of kept.get(id)!) {
        expect(["CC0", "Stability AI Community License"]).toContain(
          source.licence
        );
      }
    }
  });
});
