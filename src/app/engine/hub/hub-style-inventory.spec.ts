import { BoxGeometry, BufferGeometry, SphereGeometry } from "three";
import {
  OUTLINE_CREASE,
  OUTLINE_CREASE_KEEP,
  OUTLINE_SILHOUETTE_ALPHA,
  OUTLINE_SILHOUETTE_BIOME,
  OUTLINE_SKIP_ALPHA,
  OUTLINE_SKIP_KEEP,
} from "../render/outline";
import { propModel, SILHOUETTE_ONLY } from "./hub-props";
import { HUB_PROP_SCALE } from "./island";

/*
 * L'inventaire des traits internes des décors (feuille de route graphique, étape 3f) :
 * pour chaque type de décor de l'île, ses arêtes vives telles que la passe des
 * contours les tracerait (render/outline.ts : l'angle entre les faces voisines, de
 * OUTLINE_CREASE[0] à [1] en 1 − cos), mesurées sur son modèle (les faces voisines :
 * leurs sommets communs). Lancé à la main :
 *
 *   STYLE_INVENTORY=1 npx ng test --watch=false --include "**\/hub-style-inventory.spec.ts"
 *
 * écrit tmp/style-inventory.json (STYLE_INVENTORY_OUT=chemin pour un autre) :
 * - `crease` : la longueur des arêtes tracées (unités du modèle, pondérée par la force
 *   du trait) ; `area` : la surface du modèle ;
 * - `busy` : crease / √area (des « tours » d'arêtes par taille : sans unité) ;
 * - `share` : la part de pixels de trait dans la silhouette à hauteur de kart
 *   (REF_PX : un trait de 1 px CSS à ~120 px de la carte, la vue de poursuite), à
 *   l'échelle moyenne de ses exemplaires (au-delà de 1 : des traits partout) ;
 * - `score` : le classement, min(share, 1) × log10(1 + exemplaires) ;
 * - `triangles`, `count` (exemplaires sur l'île), `tool` (l'outil Python qui le pose).
 * Les arêtes là où deux pièces se croisent (une tête dans un corps) ne sont pas
 * comptées : un minimum.
 */

const env =
  (globalThis as { process?: { env?: Record<string, string | undefined> } })
    .process?.env ?? {};
const RUN = !!env["STYLE_INVENTORY"];
const OUT = env["STYLE_INVENTORY_OUT"] ?? "tmp/style-inventory.json";
/** La taille d'un pixel CSS à ~120 px devant la caméra de poursuite (100°) */
const REF_PX = 0.35;

interface NodeFs {
  readFileSync(path: string, encoding: string): string;
  readdirSync(path: string): string[];
  writeFileSync(path: string, data: string): void;
  mkdirSync(path: string, options?: { recursive?: boolean }): void;
}

