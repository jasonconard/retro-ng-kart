import { BufferAttribute, Mesh, MeshBasicMaterial, Object3D } from "three";
import type { FixedCaster } from "../hub-shadows";
import { LowPolyBuilder, Vec } from "../../world/lowpoly";
import { VILLAGER, villagerModel } from "../hub-props";
import type { CarnetRegionId } from "../carnet/carnet-catalog";
import type { IslandNpc } from "../island";
import { ADULT } from "../village/village-folk";
import { CourseGate, forwardOf, gatePosts } from "./challenge-courses";
import {
  bar,
  drawRamp,
  drawTargets,
  groundLine,
  v,
  z,
} from "./hub-challenge-courses";
import {
  THEME_COURSES,
  ThemeCourse,
  ThemeRing,
  allThemes,
} from "./theme-courses";
import { THEME_TABLE, ThemeEntry, ThemeHazard, ThemeLoot } from "./theme-table";
import { RoutePath, ThemeState } from "./theme-rules";
import type { Challenge } from "./challenge-catalog";
import { courseIdOf } from "./rematch";

/**
 * Les défis THÉMATIQUES dessinés sur l'île (theme-courses.ts), avec le matériau des
 * parcours du socle (couleurs par sommet, la lumière de l'île : aucun matériau
 * nouveau, aucun pipeline nouveau ; tout est fait au chargement avec le reste) :
 *
 * - chaque parcours (hub-challenge-courses.ts le pose et le montre près du kart,
 *   `drawTheme`) : les portes du duel (rouges), les lanternes de la nuit (qui
 *   brillent), l'arrivée d'une poursuite, d'une fuite (l'abri, vert), d'une livraison ;
 *   les tremplins et les anneaux en l'air ; les cibles de la précision ;
 * - chaque donneur (`HubThemeCourses`) : un villageois aux couleurs du défi (le modèle
 *   de Vieux Brumaire, hub-props.ts), un champion : son kart garé et lui dedans ;
 * - chaque relais de zone : un pilier de pierre, son cristal allumé une fois ouvert ;
 * - pendant un défi : le rival (le champion, le fuyard) qui roule, le front d'une
 *   fuite (avalanche, coulée, marée : un mur qui avance, refait à chaque image sur le
 *   relief), les objets d'une collecte (cachés une fois pris).
 */

type HeightAt = (x: number, y: number) => number;

/** Caché au-delà de (px du kart) */
const SEEN = 2600;
/**
 * Le donneur : son échelle (px par unité du modèle de Brumaire), un adulte comme les
 * habitants des villages (~7 px, chapeau compris)
 */
const NPC_SCALE = ADULT;
const WHITE = "#f4f1e8";
const RED = "#e8402a";
const GOLD = "#ffcf3a";
const NAVY = "#1d2a44";
const GREEN = "#3fcf6a";
const BLUE = "#3a8ee8";
const LANTERN = "#ffd86a";
const POST = "#5a4632";
const STONE = "#8a8a94";
const STONE_DARK = "#64646e";
const CRYSTAL = "#7af0ff";
const MAST = { height: 30, radius: 1.5 };

/**
 * Les couleurs d'un front : son pied (l'ombre, la croûte, le fond de l'eau), son corps
 * en deux tons alternés (des colonnes qui se lisent), sa crête ; le corps brille-t-il
 * (la lave). Essai Chrome 2026-12-22 : l'avalanche, toute blanche et plate, se lisait
 * comme un mur ; chaque danger a maintenant sa forme (placeFront) et ses ombres
 */
const FRONT_COLORS: Record<
  ThemeHazard,
  { foot: string; body: [string, string]; crest: string; bright: boolean }
> = {
  avalanche: {
    foot: "#8fa6c8",
    body: ["#e4ecf8", "#c8d6ec"],
    crest: "#ffffff",
    bright: false,
  },
  lava: {
    foot: "#4a160c",
    body: ["#ff5a1a", "#d83410"],
    crest: "#ffd040",
    bright: true,
  },
  tide: {
    foot: "#143e78",
    body: ["#2a7ac8", "#1f64aa"],
    crest: "#f4fbff",
    bright: false,
  },
};
/** Le front : sa largeur de part et d'autre du tracé (px), sa hauteur, ses colonnes */
const FRONT = { half: 150, height: 22, columns: 18 };

