import type { BufferGeometry } from "three";
import { HUB_PROP_SCALE } from "./island";
import { propModel, propTypeNames, trapFigure, VILLAGER } from "./hub-props";
import { RARE_FOX_SCALE } from "./hub-rare-fox";
import { WILD_SIZES } from "./hub-wildlife";
import { ADULT, CHILD } from "./village/village-folk";

/*
 * L'échelle de l'île (tools/hub/world_scale.py) : 3,5 px le mètre. Les tailles
 * DESSINÉES (le modèle × l'échelle posée), tenues par famille : un modèle ou un animal
 * nouveau doit entrer ici, à sa taille.
 */

interface Rule {
  type: string;
  hue?: number;
  name: string;
  k: number;
  lo: number;
  hi: number;
}

interface NodeFs {
  readFileSync(path: string, encoding: "utf8"): string;
  readdirSync(path: string): string[];
}

const DATA = "src/assets/hub/island1/";

/** Les hauteurs (px) d'un adulte, chapeau, casque ou plateau compris */
const PERSON: Band = ["haut", 5.7, 7.9];

/** Ce qu'on mesure (la hauteur, ou la plus grande longueur à plat) et ses bornes (px) */
type Band = readonly ["haut" | "long", number, number];

/** Les personnages, les robots, le mobilier de world_scale.json (type:variante) */
const PIECES: Record<string, Band> = {
  villager: PERSON,
  "lavaprop:32": PERSON,
  "palaisprop:16384": PERSON,
  "palaisprop:32768": PERSON,
  // (un robot : une fois et demie un adulte, sans son antenne)
  "lavaprop:16": ["haut", 9, 12],
  "lavaprop:8": ["haut", 9, 12.5],
  "gorgesteam:16384": ["haut", 5, 6.6],
  snowman: ["haut", 8, 11],
  "ninjaprop:1": ["haut", 7, 9],
  "ninjaprop:2": ["haut", 7.5, 9.5],
  stall: ["haut", 11, 14],
  well: ["haut", 10, 12.5],
  "gardenprop:1": ["haut", 7.5, 10],
  "gardenprop:2": ["haut", 2.8, 4],
  "gardenprop:4": ["haut", 7, 9.2],
  "opensite:128": ["haut", 8, 10],
  crate: ["haut", 5, 10.5],
  barrel: ["haut", 4, 7.5],
  "livestock:0": ["haut", 3.5, 4.9],
  "livestock:1": ["haut", 5, 6.5],
  "livestock:2": ["haut", 5, 6.5],
  "livestock:3": ["haut", 3, 4.2],
};

/** Les bêtes : leur plancher est assumé (vues d'un kart) pour les plus petites */
const BEASTS: Record<string, Band> = {
  // (minuscules, plus grandes que nature : ~1 à 3 px)
  frog: ["haut", 0.5, 1.2],
  scorpion: ["long", 1.6, 3],
  lizard: ["long", 2, 3.6],
  salamander: ["long", 2.4, 3.6],
  crabs: ["long", 2.6, 4.4],
  butterflies: ["long", 1.6, 3.2],
  bat: ["long", 2, 5],
  squirrel: ["haut", 1, 1.8],
  jerboa: ["haut", 1.2, 2],
  dipper: ["haut", 1, 2],
  pigeon: ["haut", 1, 1.8],
  ptarmigan: ["haut", 0.8, 1.6],
  puffin: ["haut", 1.1, 1.8],
  duck: ["haut", 1, 1.8],
  parrot: ["haut", 1, 2],
  owl: ["haut", 1.2, 2.2],
  marmot: ["haut", 1.2, 1.9],
  monkey: ["long", 0.8, 2.6],
  hare: ["haut", 1.4, 2.5],
  turtle: ["long", 3, 5],
  fish: ["long", 4, 7.6],
  redpanda: ["haut", 1.6, 2.6],
  // (moyennes)
  fox: ["haut", 2, 3.1],
  penguin: ["haut", 2, 3.1],
  seal: ["long", 6, 9],
  macaque: ["haut", 2.8, 4],
  goldmonkey: ["haut", 2.6, 4.2],
  wolf: ["haut", 2.8, 3.8],
  goral: ["haut", 3, 4.8],
  flamingo: ["haut", 3.6, 5],
  crane: ["haut", 3.8, 5],
  // (grandes)
  crocodile: ["long", 9, 14],
  muskox: ["haut", 4.2, 5.8],
  yak: ["haut", 4.8, 6.2],
  ibex: ["haut", 5, 7],
  reindeer: ["haut", 8, 10.5],
  // (en vol : leur envergure)
  falcon: ["long", 5.5, 8],
  birds: ["long", 6, 10],
  eagle: ["long", 6, 13.5],
};

/** Hors de l'échelle, exprès : les géants de la forêt, les feux follets, les robots */
const LEGENDS = new Set(["treant", "snail", "wisps", "marsbot", "dustdevil"]);

