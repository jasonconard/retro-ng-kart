import catalog from "../../../../../tools/sfx/sfx-catalog.json";
import { node } from "../../ai/testing/circuit-files";
import { AMBIENCE_URLS } from "../ambience";
import { ANIMAL_CALLS } from "../animal-sounds";
import {
  GAME_SOUNDS,
  GameSoundId,
  gameSound,
  readySounds,
} from "./game-sounds";

describe("les bruitages", () => {
  const ids = Object.keys(GAME_SOUNDS) as GameSoundId[];
  const files = [
    ...ids.flatMap((id) => gameSound(id)?.url ?? []),
    ...[
      ...Object.values(AMBIENCE_URLS),
      ...Object.values(ANIMAL_CALLS).map((call) => call.url),
    ].filter((url) => url.includes("/jeu/")),
  ];

  it("chaque son gardé a son fichier, et sa source libre au registre", async () => {
    const { fs } = await node();
    const kept = new Map(
      (catalog as { id: string; sources?: { licence: string }[] }[]).map(
        (one) => [one.id, one.sources ?? []]
      )
    );
    expect(files.length).toBeGreaterThan(70);
    for (const file of files) {
      expect(fs.readFileSync("src/" + file).length, file).toBeGreaterThan(1000);
      const id = "jeu-" + file.split("/").pop()!.replace(".mp3", "");
      expect(kept.get(id)?.length, id).toBeGreaterThan(0);
      expect(kept.get(id)!.every((s) => s.licence === "CC0")).toBe(true);
    }
  });

  it("un son pas encore choisi est muet, ceux du kart sont chargés d'avance", () => {
    for (const id of ids.filter((one) => GAME_SOUNDS[one] === null)) {
      expect(gameSound(id)).toBeNull();
    }
    expect(readySounds()).toContain("assets/sfx/jeu/kart-mur.mp3");
    expect(readySounds().some((url) => url.includes("lieu-forge"))).toBe(false);
  });
});