const LOOT_COLORS: Record<ThemeLoot, [string, string]> = {
  egg: ["#fff6e0", "#f0dcb0"],
  shoot: ["#8ad04a", "#5a9a2a"],
  shell: ["#ffb0c0", "#e88aa0"],
  bottle: ["#5ad0a0", "#e8e0c0"],
  crystal: ["#9af4ff", "#d0a0ff"],
};

/** Le dessin d'un parcours thématique (en coordonnées de la carte, z absolu) */
export function drawTheme(b: LowPolyBuilder, theme: ThemeCourse, h: HeightAt) {
  const route = theme.route;
  if (route) {
    switch (theme.family) {
      case "duel":
        for (const gate of route.gates) {
          drawGate(b, gate, h, NAVY, RED, RED);
        }
        drawGate(b, route.finish, h, WHITE, GOLD, "checker");
        break;
      case "night":
        for (const gate of route.gates) {
          drawLanterns(b, gate, h);
        }
        drawGate(b, route.finish, h, WHITE, LANTERN, "checker");
        break;
      case "escape":
        drawGate(b, route.finish, h, WHITE, GREEN, GREEN);
        break;
      default:
        drawGate(b, route.finish, h, WHITE, GOLD, "checker");
    }
  }
  for (const ramp of theme.ramps ?? []) {
    drawRamp(b, ramp, h);
  }
  for (const ring of theme.rings ?? []) {
    drawRing(b, ring);
  }
  if (theme.pads) {
    drawTargets(b, theme.pads, h, BLUE, WHITE);
  }
}

/** Les points d'un parcours thématique (son milieu, le sol à sonder) */
export function themePoints(theme: ThemeCourse): { x: number; y: number }[] {
  const points: { x: number; y: number }[] = [theme.start];
  if (theme.route) {
    points.push(...theme.route.gates, theme.route.finish);
  }
  for (const ramp of theme.ramps ?? []) {
    points.push({ x: ramp.a[0], y: ramp.a[1] });
  }
  points.push(...(theme.pads ?? []));
  return points;
}

/** Une porte : deux mâts (leur bande), une traverse (ou un damier), un trait au sol */
function drawGate(
  b: LowPolyBuilder,
  gate: CourseGate,
  h: HeightAt,
  post: string,
  band: string,
  top: string
) {
  const tops: Vec[] = [];
  for (const [x, y] of gatePosts(gate)) {
    const ground = z(h, x, y, gate.z) - 1;
    b.prism(
      v(x, y, ground),
      v(x, y, ground + MAST.height),
      MAST.radius,
      MAST.radius,
      6,
      post
    );
    b.prism(
      v(x, y, ground + MAST.height * 0.7),
      v(x, y, ground + MAST.height * 0.85),
      MAST.radius + 0.3,
      MAST.radius + 0.3,
      6,
      band
    );
    tops.push(v(x, y, ground + MAST.height));
  }
  const [a, c] = tops;
  const high = Math.max(a[2], c[2]);
  const pieces = top === "checker" ? 8 : 1;
  for (let k = 0; k < pieces; k++) {
    const t0 = k / pieces;
    const t1 = (k + 1) / pieces;
    const color = top === "checker" ? (k % 2 ? NAVY : WHITE) : top;
    bar(
      b,
      [a[0] + (c[0] - a[0]) * t0, a[1] + (c[1] - a[1]) * t0, high],
      [a[0] + (c[0] - a[0]) * t1, a[1] + (c[1] - a[1]) * t1, high],
      4,
      color
    );
  }
  groundLine(b, gate, h, top === "checker" ? WHITE : band, 2);
}