async function files(): Promise<NodeFs> {
  return (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;
}

function sizeOf(model: BufferGeometry | null, what: Band[0]): number {
  model?.computeBoundingBox();
  const box = model?.boundingBox;
  if (!box) {
    return Number.NaN;
  }
  return what === "haut"
    ? box.max.z
    : Math.max(box.max.x - box.min.x, box.max.y - box.min.y);
}

/** Le haut (unités du modèle) de la porte d'une maison : le panneau partant de z = -1 */
function doorTop(type: string): number {
  const position = propModel(type)!.getAttribute("position");
  let top = -Infinity;
  for (let i = 0; i < position.count; i += 3) {
    const zs = [0, 1, 2].map((k) => position.getZ(i + k));
    if (Math.abs(Math.min(...zs) + 1) < 0.01) {
      top = Math.max(top, ...zs);
    }
  }
  return top;
}

describe("l'échelle de l'île (3,5 px le mètre)", () => {
  let rules: Rule[] = [];
  /** Les échelles posées sur l'île (%), par type : la plus petite, la plus grande */
  const laid = new Map<string, [number, number]>();

  beforeAll(async () => {
    const fs = await files();
    rules = (
      JSON.parse(fs.readFileSync("tools/hub/world_scale.json", "utf8")) as {
        rules: Rule[];
      }
    ).rules;
    const { propTypes } = JSON.parse(
      fs.readFileSync(`${DATA}island.json`, "utf8")
    ) as { propTypes: string[] };
    for (const file of fs.readdirSync(DATA)) {
      if (!file.endsWith(".props.json")) {
        continue;
      }
      const props = JSON.parse(
        fs.readFileSync(DATA + file, "utf8")
      ) as number[][];
      for (const [type, , , scale] of props) {
        const [lo, hi] = laid.get(propTypes[type]) ?? [Infinity, -Infinity];
        laid.set(propTypes[type], [Math.min(lo, scale), Math.max(hi, scale)]);
      }
    }
  });

  it("garde les personnages, les robots et le mobilier de la table à leur taille", () => {
    for (const rule of rules) {
      const key =
        rule.hue === undefined ? rule.type : `${rule.type}:${rule.hue}`;
      const band = PIECES[key] ?? BEASTS[rule.type];
      expect(band, `${key} : sa taille attendue`).toBeTruthy();
      const size = sizeOf(propModel(rule.type, false, rule.hue), band[0]);
      for (const scale of [rule.lo, rule.hi]) {
        const px = size * HUB_PROP_SCALE * (scale / 100);
        expect(px, `${rule.name} à ${scale} %`).toBeGreaterThanOrEqual(band[1]);
        expect(px, `${rule.name} à ${scale} %`).toBeLessThanOrEqual(band[2]);
      }
    }
  });

  it("garde chaque animal à sa taille, le prochain aussi", () => {
    const own = WILD_SIZES as Record<string, number>;
    for (const type of propTypeNames().fauna) {
      if (LEGENDS.has(type)) {
        continue;
      }
      const band = BEASTS[type];
      expect(band, `${type} : sa taille à écrire dans BEASTS`).toBeTruthy();
      const rule = rules.find((r) => r.type === type);
      const scales = rule ? [rule.lo, rule.hi] : laid.get(type);
      const size = sizeOf(propModel(type), band[0]);
      const pxs = own[type]
        ? [size * own[type]]
        : (scales ?? []).map((s) => size * HUB_PROP_SCALE * (s / 100));
      for (const px of pxs) {
        expect(px, type).toBeGreaterThanOrEqual(band[1]);
        expect(px, type).toBeLessThanOrEqual(band[2]);
      }
    }
  });

  it("donne la même taille à tous les adultes, un enfant plus petit", () => {
    for (const px of [VILLAGER.top * ADULT, sizeOf(waiter(), "haut")]) {
      expect(px).toBeGreaterThanOrEqual(PERSON[1]);
      expect(px).toBeLessThanOrEqual(PERSON[2]);
    }
    expect(CHILD / ADULT).toBeLessThan(0.75);
  });

  it("garde le renard blanc un renard : plus grand que celui des bois, plus petit qu'un renne", () => {
    const fox = sizeOf(propModel("fox"), "haut");
    expect(fox * RARE_FOX_SCALE).toBeGreaterThan(BEASTS["fox"][2]);
    expect(fox * RARE_FOX_SCALE).toBeLessThan(BEASTS["ibex"][1]);
  });

  it("perce les maisons de portes à l'échelle (7 à 10 px)", () => {
    for (const type of ["house", "house2", "cottage", "windmill"]) {
      const [lo, hi] = laid.get(type)!;
      const top = doorTop(type) * HUB_PROP_SCALE;
      const middle = (top * (lo + hi)) / 200;
      expect(middle, type).toBeGreaterThan(6.5);
      expect(middle, type).toBeLessThan(10);
    }
  });
});

/** Le serveur qui traverse le banquet (traps.ts), à l'échelle des décors */
function waiter(): BufferGeometry | null {
  const figure = trapFigure("waiter");
  figure?.scale(HUB_PROP_SCALE, HUB_PROP_SCALE, HUB_PROP_SCALE);
  return figure;
}
