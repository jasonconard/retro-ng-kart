import catalog from "../../../../../tools/sfx/sfx-catalog.json";
import { node } from "../../ai/testing/circuit-files";
import { ENGINE_LOOP_URLS } from "../../race/engine-loops";
import { ITEM_LOOPS, ITEM_SOUNDS } from "../../world/item-sounds";
import { NEON_TUNE } from "../boss/neon-music";
import { gameSound, GameSoundId } from "./game-sounds";

/** Les versions choisies à l'oreille par le joueur, page par page (la 11 : le 2026-12-28, la 12 : le 2026-12-29, la 13 : le 2026-12-30, la 14, les objets : le 2027-01-02) */
const CHOSEN: Record<number, string> = {
  6: "titan-rugit b, titan-leve b, titan-poing a, titan-fissure a, titan-vapeur a, titan-brise a, titan-maree b, titan-braise a, titan-dalle c, titan-brule a, titan-corniche a, titan-meurt a, kart-lave c, kart-lave-fin b",
  7: "colosse-grogne c, colosse-rugit c, colosse-pas b, colosse-leve b, colosse-lance c, colosse-eclat a, colosse-glisse b, colosse-poings a, colosse-verglas b, colosse-vise a, colosse-charge a, colosse-ecroule a, colosse-coeur a, colosse-rebati c, colosse-blizzard a, colosse-feu c, colosse-meurt a, colosse-rocher a, kart-crampons a, capitaine-ordre b, capitaine-canon b, capitaine-boulet b, capitaine-baril a, capitaine-pousse c, capitaine-coque a, capitaine-explose b, capitaine-marin a, capitaine-os a, capitaine-lame b, capitaine-meche a, capitaine-tombe c, capitaine-grille a, capitaine-souffle b, capitaine-rire b, capitaine-bond c, capitaine-atterrit a, capitaine-tourne b, capitaine-lance b, capitaine-plante b, capitaine-tire b, capitaine-sabre a, capitaine-charge a, capitaine-pont b, capitaine-roule b, capitaine-touche b, capitaine-meurt b, kart-lanterne a",
  8: "neon-dalles a, neon-claque b, neon-dore b, neon-rate a, neon-prises a, neon-arrache a, neon-rebranche a, neon-brouille b, neon-touche c, neon-saute a, neon-scratch c, neon-vinyle a, neon-vise a, neon-laser a, neon-meurt a, neon-musique a, moto-moteur c",
  9: "moissonneuse-beugle b, moissonneuse-moteur a, moissonneuse-vise a, moissonneuse-charge a, moissonneuse-freine b, moissonneuse-ecorne b, moissonneuse-choc b, moissonneuse-lame c, moissonneuse-cale a, moissonneuse-capot b, moissonneuse-touche a, moissonneuse-redemarre a, moissonneuse-hisse c, moissonneuse-lance a, moissonneuse-botte a, moissonneuse-roule b, moissonneuse-flamme c, moissonneuse-roc c, moissonneuse-meurt a",
  10: "carpe-ombre a, carpe-plonge b, carpe-surgit a, carpe-chant c, carpe-boit a, carpe-ecaille a, carpe-souffle c, carpe-prison a, carpe-creve c, carpe-queue b, carpe-cascade c, carpe-vague a, carpe-descend b, carpe-sommet b, carpe-meurt a",
  11: "grenouilles-lame a, grenouilles-tambour a, grenouilles-rate a, grenouilles-chant a, foire-quilles b, foire-anneau a, foire-monte b, foire-roue a, toriis-cloche a, toriis-gong c, toriis-vent b, perche-cloche a, perche-perdu b, perche-toboggan a, perche-hibou b, noire-bout a, noire-jet b, noire-corne b",
  12: "cratere-saut c, cratere-double b, cratere-pose a, cratere-charge a, cratere-lance c, cratere-diner c, cratere-soupe a, cratere-passage b, cratere-eclat a, cratere-dore a, cratere-casse a, cratere-lieu b",
  13: "air-helice a, air-decolle a, air-valise c, air-attrape c, air-annonce c, stade-public c, stade-boue a, stade-treuil a, stade-casse a, ballon-bruleur a, ballon-rebond b, ballon-boude a, ballon-voile b, bayou-lanterne b, bayou-helice c, bayou-dentier a, bayou-croc b, bayou-lieu a",
  14: "alerte-missile a, alerte-eclair b, alerte-objet a, ovni-lance a, ovni-approche a, bouclier-brise a, etoile-rebond a, lancer a",
};

interface Entry {
  id: string;
  status: string;
  text: string;
  generated: boolean;
  sources: {
    licence?: string;
    url?: string;
    prompt?: string;
    seed?: number;
  }[];
}

describe("les bruitages choisis par le joueur", () => {
  const entries = new Map((catalog as Entry[]).map((one) => [one.id, one]));
  const picks = Object.entries(CHOSEN).flatMap(([page, list]) =>
    list.split(", ").map((one) => {
      const [id, version] = one.split(" ");
      return { id, version, page };
    })
  );

  it("chacun est validé au registre, dans la version choisie, avec sa source", () => {
    expect(picks).toHaveLength(168);
    for (const { id, version, page } of picks) {
      const entry = entries.get(`jeu-${id}`);
      expect(entry?.status, id).toBe("ok");
      expect(entry?.text, id).toBe(
        `(tools/sfx/game-sounds.py ${page}, version ${version})`
      );
      expect(entry!.sources.length, id).toBeGreaterThan(0);
      if (!entry!.generated) {
        expect(
          // (trouvé : CC0 et son lien ; fabriqué sur le Mac : sa description et sa graine)
          entry!.sources.every((s) =>
            s.prompt ? !!s.licence && !!s.seed : s.licence === "CC0" && !!s.url
          ),
          id
        ).toBe(true);
      }
    }
  });

  it("chacun a son fichier, joué par le jeu ; la musique de DJ Néon est calculée", async () => {
    const { fs } = await node();
    const itemUrls = [
      ...Object.values(ITEM_SOUNDS),
      ...Object.values(ITEM_LOOPS),
    ].map((sound) => sound.url);
    for (const { id, version, page } of picks) {
      if (id === "neon-musique") {
        expect(NEON_TUNE.chosen).toBe(version);
        continue;
      }
      const url =
        id === "moto-moteur"
          ? ENGINE_LOOP_URLS.moto
          : page === "14"
            ? itemUrls.find((one) => one.endsWith(`/${id}.mp3`))
            : gameSound(id as GameSoundId)?.url;
      expect(url, id).toBe(`assets/sfx/jeu/${id}.mp3`);
      expect(fs.readFileSync("src/" + url).length, id).toBeGreaterThan(1000);
    }
  });
});