/** Une porte de nuit : deux poteaux de bois, une lanterne qui brille sur chacun */
function drawLanterns(b: LowPolyBuilder, gate: CourseGate, h: HeightAt) {
  for (const [x, y] of gatePosts(gate)) {
    const ground = z(h, x, y, gate.z) - 1;
    b.prism(v(x, y, ground), v(x, y, ground + 16), 1.1, 0.9, 5, POST);
    b.box(v(x, y, ground + 16), 3.6, 3.6, 4.4, 0, LANTERN);
    // (la lanterne brille : la nuit, dans la brume)
    const top = ground + 16;
    for (const [dx, dy] of [
      [-1.9, 0],
      [1.9, 0],
      [0, -1.9],
      [0, 1.9],
    ]) {
      b.tri(
        v(x + dx, y + dy, top + 0.4),
        v(x + dx, y + dy, top + 4),
        v(x + dy * 0.01, y + dx * 0.01, top + 2.2),
        LANTERN,
        true,
        true
      );
    }
    b.pyramid(v(x, y, top + 4.4), 4.4, 2.2, 0, POST);
  }
  groundLine(b, gate, h, LANTERN, 1.2);
}

/** Un anneau en l'air : un tore à facettes, rayé, qui brille, debout face à son cap */
function drawRing(b: LowPolyBuilder, ring: ThemeRing) {
  const [fx, fy] = forwardOf(ring.rotation);
  // (à droite du cap sur la carte : (-fy, fx))
  const rx = -fy;
  const ry = fx;
  const segments = 18;
  const sides = 4;
  const tube = 1.4;
  const at = (t: number, u: number): Vec => {
    const ct = Math.cos(t);
    const st = Math.sin(t);
    // (le point du cercle, puis le tube autour de lui : vers l'extérieur et le long du cap)
    const r = ring.r + Math.cos(u) * tube;
    const along = Math.sin(u) * tube;
    return v(
      ring.x + rx * ct * r + fx * along,
      ring.y + ry * ct * r + fy * along,
      ring.z + st * r
    );
  };
  for (let k = 0; k < segments; k++) {
    const t0 = (k / segments) * Math.PI * 2;
    const t1 = ((k + 1) / segments) * Math.PI * 2;
    const color = k % 3 === 0 ? WHITE : "#ff4fd8";
    for (let m = 0; m < sides; m++) {
      const u0 = (m / sides) * Math.PI * 2;
      const u1 = ((m + 1) / sides) * Math.PI * 2;
      b.tri(at(t0, u0), at(t1, u0), at(t1, u1), color, true, true);
      b.tri(at(t0, u0), at(t1, u1), at(t0, u1), color, true, true);
    }
  }
}

/** Un kart de pilote (le champion, le fuyard), tourné vers +y local, ~8 px de long */
export function pilotKart(b: LowPolyBuilder, body: string, helmet: string) {
  b.box([0, 0, 1.2], 4.6, 7.6, 1.6, 0, body);
  b.box([0, 3.2, 1.6], 4.2, 1.4, 1, 0, "#2a2a2a");
  b.box([0, -0.6, 2.8], 3, 3, 1.6, 0, "#3a3a44");
  // (le pilote : son corps, son casque)
  b.box([0, -0.4, 3.6], 2.2, 1.8, 1.8, 0, body);
  b.blob([0, -0.2, 5.4], 1.4, 1.4, helmet, 0.05);
  b.box([0, 0.9, 5.4], 1.6, 0.4, 0.7, 0, "#1a1a22");
  for (const [x, y] of [
    [-2.6, 2.4],
    [2.6, 2.4],
    [-2.6, -2.4],
    [2.6, -2.4],
  ]) {
    b.box([x, y, 0], 1.3, 2.3, 2.3, 0, "#1e1e1e");
  }
}

/** Un objet à ramasser : un œuf, une pousse, un coquillage, une bouteille, un éclat */
function lootModel(b: LowPolyBuilder, loot: ThemeLoot) {
  const [main, second] = LOOT_COLORS[loot];
  switch (loot) {
    case "egg":
      b.blob([0, 0, 3.2], 2.2, 3, main, 0.05, true);
      break;
    case "shoot":
      b.prism([0, 0, 0], [0, 0, 6], 1.4, 0.2, 6, main);
      b.prism([0, 0, 0], [0, 0, 2.5], 1.6, 1.3, 6, second);
      break;
    case "shell":
      b.blob([0, 0, 1.6], 2.8, 1.6, main, 0.15, true);
      b.blob([0, -1.4, 1.2], 1.2, 1, second, 0.1, true);
      break;
    case "bottle":
      b.prism([0, 0, 0.4], [0, 0, 4.4], 1.5, 1.5, 6, main);
      b.prism([0, 0, 4.4], [0, 0, 6.2], 0.6, 0.5, 6, main);
      b.box([0, 0, 2], 1.2, 1.7, 1.4, 0, second);
      break;
    case "crystal":
      b.prism([0, 0, 0], [0, 0, 3.5], 0.6, 1.8, 5, second);
      b.prism([0, 0, 3.5], [0, 0, 7.5], 1.8, 0.1, 5, main);
      break;
  }
}

