import {
  BufferAttribute,
  BufferGeometry,
  Color,
  InstancedBufferAttribute,
  IUniform,
  InstancedBufferGeometry,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Vector4,
} from "three";
import type { Island, IslandProp } from "./island";
import { hubNodes } from "./hub-node-materials";
import type { HubUniformsMaterial } from "./hub-node-materials";
import { propGround } from "./hub-tunnels";

/*
 * Les ombres au sol des décors (chantier « ombres », 2026-12-21 ; étude :
 * docs/nuit/ombres/etude.md). Une tache sombre et douce sous chaque arbre, rocher,
 * bâtiment proche, sa taille et sa forme d'après la boîte de son modèle (sa variante :
 * les pièces que l'exemplaire montre, hubPart), posée à plat sur le relief (le plan
 * du sol sous elle) :
 * - « contact » : sous l'objet, ronde (un arbre, un rocher) ou en rectangle aux coins
 *   arrondis (un bâtiment) ;
 * - « soleil » : la même, allongée à l'opposé du soleil selon la hauteur de l'objet
 *   (sa masse, du bas de son feuillage à son sommet) et l'élévation du soleil, la lune
 *   la nuit, plus pâle ; s'efface sous un ciel couvert.
 *
 * Un seul maillage, un seul dessin : un quad par ombre (deux triangles), instancié
 * (InstancedBufferGeometry : trois vec4 par ombre), un seul matériau transparent
 * (hub/tsl/hub-shadows.tsl.ts) dont la forme, l'allongement, l'opacité, la teinte et
 * l'effacement au loin sont des uniformes : changer de niveau, d'heure, de style ne
 * compile rien. Le maillage est préparé avec la scène au chargement, même coupé
 * (compileWith) : l'allumer en jeu ne compile rien non plus.
 *
 * Les ombres sont calculées par carreau de TILE px (les décors d'une région rangés
 * une fois par carreau), une fois, à la première fois qu'un carreau entre dans la
 * portée ; replacées quand le kart a bougé de REPLACE px (une copie des carreaux
 * proches dans le tampon, filtrée par la distance).
 *
 * Pas d'ombre : les animaux (déplacés par leur vertex shader : leur ombre ne les
 * suivrait pas), les pièces en pente (routes, ponts), les choses plates (hauteur sous
 * FLAT de leur largeur), trop basses (MIN_HEIGHT px), trop grandes (MAX_FOOT px), et
 * celles de NO_SHADOW (eau, brume, tunnels, rampes...).
 *
 * Les objets fixes posés hors des décors de l'île (les donneurs des défis, les relais,
 * la guérite et l'instructrice de l'école des armes : setFixed) ont la même tache,
 * d'après la boîte de leur maillage. Pas d'ombre aux choses qui bougent (le Gardien du
 * prélude, les boss, les cibles des stands, les karts) : elle ne les suivrait pas.
 */

/** Les niveaux du réglage (le « Profil » choisi par le profil de l'île) */
export type ShadowLevel = "off" | "contact" | "sun";
export type ShadowSetting = ShadowLevel | "profile";
export const SHADOW_LEVELS: readonly ShadowLevel[] = ["off", "contact", "sun"];

/** Le niveau d'ombres cette partie : le réglage, ou celui du profil */
export function shadowLevel(
  setting: ShadowSetting,
  profile: ShadowLevel
): ShadowLevel {
  return setting === "profile" ? profile : setting;
}

/** Les types sans ombre (en plus des règles de forme) */
export const NO_SHADOW: ReadonlySet<string> = new Set([
  // (l'eau, la brume, la poussière, ce qui flotte ou vole)
  "waterfall",
  "plungefall",
  "lavafall",
  "foam",
  "mist",
  "helmist",
  "dustdevil",
  "wisps",
  "birds",
  "butterflies",
  "fish",
  "crabs",
  "lilypads",
  "reeds",
  "reed",
  "glowreed",
  "grass",
  "flowers",
  "croprow",
  "pebbles",
  "potager",
  // (les ouvrages où l'on roule, dessus ou dedans)
  "bridgestone",
  "bridgewood",
  "bridgedeck",
  "pier",
  "breakwater",
  "tunnel",
  "tunnelsection",
  "harbourtunnel",
  "culvert",
  "cliffgallery",
  "jumpramp",
  "landramp",
  "launchramp",
  "frostrun",
  "frostvault",
  "gallery",
  "parapet",
  // (la vapeur, les panneaux de bord de route, les montagnes entières)
  "gorgesteam",
  "frostpeak",
  "signpost",
  "hintstele",
  // (la Mine de cristaux : les dalles de son plafond, hautes de toute la caverne,
  // allongeaient au soleil une tache dans le ciel au-dessus de la butte ; sous terre,
  // pas de soleil)
  "mineprop",
]);