export interface CreaseStats {
  triangles: number;
  area: number;
  crease: number;
  /** Les arêtes au-dessus du seuil plein (OUTLINE_CREASE[1]) */
  sharp: number;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Les arêtes vives d'un modèle (ses faces voisines : leurs sommets communs) */
export function creaseStats(geometry: BufferGeometry): CreaseStats {
  const source = geometry.index ? geometry.toNonIndexed() : geometry;
  const position = source.getAttribute("position");
  const count = Math.floor(position.count / 3);
  const normals: number[] = [];
  let area = 0;
  const edges = new Map<string, number[]>();
  // (a herd's members drawn at the same place in the model, moved by their motion:
  // each face counted once)
  const seen = new Set<string>();
  const key = (i: number) =>
    `${Math.round(position.getX(i) * 100)},${Math.round(position.getY(i) * 100)},${Math.round(position.getZ(i) * 100)}`;
  for (let t = 0; t < count; t++) {
    const a = t * 3;
    const ax = position.getX(a);
    const ay = position.getY(a);
    const az = position.getZ(a);
    const ux = position.getX(a + 1) - ax;
    const uy = position.getY(a + 1) - ay;
    const uz = position.getZ(a + 1) - az;
    const vx = position.getX(a + 2) - ax;
    const vy = position.getY(a + 2) - ay;
    const vz = position.getZ(a + 2) - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    const face = [key(a), key(a + 1), key(a + 2)].sort().join("|");
    const again = seen.has(face);
    seen.add(face);
    if (!again) {
      area += length / 2;
    }
    normals.push(
      length > 0 ? nx / length : 0,
      length > 0 ? ny / length : 0,
      length > 0 ? nz / length : 0
    );
    if (length < 1e-6 || again) {
      continue;
    }
    for (let e = 0; e < 3; e++) {
      const i = key(a + e);
      const j = key(a + ((e + 1) % 3));
      if (i === j) {
        continue;
      }
      const edge = i < j ? `${i}|${j}` : `${j}|${i}`;
      const faces = edges.get(edge);
      if (faces) {
        faces.push(t);
      } else {
        edges.set(edge, [t]);
      }
    }
  }
  let crease = 0;
  let sharp = 0;
  for (const [edge, faces] of edges) {
    if (faces.length !== 2) {
      continue;
    }
    const [f, g] = faces;
    const dot =
      normals[f * 3] * normals[g * 3] +
      normals[f * 3 + 1] * normals[g * 3 + 1] +
      normals[f * 3 + 2] * normals[g * 3 + 2];
    const bend = 1 - dot;
    // (un pli à l'envers : deux faces dos à dos, une feuille à deux faces)
    if (bend > 1.9) {
      continue;
    }
    const weight = smooth(OUTLINE_CREASE[0], OUTLINE_CREASE[1], bend);
    if (weight <= 0) {
      continue;
    }
    const [p, q] = edge
      .split("|")
      .map((point) => point.split(",").map((v) => Number(v) / 100));
    const length = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    crease += weight * length;
    if (bend >= OUTLINE_CREASE[1]) {
      sharp += length;
    }
  }
  return { triangles: count, area, crease, sharp };
}

/** La part de pixels de trait dans la silhouette (à l'échelle `scale`) */
export function creaseShare(stats: CreaseStats, scale: number): number {
  if (stats.area <= 0) {
    return 0;
  }
  // (la silhouette : ~1/4 de la surface d'un objet convexe)
  const silhouette = (stats.area * scale * scale) / 4;
  return (stats.crease * scale * REF_PX) / silhouette;
}

describe("l'inventaire des traits internes des décors (STYLE_INVENTORY)", () => {
  it("mesure une boîte (12 arêtes vives) et une boule lisse (aucune)", () => {
    const box = creaseStats(new BoxGeometry(2, 2, 2));
    expect(box.sharp).toBeCloseTo(24, 3);
    const ball = creaseStats(new SphereGeometry(1, 32, 16));
    expect(ball.crease).toBe(0);
  });

  it("garde la silhouette et coupe les arêtes des types en silhouette seule", () => {
    // (l'herbe : ni l'une ni les autres ; la silhouette seule : l'une sans les autres)
    expect(OUTLINE_SKIP_ALPHA).toBeLessThanOrEqual(OUTLINE_SKIP_KEEP[0]);
    expect(OUTLINE_SILHOUETTE_ALPHA).toBeGreaterThanOrEqual(
      OUTLINE_SKIP_KEEP[1]
    );
    expect(OUTLINE_SILHOUETTE_ALPHA).toBeLessThanOrEqual(
      OUTLINE_CREASE_KEEP[0]
    );
    // (le biome marqué au-dessus de tous les biomes de l'île : ~30 au plus)
    expect(OUTLINE_SILHOUETTE_BIOME).toBeGreaterThan(40);
    for (const type of SILHOUETTE_ONLY) {
      expect(propModel(type), type).not.toBeNull();
    }
  });

  it("des modèles repris (3f) plus doux sans triangle de plus", () => {
    // (avant : les triangles et les arêtes tracées de main, tmp/style-inventory)
    for (const [type, triangles, crease] of [
      ["palm", 268, 389],
      ["fence", 40, 201],
      ["rock", 20, 56],
      ["boulder", 20, 103],
      ["bush", 40, 67],
      ["lighthouse", 430, 682],
      // (les arbres feuillus, 2e passe : roundTree)
      ["oak", 73, 353],
      ["birch", 53, 230],
      ["jungletree", 76, 450],
      ["sakura", 86, 360],
      ["swamptree", 471, 1045],
    ] as const) {
      const geometry = propModel(type);
      expect(geometry, type).not.toBeNull();
      const stats = creaseStats(geometry as BufferGeometry);
      expect(stats.triangles, type).toBeLessThanOrEqual(triangles);
      expect(stats.crease, type).toBeLessThan(crease);
    }
  });

  it("des grands ensembles simplifiés (3f, 3e passe) sans triangle de plus", () => {
    // (avant : leurs triangles et leurs arêtes tracées, tmp/style-inventory)
    for (const [type, triangles, crease] of [
      ["cablestation", 320, 8104],
      ["dojowall", 518, 1892],
      ["gorgeprop", 1484, 4638],
      ["bamboogrove", 1683, 3185],
    ] as const) {
      const geometry = propModel(type);
      expect(geometry, type).not.toBeNull();
      const stats = creaseStats(geometry as BufferGeometry);
      expect(stats.triangles, type).toBeLessThanOrEqual(triangles);
      expect(stats.crease, type).toBeLessThan(crease * 0.75);
    }
    // (the giant clump, the grove's ~1 300: round canes, 1 013 before)
    const giant = propModel("bamboogrove", false, 1) as BufferGeometry;
    expect(creaseStats(giant).crease).toBeLessThan(500);
    expect(creaseStats(giant).triangles).toBeLessThanOrEqual(185);
  });

  it("une grande faune ronde (3f, 2e passe) : moins de traits, ~250 triangles par bête", () => {
    // (avant : leurs arêtes tracées, tmp/style-inventory ; les bêtes du troupeau)
    for (const [type, crease, members] of [
      ["yak", 180, 2],
      ["wolf", 105, 2],
      ["reindeer", 189, 3],
      ["macaque", 52, 3],
      ["penguin", 62, 3],
      ["flamingo", 86, 3],
      ["marmot", 112, 2],
    ] as const) {
      const geometry = propModel(type);
      expect(geometry, type).not.toBeNull();
      const stats = creaseStats(geometry as BufferGeometry);
      expect(stats.crease, type).toBeLessThan(crease);
      expect(stats.triangles / members, type).toBeLessThanOrEqual(285);
    }
  });

  it("des animaux de ferme distincts, sobres et ronds (modèles Blender)", () => {
    // (mouton, vache brune, vache noire, cochon : farms.py)
    const sizes = [0, 1, 2, 3].map((variant) => {
      const geometry = propModel("livestock", false, variant) as BufferGeometry;
      const stats = creaseStats(geometry);
      geometry.computeBoundingBox();
      expect(stats.triangles, `variante ${variant}`).toBeLessThanOrEqual(260);
      expect(stats.triangles, `variante ${variant}`).toBeGreaterThan(200);
      return geometry.boundingBox?.max.y ?? 0;
    });
    // (chacun sa forme : le museau de la vache plus loin que le groin du cochon)
    expect(sizes[1]).toBeCloseTo(sizes[2], 3);
    expect(sizes[3]).not.toBeCloseTo(sizes[1], 1);
    expect(sizes[0]).not.toBeCloseTo(sizes[3], 1);
  });

  it.skipIf(!RUN)(
    "écrit l'inventaire",
    async () => {
      const fs = (await import(
        /* @vite-ignore */ "node:fs" as string
      )) as NodeFs;
      const dir = "src/assets/hub/island1";
      const info = JSON.parse(
        fs.readFileSync(`${dir}/island.json`, "utf8")
      ) as {
        propTypes: string[];
      };
      const counts = new Map<number, number>();
      const scales = new Map<number, number>();
      for (const name of fs.readdirSync(dir)) {
        if (!name.endsWith(".props.json")) {
          continue;
        }
        const props = JSON.parse(
          fs.readFileSync(`${dir}/${name}`, "utf8")
        ) as number[][];
        for (const p of props) {
          counts.set(p[0], (counts.get(p[0]) ?? 0) + 1);
          scales.set(p[0], (scales.get(p[0]) ?? 0) + p[3] / 100);
        }
      }
      // (l'outil qui le pose : celui de sa section dans les modèles de hub-props.ts,
      // island1_map.py sans outil nommé ; sinon le fichier de tools/hub qui le nomme
      // le plus, island1_map.py en dernier)
      const sections = new Map<string, string>();
      let section: string | null = null;
      for (const line of fs
        .readFileSync("src/app/engine/hub/hub-props.ts", "utf8")
        .split("\n")) {
        if (/^(export )?(const|function|let|class) /.test(line)) {
          section = line.startsWith("const MODELS:") ? "island1_map.py" : null;
          continue;
        }
        if (section === null) {
          continue;
        }
        const header = /^ {2}\/\/ ---- (.*)/.exec(line);
        if (header) {
          section = /(\w+\.py)/.exec(header[1])?.[1] ?? "island1_map.py";
          continue;
        }
        const entry = /^ {2}"?(\w+)"?: ([({])/.exec(line);
        if (entry && !sections.has(entry[1])) {
          sections.set(entry[1], section);
        }
      }
      const tools = fs
        .readdirSync("tools/hub")
        .filter((name) => name.endsWith(".py"))
        .map((name) => ({
          name,
          text: fs.readFileSync(`tools/hub/${name}`, "utf8"),
        }));
      const toolOf = (type: string) => {
        if (sections.has(type)) {
          return sections.get(type) ?? "";
        }
        let best = "";
        let most = 0;
        for (const { name, text } of tools) {
          const n = text.split(`"${type}"`).length - 1;
          if (n > most || (n === most && n > 0 && best === "island1_map.py")) {
            best = name;
            most = n;
          }
        }
        return best;
      };
      const rows = [];
      for (const [index, type] of info.propTypes.entries()) {
        const count = counts.get(index) ?? 0;
        const geometry = propModel(type);
        if (!geometry) {
          continue;
        }
        const stats = creaseStats(geometry);
        geometry.dispose();
        const scale =
          count > 0
            ? ((scales.get(index) ?? 0) / count) * HUB_PROP_SCALE
            : HUB_PROP_SCALE;
        rows.push({
          type,
          tool: toolOf(type),
          count,
          triangles: stats.triangles,
          area: Math.round(stats.area),
          crease: Math.round(stats.crease),
          sharp: Math.round(stats.sharp),
          busy: stats.area > 0 ? stats.crease / Math.sqrt(stats.area) : 0,
          share: creaseShare(stats, scale),
          // (le classement : la part de trait, plafonnée, par l'exposition : ses
          // exemplaires)
          score: Math.min(1, creaseShare(stats, scale)) * Math.log10(1 + count),
          scale,
        });
      }
      rows.sort((a, b) => b.score - a.score);
      const at = OUT.lastIndexOf("/");
      if (at > 0) {
        fs.mkdirSync(OUT.slice(0, at), { recursive: true });
      }
      fs.writeFileSync(OUT, JSON.stringify(rows, null, 1));
      expect(rows.length).toBeGreaterThan(100);
    },
    600_000
  );
});