/** Un relais : un pilier de pierre sur son socle, un cristal au sommet (s'il est ouvert) */
function relayStone(b: LowPolyBuilder) {
  b.box([0, 0, 0], 14, 14, 2.4, 0, STONE_DARK);
  b.prism([0, 0, 2.4], [0, 0, 20], 4.2, 3, 6, STONE);
  b.prism([0, 0, 20], [0, 0, 21.5], 4.6, 4.6, 6, STONE_DARK);
}

function relayCrystal(b: LowPolyBuilder) {
  b.prism([0, 0, 21.5], [0, 0, 26], 0.6, 2.4, 6, CRYSTAL);
  b.prism([0, 0, 26], [0, 0, 31], 2.4, 0.1, 6, CRYSTAL);
}

interface Placed {
  mesh: Mesh;
  x: number;
  y: number;
  /** Posé sur le relief chargé (sa hauteur prise) */
  placed: boolean;
  lift: number;
}

export class HubThemeCourses {
  readonly root = new Object3D();
  /** Les donneurs (un par défi), par id du défi */
  private readonly npcs = new Map<string, Placed>();
  /** Les relais, par zone : la pierre, le cristal */
  private readonly relays = new Map<
    CarnetRegionId,
    { stone: Placed; crystal: Placed }
  >();
  /** Les objets des collectes, par id du défi */
  private readonly loot = new Map<string, Placed[]>();
  /** Le rival (champion, fuyard), refait aux couleurs du défi lancé */
  private rival: Mesh | null = null;
  private rivalFor = "";
  /** Le front d'une fuite (ses sommets refaits à chaque image), par danger */
  private readonly fronts = new Map<ThemeHazard, Mesh>();
  private paths = new Map<string, RoutePath>();
  private frame = 0;

  constructor(
    parent: Object3D,
    private readonly material: MeshBasicMaterial,
    private readonly heightAt: HeightAt,
    private readonly loaded: (x: number, y: number) => boolean
  ) {
    for (const theme of allThemes()) {
      const entry = entryOf(theme);
      if (!entry) {
        continue;
      }
      const giver = entry.giver;
      const npc = this.model(
        (b) => {
          if (giver.pilot) {
            pilotKart(b, giver.colors[0], giver.colors[2]);
          } else {
            villagerModel(b, {
              tunic: giver.colors[0],
              tunicDark: giver.colors[1],
              hat: giver.colors[2],
              hatDark: giver.colors[1],
            });
          }
        },
        theme.npc.x,
        theme.npc.y,
        // (un villageois : son devant +y ; un kart : tourné vers le départ aussi)
        Math.PI + (theme.npc.rotation * Math.PI) / 180,
        giver.pilot ? 1 : NPC_SCALE
      );
      this.npcs.set(theme.id, npc);
      if (theme.items && entry.loot) {
        const loot = entry.loot;
        this.loot.set(
          theme.id,
          theme.items.map((item, i) => {
            const placed = this.model(
              (b) => lootModel(b, loot),
              item.x,
              item.y,
              i * 0.7,
              1,
              0.6
            );
            placed.mesh.visible = false;
            return placed;
          })
        );
      }
      if (theme.route) {
        this.paths.set(theme.id, new RoutePath(theme.route.path));
      }
    }
    for (const [region, zone] of Object.entries(THEME_COURSES) as [
      CarnetRegionId,
      { relay?: { x: number; y: number } },
    ][]) {
      const relay = zone.relay;
      if (relay) {
        this.relays.set(region, {
          stone: this.model(relayStone, relay.x, relay.y, 0, 1),
          crystal: this.model(relayCrystal, relay.x, relay.y, 0, 1),
        });
      }
    }
    // Les fronts : un par danger, cachés (préparés au chargement avec le reste)
    for (const hazard of Object.keys(FRONT_COLORS) as ThemeHazard[]) {
      const mesh = this.frontMesh(hazard);
      if (mesh) {
        this.fronts.set(hazard, mesh);
      }
    }
    // (le rival : un kart neutre, refait aux couleurs du défi à son départ)
    this.makeRival(WHITE, NAVY);
    parent.add(this.root);
  }