/** Une ombre plus basse que ceci (px, à l'échelle) : aucune */
export const MIN_HEIGHT = 2;
/** Plate : sa hauteur sous cette part de sa plus grande largeur */
export const FLAT = 0.2;
/** Plus large que ceci (px, à l'échelle) : aucune (une tache sous un village entier) */
export const MAX_FOOT = 240;
/**
 * La tache déborde de la boîte (son bord doux au-delà des murs, du feuillage) : de
 * cette part, et de MARGIN px (un bâtiment : sa tache visible autour de ses murs)
 */
export const SPREAD = 1.15;
export const MARGIN = 2;
export const MARGIN_BOX = 5;
/** Hauteur où commence la masse : la 1re hauteur où le modèle s'étend à cette part */
export const MASS_REACH = 0.6;
/** Un bâtiment (des sommets dans les coins de sa boîte, bas) : un rectangle arrondi */
export const CORNER_REACH = 0.85;
/** px : la tache levée sur le sol (au-dessus des routes, qui s'en lèvent de ~1,7) */
export const LIFT = 0.6;
/** Pente du plan sous une tache, au plus */
export const MAX_SLOPE = 1.5;
/** Les carreaux (px) des décors rangés, des ombres calculées une fois chacun */
export const TILE = 256;
/** Les ombres replacées quand le kart a bougé de tant (px) ; posées tant au-delà */
export const REPLACE = 160;
/** Allongement au soleil (px par px de hauteur), au plus (soleil bas) */
export const MAX_STRETCH = 2.4;
/** Opacité des taches : contact, soleil ; la part gardée la nuit (lune) */
export const CONTACT_ALPHA = 0.85;
export const SUN_ALPHA = 0.9;
export const MOON_SHARE = 0.35;
export const CONTACT_NIGHT_SHARE = 0.55;
/** Instances au départ (le tampon grandit par 2, sans rien compiler) */
const FIRST_CAPACITY = 2048;

/**
 * La boîte d'ombre d'un modèle (unités du modèle, pied en 0) : son centre (cx, cy),
 * ses demi-largeurs (hx, hy), sa masse de mb à mt en hauteur, en coins (1 : un
 * bâtiment) ou ronde (0)
 */
export interface ShadowBox {
  cx: number;
  cy: number;
  hx: number;
  hy: number;
  mb: number;
  mt: number;
  corner: number;
}

/**
 * La boîte d'ombre de la variante `hue` d'un modèle : ses sommets montrés (hubPart :
 * masque, bit voulu — comme PART_VERTEX), null s'il est plat ou vide
 */
export function shadowBox(
  geometry: BufferGeometry,
  hue: number
): ShadowBox | null {
  const position = geometry.getAttribute("position");
  if (!position) {
    return null;
  }
  const part = geometry.getAttribute("hubPart");
  const shown = (i: number): boolean => {
    if (!part) {
      return true;
    }
    const mask = part.getX(i);
    const wanted = part.getY(i);
    const bit = mask > 0.5 ? Math.floor(hue / mask + 0.01) % 2 : wanted;
    return Math.abs(bit - wanted) < 0.5;
  };
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  let top = -Infinity;
  for (let i = 0; i < position.count; i++) {
    if (!shown(i)) {
      continue;
    }
    const x = position.getX(i);
    const y = position.getY(i);
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
    top = Math.max(top, position.getZ(i));
  }
  if (!(top > 0) || x1 <= x0 || y1 <= y0) {
    return null;
  }
  const hx = (x1 - x0) / 2;
  const hy = (y1 - y0) / 2;
  if (top < FLAT * 2 * Math.max(hx, hy)) {
    return null;
  }
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  // (la masse : d'où le modèle s'étend — le feuillage d'un arbre, pas son tronc)
  let mb = top;
  let corner = 0;
  for (let i = 0; i < position.count; i++) {
    if (!shown(i)) {
      continue;
    }
    const dx = Math.abs(position.getX(i) - cx) / hx;
    const dy = Math.abs(position.getY(i) - cy) / hy;
    const z = position.getZ(i);
    if (Math.max(dx, dy) >= MASS_REACH) {
      mb = Math.min(mb, z);
    }
    if (dx >= CORNER_REACH && dy >= CORNER_REACH && z < top * 0.6) {
      corner = 1;
    }
  }
  return { cx, cy, hx, hy, mb: Math.max(0, mb), mt: top, corner };
}

