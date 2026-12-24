import { DjNeon, NeonEvents } from "./dj-neon";
import { neonShots, neonSounds } from "./dj-neon-sounds";
import { NEON_ARENA } from "./neon-stage";

const nodeFs = async () =>
  (await import("node:fs" as string)) as {
    readFileSync(path: string, encoding: "utf8"): string;
  };

const foe = new DjNeon(NEON_ARENA, 0, () => 0.5);
const { x, y } = NEON_ARENA;
const quiet = foe.tick(1, { x, y, vx: 0, vy: 0, airborne: false });
const heard = (some: Partial<NeonEvents>): string[] =>
  neonShots({ ...quiet, ...some }, foe).map((shot) => shot.id);
const at = { x: 10, y: 20 };

describe("les bruits de DJ Néon", () => {
  it("un pas calme ne fait aucun bruit ; chaque moment a le sien, un seul à la fois", () => {
    expect(heard({ bar: true })).toEqual([]);
    expect(heard({ warned: true })).toEqual(["dragon-charge"]);
    expect(heard({ zapped: true })).toEqual(["dragon-eclat"]);
    expect(heard({ gold: at })).toEqual(["course-porte"]);
    expect(heard({ unplugged: at })).toEqual(["dragon-ecaille"]);
    expect(heard({ blurred: true, blinked: at })).toEqual([
      "kart-bouee-degonfle",
    ]);
    expect(heard({ hurt: at, blinked: at })).toEqual([
      "roi-touche",
      "roi-disparait",
    ]);
    expect(heard({ hurt: at, healed: true, phaseUp: true })).toEqual([
      "roi-touche",
      "kart-voile",
    ]);
    expect(heard({ hurt: at, died: true })).toEqual(["lieu-teleporteur"]);
  });

  it("rien de nouveau dans le jeu avant le choix du joueur : des bruits déjà validés", async () => {
    const fs = await nodeFs();
    const catalog = JSON.parse(
      fs.readFileSync("tools/sfx/sfx-catalog.json", "utf8")
    ) as { id: string; status: string }[];
    const urls = neonSounds();
    expect(urls).toHaveLength(15);
    for (const url of urls) {
      const id = /jeu\/(.+)\.mp3$/.exec(url)![1];
      expect(id.startsWith("neon-")).toBe(false);
      expect(catalog.find((one) => one.id === `jeu-${id}`)?.status).toBe("ok");
    }
  });
});