  /** Les objets à préparer avec les autres */
  get objects(): Object3D[] {
    return [this.root];
  }

  /** Leurs ombres au sol (hub-shadows.ts : setFixed) : les donneurs et la pierre des relais */
  shadowCasters(): FixedCaster[] {
    return [
      ...this.npcs.values(),
      ...[...this.relays.values()].map((relay) => relay.stone),
    ].map(({ mesh, x, y }) => ({
      geometry: mesh.geometry,
      x,
      y,
      rotation: mesh.rotation.z,
      scale: mesh.scale.x,
    }));
  }

  /** Un modèle (en unités du modèle, devant +y) posé sur l'île : son maillage */
  private model(
    draw: (b: LowPolyBuilder) => void,
    x: number,
    y: number,
    turn: number,
    scale: number,
    lift = 0
  ): Placed {
    const b = new LowPolyBuilder(() => 0, Math.round(x + y));
    b.albedo = true;
    draw(b);
    const mesh = b.mesh() ?? new Mesh();
    (mesh.material as MeshBasicMaterial).dispose?.();
    mesh.material = this.material;
    mesh.scale.setScalar(scale);
    mesh.rotation.z = turn;
    mesh.position.set(x, -y, 0);
    mesh.visible = false;
    this.root.add(mesh);
    return { mesh, x, y, placed: false, lift };
  }

  private makeRival(body: string, helmet: string) {
    const b = new LowPolyBuilder(() => 0, 11);
    b.albedo = true;
    pilotKart(b, body, helmet);
    const mesh = b.mesh();
    if (!mesh) {
      return;
    }
    (mesh.material as MeshBasicMaterial).dispose();
    mesh.material = this.material;
    mesh.visible = false;
    mesh.frustumCulled = false;
    if (this.rival) {
      this.rival.geometry.dispose();
      this.rival.removeFromParent();
    }
    this.rival = mesh;
    this.root.add(mesh);
  }

  /**
   * Le mur d'un front : FRONT.columns colonnes côte à côte, leur face avant en deux
   * étages (le pied sombre, le corps en deux tons alternés) et leur dessus (la crête) ;
   * ses sommets refaits à chaque image (`placeFront`)
   */
  private frontMesh(hazard: ThemeHazard): Mesh | null {
    const { foot, body, crest, bright } = FRONT_COLORS[hazard];
    const b = new LowPolyBuilder(() => 0, 5);
    b.albedo = true;
    for (let k = 0; k < FRONT.columns - 1; k++) {
      // (le pied, le corps, le dessus : 6 triangles, les mêmes chaque image)
      const p: Vec = [k, 0, 0];
      const q: Vec = [k + 1, 0, 0];
      const pm: Vec = [k, 0, 0.5];
      const qm: Vec = [k + 1, 0, 0.5];
      const pt: Vec = [k, 0, 1];
      const qt: Vec = [k + 1, 0, 1];
      const pb: Vec = [k, -1, 1];
      const qb: Vec = [k + 1, -1, 1];
      const tone = body[k % 2];
      b.tri(p, q, qm, foot, true, false);
      b.tri(p, qm, pm, foot, true, false);
      b.tri(pm, qm, qt, tone, true, bright);
      b.tri(pm, qt, pt, tone, true, bright);
      b.tri(pt, qt, qb, crest, true, bright);
      b.tri(pt, qb, pb, crest, true, bright);
    }
    const mesh = b.mesh();
    if (!mesh) {
      return null;
    }
    (mesh.material as MeshBasicMaterial).dispose();
    mesh.material = this.material;
    mesh.visible = false;
    mesh.frustumCulled = false;
    this.root.add(mesh);
    return mesh;
  }