/** D'où HubShadows tient les modèles des décors (HubProps.shadowSource) */
export interface ShadowSource {
  /**
   * Le modèle d'un décor proche (sa variante), la distance où il est dessiné (au
   * carré, px), s'il bouge dans son shader (un animal) ou suit une route (en pente) ;
   * null : pas de modèle
   */
  shadowSource(
    type: number,
    hue: number
  ): {
    geometry: BufferGeometry;
    range2: number;
    moving: boolean;
    sloped: boolean;
  } | null;
}

/** Les uniformes du matériau des ombres (hub/tsl/hub-shadows.tsl.ts) */
export interface ShadowUniforms extends Record<string, IUniform> {
  /** x, y : la direction de l'ombre (monde, unitaire) ; z : l'allongement ; w : l'opacité */
  uShadowSun: { value: Vector4 };
  /** La couleur des taches (rgb) */
  uShadowColor: { value: Color };
  /** x, y : le kart (monde) ; z, w : l'effacement de z à w px */
  uShadowFade: { value: Vector4 };
}

/**
 * Nombres par ombre : pied (x, y, z ; ses coins : 0 ronde, 1 un bâtiment), axes (ax,
 * ay, bx, by), forme (mb, mt, pente x, pente y), la portée de son type (px, au carré)
 */
const STRIDE = 13;

/**
 * Un objet fixe hors des décors (setFixed) : son maillage (unités du modèle, pied en
 * 0, devant tourné de `rotation` autour de z), son pied (px de la carte), sa taille
 */
export interface FixedCaster {
  geometry: BufferGeometry;
  x: number;
  y: number;
  rotation: number;
  scale: number;
}

/** Les ombres d'un carreau, calculées une fois */
interface ShadowTile {
  data: Float32Array;
  count: number;
}

/**
 * La teinte d'ombre (le sol multiplié par elle au cœur de la tache) : sans style, un
 * gris à peine bleu ; avec, la teinte des ombres du style (uStyle.xyz) assombrie
 */
const SHADOW_PLAIN = new Color(0.2, 0.21, 0.25);
const SHADOW_STYLED = 0.22;

/**
 * La lumière des ombres cette image (pure, testée) : la direction de l'ombre (à
 * l'opposé de l'astre), l'allongement, l'opacité. `sun` / `moon` : les directions
 * vers les astres (monde, z en haut), `sunLight` : la force du soleil (0..1, sa
 * couleur rapportée au plein jour : un ciel couvert la baisse)
 */
export function shadowLight(
  level: ShadowLevel,
  sun: { x: number; y: number; z: number },
  moon: { x: number; y: number; z: number },
  sunLight: number,
  out: Vector4
): Vector4 {
  if (level === "off") {
    return out.set(1, 0, 0, 0);
  }
  const day = smooth(-0.02, 0.18, sun.z);
  const light = Math.max(0, Math.min(1, sunLight));
  if (level === "contact") {
    return out.set(
      1,
      0,
      0,
      CONTACT_ALPHA *
        (CONTACT_NIGHT_SHARE + (1 - CONTACT_NIGHT_SHARE) * day * light)
    );
  }
  const astre = sun.z > 0.02 || moon.z <= 0.02 ? sun : moon;
  const share =
    astre === sun ? day * light : MOON_SHARE * smooth(0.02, 0.2, moon.z);
  const flat = Math.hypot(astre.x, astre.y);
  const up = Math.max(astre.z, 1e-3);
  const stretch = Math.min(MAX_STRETCH, flat / up);
  const dx = flat > 1e-4 ? -astre.x / flat : 1;
  const dy = flat > 1e-4 ? -astre.y / flat : 0;
  // (le soleil au ras de l'horizon : la tache longue s'efface, pas d'ombre sans fin)
  return out.set(dx, dy, stretch, SUN_ALPHA * share);
}