  /**
   * Le front à `s` px le long du tracé : son mur en travers, sur le relief, à la forme
   * de son danger — l'avalanche en bourrelets qui roulent (le milieu bombé en avant),
   * la coulée en crêtes déchiquetées qui palpitent, la marée en vague dont la crête
   * se recourbe vers l'avant
   */
  private placeFront(
    mesh: Mesh,
    path: RoutePath,
    s: number,
    now: number,
    hazard: ThemeHazard
  ) {
    const at = path.at(s);
    const [fx, fy] = forwardOf(at.rotation);
    const rx = -fy;
    const ry = fx;
    const position = mesh.geometry.getAttribute("position") as BufferAttribute;
    const array = position.array as Float32Array;
    const columns = FRONT.columns;
    // (chaque colonne : son point, sa hauteur au sol, sa forme ; `level` : 0 le pied,
    // 0,5 le milieu, 1 la crête ; `back` : l'arrière du dessus)
    const point = (k: number, level: number, back: boolean): Vec => {
      const offset = (k / (columns - 1) - 0.5) * 2 * FRONT.half;
      let height = FRONT.height;
      let ahead = Math.sin(k * 2.3) * 10 + (back ? -14 : 0);
      switch (hazard) {
        case "avalanche": {
          // (des bourrelets de neige qui roulent, le milieu bombé)
          height *= 0.8 + 0.35 * Math.abs(Math.sin(k * 1.3 + now / 380));
          if (level === 0.5) {
            ahead += 6;
          }
          break;
        }
        case "lava": {
          // (des crêtes déchiquetées, qui palpitent)
          height *=
            0.55 +
            0.45 * Math.abs(Math.sin(k * 2.7)) +
            0.08 * Math.sin(now / 140 + k);
          break;
        }
        case "tide": {
          // (une vague : sa crête recourbée vers l'avant, l'écume derrière)
          height *= 1 + 0.12 * Math.sin(now / 300 + k * 0.9);
          if (level === 1) {
            ahead += back ? -4 : 9;
          }
          break;
        }
      }
      const x = at.x + rx * offset + fx * ahead;
      const y = at.y + ry * offset + fy * ahead;
      const ground = this.heightAt(x, y);
      const wave = level === 1 ? Math.sin(now / 260 + k * 1.7) * 2.5 : 0;
      return v(x, y, ground - 2 + level * height + wave);
    };
    let i = 0;
    const put = (p: Vec) => {
      array[i++] = p[0];
      array[i++] = p[1];
      array[i++] = p[2];
    };
    for (let k = 0; k < columns - 1; k++) {
      const p = point(k, 0, false);
      const q = point(k + 1, 0, false);
      const pm = point(k, 0.5, false);
      const qm = point(k + 1, 0.5, false);
      const pt = point(k, 1, false);
      const qt = point(k + 1, 1, false);
      const pb = point(k, 1, true);
      const qb = point(k + 1, 1, true);
      for (const corner of [p, q, qm, p, qm, pm, pm, qm, qt, pm, qt, pt]) {
        put(corner);
      }
      for (const corner of [pt, qt, qb, pt, qb, pb]) {
        put(corner);
      }
    }
    position.needsUpdate = true;
  }

  /**
   * Une image : les donneurs et relais près du kart (posés sur le relief une fois
   * chargé ; un donneur caché pendant son propre défi, le champion devient le rival),
   * les cristaux des relais ouverts, et pendant un défi : le rival, le front, les objets
   */
  update(
    now: number,
    kartX: number,
    kartY: number,
    marks: {
      challenge: Pick<Challenge, "id" | "theme">;
      theme: ThemeState | null;
    } | null,
    openRelays: ReadonlySet<string>
  ) {
    const check = this.frame++ % 20 === 0;
    const running = marks?.theme ? courseIdOf(marks.challenge) : null;
    const show = (placed: Placed, on: boolean) => {
      const near = on && Math.hypot(placed.x - kartX, placed.y - kartY) < SEEN;
      if (near && !placed.placed && check && this.loaded(placed.x, placed.y)) {
        placed.mesh.position.z =
          this.heightAt(placed.x, placed.y) + placed.lift;
        placed.placed = true;
      }
      placed.mesh.visible = near && placed.placed;
    };
    for (const [id, npc] of this.npcs) {
      show(npc, id !== running || !isRacer(id));
    }
    for (const [region, relay] of this.relays) {
      show(relay.stone, true);
      show(relay.crystal, openRelays.has(region));
    }
    // Les objets de la collecte lancée (ceux pris cachés), une rotation lente
    for (const [id, items] of this.loot) {
      const on = id === running;
      const taken = on ? marks!.theme!.taken : [];
      items.forEach((item, i) => {
        show(item, on && !taken.includes(i));
        if (item.mesh.visible) {
          item.mesh.rotation.z = now / 700 + i;
          item.mesh.position.z =
            this.heightAt(item.x, item.y) +
            item.lift +
            Math.sin(now / 300 + i) * 0.8;
        }
      });
    }
    // Le rival
    const theme = marks?.theme ?? null;
    const rival = this.rival;
    if (rival) {
      const pose = theme?.rival ?? null;
      if (pose && running && this.rivalFor !== running) {
        this.rivalFor = running;
        const course = allThemes().find((t) => t.id === running);
        // (le lièvre du Tapis volant n'est d'aucun défi : blanc et marine)
        const entry = course ? entryOf(course) : null;
        const colors =
          entry?.family === "chase"
            ? (["#3a3a44", "#c03030"] as const)
            : ([
                entry?.giver.colors[0] ?? WHITE,
                entry?.giver.colors[2] ?? NAVY,
              ] as const);
        this.makeRival(colors[0], colors[1]);
      }
      const shown = this.rival!;
      shown.visible = !!pose;
      if (pose) {
        shown.position.set(
          pose.x,
          -pose.y,
          this.heightAt(pose.x, pose.y) + 0.4
        );
        shown.rotation.z = (pose.rotation * Math.PI) / 180 + Math.PI;
      }
      if (!running) {
        this.rivalFor = "";
      }
    }
    // Le front d'une fuite
    for (const [hazard, mesh] of this.fronts) {
      const course = running
        ? allThemes().find((t) => t.id === running)
        : undefined;
      const on =
        !!theme &&
        theme.front !== null &&
        !!course &&
        entryOf(course)?.hazard === hazard;
      mesh.visible = on;
      if (on) {
        const path = this.paths.get(running!);
        if (path) {
          this.placeFront(mesh, path, Math.max(0, theme!.front!), now, hazard);
        }
      }
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.root.traverse((object) => {
      if (object instanceof Mesh) {
        object.geometry.dispose();
      }
    });
  }
}

/** L'entrée de la table d'un parcours (son donneur, son danger, son objet) */
export function entryOf(theme: ThemeCourse): ThemeEntry | undefined {
  const region = theme.id.slice(theme.family.length + 1) as CarnetRegionId;
  return THEME_TABLE[region]?.find((e) => e.family === theme.family);
}

/** Un défi dont le donneur roule (le champion d'un duel) : caché pendant son défi */
function isRacer(id: string): boolean {
  return id.startsWith("duel-");
}

/** Le haut de la tête d'un donneur (px au-dessus du sol : sa bulle) */
export function npcHead(entry: ThemeEntry): number {
  return entry.giver.pilot ? 6.5 : VILLAGER.top * NPC_SCALE;
}

/**
 * Les donneurs des défis thématiques comme personnages qui parlent (hub-talk.ts) : leur
 * bulle quand le kart approche, leurs répliques en français et en anglais
 */
export function themeNpcs(): IslandNpc[] {
  return allThemes().flatMap((theme) => {
    const entry = entryOf(theme);
    if (!entry) {
      return [];
    }
    const [fx, fy] = forwardOf(theme.start.rotation);
    return [
      {
        id: theme.id,
        name: entry.giver.name,
        nameEn: entry.giver.nameEn,
        x: theme.npc.x,
        y: theme.npc.y,
        head: npcHead(entry),
        view: [theme.start.x - fx * 30, theme.start.y - fy * 30],
        lines: entry.giver.lines,
        linesEn: entry.giver.linesEn,
      },
    ];
  });
}