function smooth(a: number, b: number, v: number): number {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Les ombres au sol des décors proches du kart */
export class HubShadows {
  readonly mesh: Mesh;
  readonly uniforms: ShadowUniforms;
  private readonly geometry: InstancedBufferGeometry;
  private capacity = FIRST_CAPACITY;
  private foot!: InstancedBufferAttribute;
  private axes!: InstancedBufferAttribute;
  private shape!: InstancedBufferAttribute;
  /** Les boîtes par type et variante (null : pas d'ombre) */
  private readonly boxes = new Map<number, ShadowBox | null>();
  private readonly sources = new Map<
    number,
    ReturnType<ShadowSource["shadowSource"]>
  >();
  /** Les décors des régions rangés par carreau (indices dans region.props) */
  private readonly buckets = new WeakMap<object, Map<number, number[]>>();
  private readonly tiles = new Map<number, ShadowTile>();
  private placedAt: [number, number] | null = null;
  /** Les objets fixes hors des décors, leur ombre (calculée une fois son sol chargé) */
  private fixed: readonly FixedCaster[] = [];
  private readonly fixedShadows = new Map<number, Float32Array | null>();
  /** Le niveau (off : rien de dessiné, rien de placé) */
  private level: ShadowLevel = "off";
  /** Ombres placées (le dernier placement) */
  count = 0;

  constructor(
    private readonly island: Island,
    parent: Object3D,
    private readonly source: ShadowSource,
    /** Les ombres dans cette distance du kart (px), effacées sur la fin */
    readonly range = 700
  ) {
    const quad = new InstancedBufferGeometry();
    quad.setAttribute(
      "position",
      new BufferAttribute(
        new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]),
        3
      )
    );
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    this.geometry = quad;
    this.allocate(this.capacity);
    quad.instanceCount = 0;
    this.uniforms = {
      uShadowSun: { value: new Vector4(1, 0, 0, 0) },
      uShadowColor: { value: SHADOW_PLAIN.clone() },
      uShadowFade: { value: new Vector4(0, 0, range * 0.75, range) },
    };
    const material =
      hubNodes()?.shadows(this.uniforms) ??
      (new MeshBasicMaterial({
        visible: false,
      }) as unknown as HubUniformsMaterial);
    this.mesh = new Mesh(quad, material);
    this.mesh.name = "hub-shadows";
    this.mesh.frustumCulled = false;
    // (après le sol et les routes, avant l'eau et les autres calques transparents)
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }

  private allocate(capacity: number) {
    this.capacity = capacity;
    this.foot = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.axes = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.shape = new InstancedBufferAttribute(
      new Float32Array(capacity * 4),
      4
    );
    this.geometry.setAttribute("shadowFoot", this.foot);
    this.geometry.setAttribute("shadowAxes", this.axes);
    this.geometry.setAttribute("shadowShape", this.shape);
  }

  /**
   * Chaque image : le niveau, le kart (carte), la lumière de l'heure (directions vers
   * le soleil et la lune, la force du soleil 0..1), la teinte des ombres du style
   * (null : sans style)
   */
  tick(
    level: ShadowLevel,
    x: number,
    y: number,
    sun: { x: number; y: number; z: number },
    moon: { x: number; y: number; z: number },
    sunLight: number,
    styleTint: { x: number; y: number; z: number } | null
  ) {
    if (level !== this.level) {
      this.level = level;
      // (coupé : plus rien de tenu à jour ; rallumé : replacées)
      this.placedAt = null;
    }
    const u = this.uniforms;
    shadowLight(level, sun, moon, sunLight, u.uShadowSun.value);
    if (styleTint) {
      u.uShadowColor.value.setRGB(
        styleTint.x * SHADOW_STYLED,
        styleTint.y * SHADOW_STYLED,
        styleTint.z * SHADOW_STYLED
      );
    } else {
      u.uShadowColor.value.copy(SHADOW_PLAIN);
    }
    u.uShadowFade.value.set(x, -y, this.range * 0.75, this.range);
    if (level === "off" || u.uShadowSun.value.w <= 0.001) {
      this.mesh.visible = false;
      return;
    }
    this.update(x, y);
    this.mesh.visible = this.count > 0;
  }

  /** Les ombres replacées autour du kart s'il a assez bougé (ou `force`) */
  update(x: number, y: number, force = false) {
    if (
      !force &&
      this.placedAt &&
      Math.hypot(x - this.placedAt[0], y - this.placedAt[1]) < REPLACE
    ) {
      return;
    }
    const reach = this.range + REPLACE;
    const reach2 = reach * reach;
    let complete = true;
    let count = 0;
    const t0 = Math.floor((x - reach) / TILE);
    const t1 = Math.floor((x + reach) / TILE);
    const s0 = Math.floor((y - reach) / TILE);
    const s1 = Math.floor((y + reach) / TILE);
    for (let ty = s0; ty <= s1; ty++) {
      for (let tx = t0; tx <= t1; tx++) {
        const tile = this.tile(tx, ty);
        if (!tile) {
          complete = false;
          continue;
        }
        const data = tile.data;
        for (let k = 0; k < tile.count; k++) {
          const o = k * STRIDE;
          const dx = data[o] - x;
          // (le pied en y monde : -y carte)
          const dy = -data[o + 1] - y;
          const d2 = dx * dx + dy * dy;
          if (d2 > reach2 || d2 > data[o + 12]) {
            continue;
          }
          if (count >= this.capacity) {
            this.allocate(this.capacity * 2);
            this.placedAt = null;
            this.update(x, y, true);
            return;
          }
          this.copy(data, o, count);
          count++;
        }
      }
    }
    // (les objets fixes hors des décors : leur ombre une fois leur sol chargé)
    for (let k = 0; k < this.fixed.length; k++) {
      const caster = this.fixed[k];
      const dx = caster.x - x;
      const dy = caster.y - y;
      if (dx * dx + dy * dy > reach2) {
        continue;
      }
      const data = this.fixedShadow(k);
      if (data === undefined) {
        complete = false;
        continue;
      }
      if (!data) {
        continue;
      }
      if (count >= this.capacity) {
        this.allocate(this.capacity * 2);
        this.placedAt = null;
        this.update(x, y, true);
        return;
      }
      this.copy(data, 0, count);
      count++;
    }
    this.count = count;
    this.geometry.instanceCount = count;
    for (const attribute of [this.foot, this.axes, this.shape]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, Math.max(1, count) * 4);
      attribute.needsUpdate = true;
    }
    // (une région pas encore chargée : replacées dès la prochaine image)
    this.placedAt = complete ? [x, y] : null;
  }

  /** Une ombre (13 nombres à `o` dans `data`) copiée dans le tampon, à l'instance `n` */
  private copy(data: Float32Array, o: number, n: number) {
    const f = this.foot.array as Float32Array;
    const a = this.axes.array as Float32Array;
    const s = this.shape.array as Float32Array;
    const i = n * 4;
    f[i] = data[o];
    f[i + 1] = data[o + 1];
    f[i + 2] = data[o + 2];
    f[i + 3] = data[o + 3];
    a[i] = data[o + 4];
    a[i + 1] = data[o + 5];
    a[i + 2] = data[o + 6];
    a[i + 3] = data[o + 7];
    s[i] = data[o + 8];
    s[i + 1] = data[o + 9];
    s[i + 2] = data[o + 10];
    s[i + 3] = data[o + 11];
  }

  /**
   * Les objets fixes hors des décors (les donneurs, les relais, la guérite de l'école :
   * hub-challenge-courses.ts) : leur ombre comme celle d'un décor
   */
  setFixed(casters: readonly FixedCaster[]) {
    this.fixed = casters;
    this.fixedShadows.clear();
    this.placedAt = null;
  }

  /**
   * L'ombre du k-ième objet fixe (calculée une fois) ; null : il n'en a pas ;
   * undefined : son sol pas encore chargé
   */
  private fixedShadow(k: number): Float32Array | null | undefined {
    if (this.fixedShadows.has(k)) {
      return this.fixedShadows.get(k);
    }
    const caster = this.fixed[k];
    const island = this.island;
    const size = island.info.region * island.info.cell;
    const rx = Math.floor(caster.x / size);
    const ry = Math.floor(caster.y / size);
    if (!island.region(rx, ry)) {
      void island.ensureRegion(rx, ry);
      return undefined;
    }
    const box = shadowBox(caster.geometry, 0);
    let data: Float32Array | null = new Float32Array(STRIDE);
    if (
      !box ||
      !this.writeBox(
        box,
        this.range * this.range,
        caster.x,
        caster.y,
        caster.rotation,
        caster.scale,
        island.heightAt(caster.x, caster.y),
        data,
        0
      )
    ) {
      data = null;
    }
    this.fixedShadows.set(k, data);
    return data;
  }

  /** Les ombres d'un carreau (calculées la 1re fois) ; null : sa région pas chargée */
  private tile(tx: number, ty: number): ShadowTile | null {
    const key = ty * 65_536 + tx;
    const known = this.tiles.get(key);
    if (known) {
      return known;
    }
    const island = this.island;
    const size = island.info.region * island.info.cell;
    const x = tx * TILE;
    const y = ty * TILE;
    if (x < 0 || y < 0 || x >= island.width || y >= island.height) {
      const empty = { data: new Float32Array(0), count: 0 };
      this.tiles.set(key, empty);
      return empty;
    }
    const rx = Math.floor(x / size);
    const ry = Math.floor(y / size);
    const region = island.region(rx, ry);
    if (!region) {
      void island.ensureRegion(rx, ry);
      return null;
    }
    let buckets = this.buckets.get(region);
    if (!buckets) {
      buckets = new Map();
      region.props.forEach((prop, index) => {
        const k =
          Math.floor(prop.y / TILE) * 65_536 + Math.floor(prop.x / TILE);
        const list = buckets!.get(k);
        if (list) {
          list.push(index);
        } else {
          buckets!.set(k, [index]);
        }
      });
      this.buckets.set(region, buckets);
    }
    const indices = buckets.get(key) ?? [];
    const data = new Float32Array(indices.length * STRIDE);
    let count = 0;
    for (const index of indices) {
      if (this.write(region.props[index], data, count * STRIDE)) {
        count++;
      }
    }
    const tile = { data, count };
    this.tiles.set(key, tile);
    return tile;
  }

  /** La boîte d'ombre d'un décor (son type, sa variante), null : aucune */
  private boxOf(prop: IslandProp) {
    const hue = prop.hue ?? 0;
    const key = prop.type * 1_048_576 + (hue & 0xf_ff_ff);
    let source = this.sources.get(key);
    if (source === undefined) {
      const name = this.island.info.propTypes[prop.type];
      source = NO_SHADOW.has(name)
        ? null
        : this.source.shadowSource(prop.type, hue);
      if (source && (source.moving || source.sloped)) {
        source = null;
      }
      this.sources.set(key, source);
      this.boxes.set(key, source ? shadowBox(source.geometry, hue) : null);
    }
    const box = this.boxes.get(key);
    return box && source ? { box, range2: source.range2 } : null;
  }

  /** L'ombre d'un décor écrite à `o` dans `data` ; false : il n'en a pas */
  private write(prop: IslandProp, data: Float32Array, o: number): boolean {
    const found = this.boxOf(prop);
    if (!found) {
      return false;
    }
    return this.writeBox(
      found.box,
      found.range2,
      prop.x,
      prop.y,
      prop.rotation,
      prop.scale,
      propGround(this.island, prop),
      data,
      o
    );
  }

  /**
   * L'ombre d'une boîte posée en (px, py) (carte), tournée de `rotation`, à la taille
   * `scale`, son pied à la hauteur `foot`, écrite à `o` dans `data` ; false : aucune
   */
  private writeBox(
    box: ShadowBox,
    range2: number,
    px: number,
    py: number,
    rotation: number,
    scale: number,
    foot: number,
    data: Float32Array,
    o: number
  ): boolean {
    if (
      box.mt * scale < MIN_HEIGHT ||
      2 * Math.max(box.hx, box.hy) * scale > MAX_FOOT
    ) {
      return false;
    }
    // (monde : x, -y carte ; tourné de prop.rotation autour de z, comme PropPlacer)
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);
    const cx = px + (box.cx * cos - box.cy * sin) * scale;
    const cyWorld = -py + (box.cx * sin + box.cy * cos) * scale;
    // (une petite chose : sa marge à sa taille, pas une tache deux fois plus large)
    const margin = Math.min(
      box.corner ? MARGIN_BOX : MARGIN,
      0.6 * Math.min(box.hx, box.hy) * scale + 0.5
    );
    const hx = box.hx * scale * SPREAD + margin;
    const hy = box.hy * scale * SPREAD + margin;
    const ax = cos * hx;
    const ay = sin * hx;
    const bx = -sin * hy;
    const by = cos * hy;
    const island = this.island;
    const height = (wx: number, wy: number) => island.heightAt(wx, -wy);
    const z = height(cx, cyWorld);
    let gx = 0;
    let gy = 0;
    // (sous un tunnel, une grotte : le sol du décor, à plat)
    if (
      Math.abs(z - island.heightAt(px, py)) < 4 &&
      Math.abs(foot - island.heightAt(px, py)) < 1
    ) {
      const da =
        (height(cx + ax, cyWorld + ay) - height(cx - ax, cyWorld - ay)) / 2;
      const db =
        (height(cx + bx, cyWorld + by) - height(cx - bx, cyWorld - by)) / 2;
      gx = (da * ax) / (hx * hx) + (db * bx) / (hy * hy);
      gy = (da * ay) / (hx * hx) + (db * by) / (hy * hy);
      const g = Math.hypot(gx, gy);
      if (g > MAX_SLOPE) {
        gx *= MAX_SLOPE / g;
        gy *= MAX_SLOPE / g;
      }
    }
    data[o] = cx;
    data[o + 1] = cyWorld;
    data[o + 2] = (Math.abs(foot - z) < 4 ? z : foot) + LIFT;
    data[o + 3] = box.corner;
    data[o + 4] = ax;
    data[o + 5] = ay;
    data[o + 6] = bx;
    data[o + 7] = by;
    data[o + 8] = box.mb * scale;
    data[o + 9] = box.mt * scale;
    data[o + 10] = gx;
    data[o + 11] = gy;
    data[o + 12] = range2;
    return true;
  }

  /** L'état des ombres (hubDebug.shadows) : placées, dessinées, la lumière */
  describe(): string {
    const sun = this.uniforms.uShadowSun.value;
    const f = this.foot.array;
    return (
      `${this.count} placées, ${this.mesh.visible ? "dessinées" : "cachées"} ; ` +
      `direction ${sun.x.toFixed(2)}, ${sun.y.toFixed(2)}, allongement ` +
      `${sun.z.toFixed(2)}, opacité ${sun.w.toFixed(2)} ; 1re : ` +
      `${f[0]?.toFixed(0)}, ${f[1]?.toFixed(0)}, ${f[2]?.toFixed(1)} ; ` +
      `matériau ${(this.mesh.material as { name?: string }).name || "?"}, ` +
      `parent ${this.mesh.parent?.type ?? "aucun"}, instances ${this.geometry.instanceCount}`
    );
  }

  /** Les ombres préparées avec la scène (même coupées : rien à compiler en jeu) */
  compileWith(compile: () => void) {
    const visible = this.mesh.visible;
    const count = this.geometry.instanceCount;
    this.mesh.visible = true;
    this.geometry.instanceCount = Math.max(1, count);
    compile();
    this.mesh.visible = visible;
    this.geometry.instanceCount = count;
  }

  /** Recalculées (de nouvelles régions, une île changée) */
  invalidate() {
    this.tiles.clear();
    this.fixedShadows.clear();
    this.placedAt = null;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    (this.mesh.material as MeshBasicMaterial).dispose();
    this.tiles.clear();
  }
}
