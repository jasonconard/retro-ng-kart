import {
  BufferAttribute,
  BufferGeometry,
  Color,
  HalfFloatType,
  InstancedBufferAttribute,
  IUniform,
  InstancedBufferGeometry,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  RGBAFormat,
  RenderTarget,
  Scene,
  Vector4,
} from "three";
import type { Camera } from "three";
import type { Island, IslandProp } from "./island";
import { wordBuffer } from "./hub-buffers";
import { hubNodes } from "./hub-node-materials";
import type { HubUniformsMaterial } from "./hub-node-materials";
import { propGround } from "./hub-tunnels";
import {
  HUB_SHADOW_MAP,
  SHADOW_AMBIENT,
  SHADOW_DIRECT,
  SHADOW_MAP_SOFT,
  resetHubShadowMap,
  shadowMapStale,
  snapShadowBox,
} from "./hub-shadow-map";

/*
 * Les ombres au sol des décors, version 2 (chantier « ombres v2 », 2026-12-22 ;
 * étude : docs/nuit/ombres/etude.md). La v1 posait un quad plat par ombre sur le
 * relief : il flottait ou s'enfonçait dès que le sol n'était pas plan, et l'herbe
 * restait claire dessus. La v2 dessine les mêmes taches dans un MASQUE vu de dessus
 * (hub-shadow-map.ts), que les matériaux de l'île lisent par leur position :
 * - « contact » : une tache sous l'objet, ronde (un arbre, un rocher) ou en rectangle
 *   aux coins arrondis (un bâtiment) ;
 * - « soleil » : la même, allongée à l'opposé du soleil selon la hauteur de l'objet
 *   (sa masse, du bas de son feuillage à son sommet) et l'élévation du soleil, la lune
 *   la nuit ; pâlie sous un ciel couvert par la lumière elle-même (l'ombre ôte la
 *   lumière directe : moins de soleil, moins d'ombre).
 *
 * Le masque : une cible de rendu carrée (son côté : 2 × (portée + pas), sa taille en
 * texels selon le profil) autour du kart, calée sur la grille de ses texels, redessinée
 * quand le kart s'est éloigné de REPLACE px de son centre, quand la lumière des ombres a
 * changé (le soleil tourne, l'heure, le niveau), ou quand une région est arrivée. Un
 * seul maillage instancié (un quad par ombre, trois vec4), un seul matériau
 * (hub/tsl/hub-shadows.tsl.ts), un seul dessin dans une passe à part (pas dans la vue :
 * la scène du masque et sa caméra orthographique) ; préparé au chargement, même coupé.
 *
 * Chaque texel garde aussi la tranche de hauteur ombrée (hub-shadow-map.ts) : le sol
 * au pied d'une falaise n'a pas l'ombre des arbres du plateau, un toit pas celle d'un
 * buisson, le souterrain pas celle des arbres au-dessus ; un décor qui lit le masque
 * au-dessus de son sommet n'a pas sa propre ombre.
 *
 * Les ombres sont calculées par carreau de TILE px (les décors d'une région rangés
 * une fois par carreau), une fois, à la première fois qu'un carreau entre dans la
 * portée.
 *
 * Pas d'ombre : les animaux (déplacés par leur vertex shader), les pièces en pente
 * (routes, ponts), les choses plates (hauteur sous FLAT de leur largeur), trop basses
 * (MIN_HEIGHT px), trop grandes (MAX_FOOT px), qui flottent (rien près du sol : une
 * suspente, un plafond), celles de NO_SHADOW (eau, brume, tunnels, rampes, pièces
 * souterraines...) et les pièces de NO_SHADOW_PARTS (le plafond du labo...).
 *
 * Les objets fixes posés hors des décors de l'île (les donneurs des défis, les relais,
 * la guérite et l'instructrice de l'école des armes : setFixed) ont la même tache,
 * d'après la boîte de leur maillage.
 */

export { SHADOW_AMBIENT, SHADOW_DIRECT };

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
  "lightbeam",
  "raceedge",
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
  // (sous terre, sous un plafond : pas de soleil — la mine de cristaux, le cratère de
  // Lava Works)
  "mineprop",
  "lavaworks",
]);

/**
 * Les pièces sans ombre d'un type (les bits de leur variante) : au plafond ou qui y
 * montent (le labo : son plafond, la cage de l'ascenseur, les suspentes de la
 * passerelle)
 */
export const NO_SHADOW_PARTS: ReadonlyMap<string, number> = new Map([
  ["laboprop", 2 | 16 | 1024],
]);

/** Une ombre plus basse que ceci (px, à l'échelle) : aucune */
export const MIN_HEIGHT = 2;
/** Plate : sa hauteur sous cette part de sa plus grande largeur */
export const FLAT = 0.2;
/**
 * Flotte : son point le plus bas au-dessus de FLOAT_LOW (unités du modèle) et de
 * cette part de sa hauteur (une suspente, un plafond, une lanterne pendue)
 */
export const FLOAT_LOW = 4;
export const FLOAT_SHARE = 0.35;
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
/** Les carreaux (px) des décors rangés, des ombres calculées une fois chacun */
export const TILE = 256;
/** Le masque redessiné quand le kart s'est éloigné de tant (px) de son centre */
export const REPLACE = 160;
/** Allongement au soleil (px par px de hauteur), au plus (soleil bas) */
export const MAX_STRETCH = 2.4;
/** Opacité des taches : contact, soleil */
export const CONTACT_ALPHA = 0.85;
/** Sous un plafond : la part de l'écart rattrapée à chaque image (≈ 0,5 s à 60 i/s) */
export const COVER_EASE = 0.08;
export const SUN_ALPHA = 0.9;
/**
 * La tranche ombrée (px) : sous le pied (DOWN, plus SLOPE_DOWN par px du centre de la
 * tache : une pente qui descend), au-dessus du sommet de l'objet (SLOPE_UP par px du
 * centre : une pente qui monte)
 */
export const SHADOW_DOWN = 4;
export const SHADOW_SLOPE_DOWN = 1.5;
export const SHADOW_SLOPE_UP = 0.7;
/** Instances au départ (le tampon grandit par 2, sans rien compiler) */
const FIRST_CAPACITY = 2048;
/** Le fond du masque : aucune tranche (sous toute hauteur relative possible) */
export const SHADOW_MAP_EMPTY = -4096;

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
 * masque, bit voulu — comme PART_VERTEX), null s'il est plat, vide ou s'il flotte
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
  let bottom = Infinity;
  for (let i = 0; i < position.count; i++) {
    if (!shown(i)) {
      continue;
    }
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
    top = Math.max(top, z);
    bottom = Math.min(bottom, z);
  }
  if (!(top > 0) || x1 <= x0 || y1 <= y0) {
    return null;
  }
  // (pendu, au plafond : rien ne touche le sol)
  if (bottom > Math.max(FLOAT_LOW, FLOAT_SHARE * top)) {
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

/** Les uniformes du matériau du masque (hub/tsl/hub-shadows.tsl.ts) */
export interface ShadowUniforms extends Record<string, IUniform> {
  /** x, y : la direction de l'ombre (monde, unitaire) ; z : l'allongement ; w : l'opacité */
  uShadowSun: { value: Vector4 };
  /**
   * x : la hauteur de référence du masque (ses tranches écrites par rapport à elle) ;
   * y : SHADOW_SLOPE_UP ; z : SHADOW_SLOPE_DOWN ; w : SHADOW_DOWN
   */
  uShadowRef: { value: Vector4 };
}

/**
 * Nombres par ombre : pied (x, y monde, z ; ses coins : 0 ronde, 1 un bâtiment), axes
 * (ax, ay, bx, by), forme (mb, mt, 0, 0), la portée de son type (px, au carré)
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

/** Ce que HubShadows demande au moteur de rendu : dessiner le masque dans sa cible */
export interface ShadowRenderer {
  getRenderTarget(): RenderTarget | null;
  setRenderTarget(target: RenderTarget | null): void;
  render(scene: Scene, camera: Camera): unknown;
  /** Celui de three (WebGPU : le masque recopié en tampon) ; absent : les tests */
  backend?: unknown;
}

/** Ce que la copie du masque demande au WebGPUBackend de three */
interface CopyBackend {
  isWebGPUBackend?: boolean;
  createStorageAttribute(attribute: BufferAttribute): void;
  get(of: object): { texture: unknown; buffer: unknown };
  device: {
    createCommandEncoder(): {
      copyTextureToBuffer(from: object, to: object, size: number[]): void;
      finish(): unknown;
    };
    queue: { submit(commands: unknown[]): void };
  };
}

/** Le centre plein de la tache (sa part du rayon), puis le fondu jusqu'au bord */
export const SHADOW_CORE = 0.45;
/**
 * Le quad de chaque tache dessiné plus grand que la tache de tant (px, monde : plus de
 * deux texels du masque sur tous les profils, 3 px par texel au plus) : la lecture
 * filtrée ne mêle jamais le fond et le bord d'une petite tache (son escalier)
 */
export const SHADOW_QUAD_MARGIN = 7;
/** Les coins d'un bâtiment : l'arrondi (part de la demi-largeur) */
export const SHADOW_ROUND = 0.4;

/**
 * La lumière des ombres cette image (pure, testée) : la direction de l'ombre (à
 * l'opposé de l'astre), l'allongement, l'opacité. `sun` / `moon` : les directions
 * vers les astres (monde, z en haut). Le ciel couvert n'y est pas : l'ombre ôte la
 * lumière directe, plus faible sous les nuages (hubLit)
 */
export function shadowLight(
  level: ShadowLevel,
  sun: { x: number; y: number; z: number },
  moon: { x: number; y: number; z: number },
  out: Vector4
): Vector4 {
  if (level === "off") {
    return out.set(1, 0, 0, 0);
  }
  if (level === "contact") {
    return out.set(1, 0, 0, CONTACT_ALPHA);
  }
  const astre = sun.z > 0.02 || moon.z <= 0.02 ? sun : moon;
  const share =
    astre === sun ? smooth(-0.02, 0.18, sun.z) : smooth(0.02, 0.2, moon.z);
  const flat = Math.hypot(astre.x, astre.y);
  const up = Math.max(astre.z, 1e-3);
  const stretch = Math.min(MAX_STRETCH, flat / up);
  const dx = flat > 1e-4 ? -astre.x / flat : 1;
  const dy = flat > 1e-4 ? -astre.y / flat : 0;
  // (l'astre au ras de l'horizon : la tache longue s'efface, pas d'ombre sans fin)
  return out.set(dx, dy, stretch, SUN_ALPHA * share);
}

function smooth(a: number, b: number, v: number): number {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * La force d'une tache en un point (pure, testée ; la même que le matériau du masque
 * et la lecture des matériaux) : `p` relatif au centre de la tache (monde), ses axes,
 * sa forme, la lumière des ombres (shadowLight) ; la tranche de hauteur comprise
 * (`z` relatif au pied). 0 hors de la tache ou de sa tranche
 */
export function shadowShape(
  px: number,
  py: number,
  z: number,
  axes: { ax: number; ay: number; bx: number; by: number },
  mb: number,
  mt: number,
  corner: number,
  sun: Vector4
): number {
  const { ax, ay, bx, by } = axes;
  const dx = sun.x;
  const dy = sun.y;
  const s = sun.z;
  // (le quad étiré le long de l'ombre : de mb·s - r à mt·s + r ; son inverse)
  const da = ax * dx + ay * dy;
  const db = bx * dx + by * dy;
  const r = Math.max(Math.hypot(da, db), 0.001);
  const mid = (mb + mt) * s * 0.5;
  const half = r + (mt - mb) * s * 0.5;
  const along = px * dx + py * dy;
  const t = (along - mid) / half;
  const back = t * r - along;
  const qx = px + dx * back;
  const qy = py + dy * back;
  const u = (qx * ax + qy * ay) / (ax * ax + ay * ay);
  const v = (qx * bx + qy * by) / (bx * bx + by * by);
  const au = Math.abs(u);
  const av = Math.abs(v);
  const round = Math.hypot(au, av);
  const box =
    Math.hypot(
      Math.max(au - (1 - SHADOW_ROUND), 0),
      Math.max(av - (1 - SHADOW_ROUND), 0)
    ) / SHADOW_ROUND;
  const radius = corner ? box : round;
  if (Math.max(au, av) > 1) {
    return 0;
  }
  const alpha = (1 - smooth(SHADOW_CORE, 1, radius)) * sun.w;
  const { lo, hi } = shadowSlice(px, py, mt, sun);
  const inside =
    smooth(lo - SHADOW_MAP_SOFT, lo, z) *
    (1 - smooth(hi, hi + SHADOW_MAP_SOFT, z));
  return alpha * inside;
}

/**
 * La tranche ombrée en un point de la tache (`p` relatif à son centre, monde), par
 * rapport au pied : jusqu'au sommet de l'objet, moins ce que le rayon du soleil
 * descend en s'éloignant (l'allongement : px par px de hauteur), plus la pente
 * permise ; au-dessous du pied, la pente qui descend permise
 */
export function shadowSlice(
  px: number,
  py: number,
  mt: number,
  sun: Vector4
): { lo: number; hi: number } {
  const r = Math.hypot(px, py);
  const along = Math.max(0, px * sun.x + py * sun.y);
  const drop = sun.z > 0.01 ? Math.min(mt, along / sun.z) : 0;
  return {
    lo: -SHADOW_DOWN - SHADOW_SLOPE_DOWN * r - drop,
    hi: mt - drop + SHADOW_SLOPE_UP * r,
  };
}

/** Les ombres au sol des décors proches du kart : leur masque vu de dessus */
export class HubShadows {
  /** Le maillage des taches (dans la scène du masque, pas dans la vue) */
  readonly mesh: Mesh;
  readonly uniforms: ShadowUniforms;
  /** La passe du masque : sa scène, sa caméra (de dessus), sa cible */
  readonly scene = new Scene();
  readonly camera: OrthographicCamera;
  readonly target: RenderTarget;
  /** Le masque en tampon (toWords) */
  private words: BufferAttribute | null = null;
  /** Le côté du carré du masque (px) */
  readonly side: number;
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
  /** Le dernier masque dessiné : son centre (le kart, monde), sa lumière ; null : à refaire */
  private drawn: { cx: number; cy: number; sun: Vector4 } | null = null;
  /** Les ombres placées sont complètes (toutes les régions proches chargées) */
  private complete = false;
  /** Les objets fixes hors des décors, leur ombre (calculée une fois son sol chargé) */
  private fixed: readonly FixedCaster[] = [];
  private readonly fixedShadows = new Map<number, Float32Array | null>();
  /** Le niveau (off : rien de dessiné, rien de placé) */
  private level: ShadowLevel = "off";
  /**
   * 0..1 : le kart sous un plafond (un tunnel, une halle, la caverne de la mine, le
   * cratère de Lava Works), adouci d'une image à l'autre : les ombres du soleil s'y
   * effacent (null : pas encore de première image)
   */
  private cover: number | null = null;
  /** Ombres placées (le dernier masque) */
  count = 0;
  /** Masques dessinés depuis le début (la mesure : hubDebug.shadows) */
  draws = 0;

  constructor(
    private readonly island: Island,
    private readonly source: ShadowSource,
    /** Les ombres dans cette distance du kart (px), effacées sur la fin */
    readonly range = 700,
    /** La taille du masque (texels de côté) */
    readonly size = 1024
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
      uShadowRef: {
        value: new Vector4(0, SHADOW_SLOPE_UP, SHADOW_SLOPE_DOWN, SHADOW_DOWN),
      },
    };
    const material =
      hubNodes()?.shadows(this.uniforms) ??
      (new MeshBasicMaterial({
        visible: false,
      }) as unknown as HubUniformsMaterial);
    this.mesh = new Mesh(quad, material);
    this.mesh.name = "hub-shadows";
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.scene.add(this.mesh);
    // (le fond : aucune ombre, aucune tranche — le mélange MAX n'y prend que les taches)
    this.scene.background = new Color(0, SHADOW_MAP_EMPTY, SHADOW_MAP_EMPTY);
    this.side = 2 * (range + REPLACE);
    const half = this.side / 2;
    this.camera = new OrthographicCamera(-half, half, half, -half, 1, 4000);
    this.camera.position.set(0, 0, 2000);
    this.target = new RenderTarget(size, size, {
      type: HalfFloatType,
      format: RGBAFormat,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      generateMipmaps: false,
      // (une profondeur, inutile au dessin : la préparation de three (compileAsync)
      // compte toujours sur celle du moteur — sans elle, la pipeline préparée ne serait
      // pas celle du dessin, compilée à la 1re image)
      depthBuffer: true,
    });
    this.target.texture.name = "hub-shadow-map";
    HUB_SHADOW_MAP.uShadowMap.value = this.target.texture;
    HUB_SHADOW_MAP.uShadowMapLight.value.set(
      SHADOW_DIRECT,
      SHADOW_AMBIENT,
      0,
      size
    );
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
   * le soleil et la lune) ; le masque redessiné s'il le faut (`renderer` : null, les
   * ombres placées sans dessin — les tests)
   */
  tick(
    level: ShadowLevel,
    x: number,
    y: number,
    sun: { x: number; y: number; z: number },
    moon: { x: number; y: number; z: number },
    renderer: ShadowRenderer | null,
    covered = 0
  ) {
    if (level !== this.level) {
      this.level = level;
      this.drawn = null;
    }
    // (sous un plafond : pas de soleil, les ombres s'effacent en douceur — le masque
    // neutre, plus rien de dessiné une fois effacées)
    this.cover =
      this.cover === null
        ? covered
        : this.cover + (covered - this.cover) * COVER_EASE;
    if (Math.abs(this.cover - covered) < 0.002) {
      this.cover = covered;
    }
    const open = 1 - this.cover;
    const u = this.uniforms;
    const light = shadowLight(level, sun, moon, u.uShadowSun.value);
    const map = HUB_SHADOW_MAP;
    // (le fondu autour du kart : jamais au-delà du carré, son centre à REPLACE au plus)
    map.uShadowMapFade.value.set(x, -y, this.range * 0.75, this.range);
    const on = level !== "off" && light.w > 0.001 && open > 0.001;
    map.uShadowMapLight.value.z = on ? open : 0;
    if (!on) {
      // (rallumé plus tard : redessiné — le masque a pu changer pendant ce temps)
      this.mesh.visible = false;
      this.drawn = null;
      return;
    }
    if (this.complete && !shadowMapStale(this.drawn, x, -y, light, REPLACE)) {
      return;
    }
    this.place(x, y);
    this.mesh.visible = this.count > 0;
    this.drawn = { cx: x, cy: -y, sun: light.clone() };
    if (renderer) {
      this.render(renderer);
    }
  }

  /** Le masque dessiné dans sa cible (sa passe à part : un dessin) */
  private render(renderer: ShadowRenderer) {
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(before);
    this.toWords(renderer);
    this.draws++;
  }

  /**
   * Le masque recopié (sur la carte graphique) dans le tampon que lisent les matériaux
   * en WebGPU ; créé au premier dessin : rien pour qui n'a pas d'ombres
   */
  private toWords(renderer: ShadowRenderer) {
    const backend = renderer.backend as CopyBackend | undefined;
    if (!backend?.isWebGPUBackend) {
      return;
    }
    const { size } = this;
    const held = HUB_SHADOW_MAP.uShadowWords;
    this.words ??= wordBuffer(
      new Uint32Array(size * size * 2),
      "hub-shadow-map"
    );
    held.value = this.words;
    backend.createStorageAttribute(this.words);
    const encoder = backend.device.createCommandEncoder();
    // (8 octets par texel : la ligne d'un masque de 512 et plus tombe sur les 256
    // octets que demande la copie)
    encoder.copyTextureToBuffer(
      { texture: backend.get(this.target.texture).texture },
      { buffer: backend.get(this.words).buffer, bytesPerRow: size * 8 },
      [size, size]
    );
    backend.device.queue.submit([encoder.finish()]);
  }

  /**
   * Les ombres placées autour du kart (carte), le carré du masque recentré sur lui
   * (calé sur ses texels), sa hauteur de référence prise à son pied
   */
  place(x: number, y: number) {
    const { x0, y0 } = snapShadowBox(x, -y, this.side, this.size);
    const half = this.side / 2;
    this.camera.position.set(x0 + half, y0 + half, 2000);
    this.camera.updateMatrixWorld();
    const zRef = this.island.heightAt(x, y);
    this.uniforms.uShadowRef.value.x = zRef;
    HUB_SHADOW_MAP.uShadowMapBox.value.set(x0, y0, 1 / this.side, zRef);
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
            this.place(x, y);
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
        this.place(x, y);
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
    // (une région pas encore chargée : refait dès la prochaine image)
    this.complete = complete;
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
   * La force des ombres placées en un point (carte ; `z` : sa hauteur), comme le
   * masque la donne (shadowShape, la plus forte) : pour ce que les matériaux de l'île
   * n'éclairent pas eux-mêmes (les karts, leurs pilotes : les lumières de three).
   * 0 coupé ou hors de la portée
   */
  shadeAt(x: number, y: number, z: number): number {
    const open = HUB_SHADOW_MAP.uShadowMapLight.value.z;
    if (!this.mesh.visible || this.count === 0 || open <= 0) {
      return 0;
    }
    const sun = this.uniforms.uShadowSun.value;
    const wy = -y;
    const f = this.foot.array as Float32Array;
    const a = this.axes.array as Float32Array;
    const s = this.shape.array as Float32Array;
    let most = 0;
    const axes = { ax: 0, ay: 0, bx: 0, by: 0 };
    for (let n = 0; n < this.count; n++) {
      const i = n * 4;
      const px = x - f[i];
      const py = wy - f[i + 1];
      const reach =
        Math.abs(a[i]) +
        Math.abs(a[i + 1]) +
        Math.abs(a[i + 2]) +
        Math.abs(a[i + 3]) +
        s[i + 1] * sun.z;
      if (Math.abs(px) > reach || Math.abs(py) > reach) {
        continue;
      }
      axes.ax = a[i];
      axes.ay = a[i + 1];
      axes.bx = a[i + 2];
      axes.by = a[i + 3];
      most = Math.max(
        most,
        shadowShape(px, py, z - f[i + 2], axes, s[i], s[i + 1], f[i + 3], sun)
      );
    }
    const fade = HUB_SHADOW_MAP.uShadowMapFade.value;
    const far = Math.hypot(x - fade.x, wy - fade.y);
    return most * (1 - smooth(fade.z, fade.w, far)) * open;
  }

  /**
   * Les objets fixes hors des décors (les donneurs, les relais, la guérite de l'école :
   * hub-challenge-courses.ts) : leur ombre comme celle d'un décor
   */
  setFixed(casters: readonly FixedCaster[]) {
    this.fixed = casters;
    this.fixedShadows.clear();
    this.drawn = null;
    this.complete = false;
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
      const parts = NO_SHADOW_PARTS.get(name) ?? 0;
      source =
        NO_SHADOW.has(name) || (hue & parts) !== 0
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
    data[o] = cx;
    data[o + 1] = cyWorld;
    // (la hauteur du pied : celle du décor — le sol, le plancher d'un tunnel)
    data[o + 2] = foot;
    data[o + 3] = box.corner;
    data[o + 4] = cos * hx;
    data[o + 5] = sin * hx;
    data[o + 6] = -sin * hy;
    data[o + 7] = cos * hy;
    data[o + 8] = box.mb * scale;
    data[o + 9] = box.mt * scale;
    data[o + 10] = 0;
    data[o + 11] = 0;
    data[o + 12] = range2;
    return true;
  }

  /** L'état des ombres (hubDebug.shadows) : placées, dessinées, la lumière */
  describe(): string {
    const sun = this.uniforms.uShadowSun.value;
    const box = HUB_SHADOW_MAP.uShadowMapBox.value;
    return (
      `${this.count} placées, masque ${this.size}² sur ${this.side} px ` +
      `(${(this.side / this.size).toFixed(2)} px par texel), ${this.draws} dessins ; ` +
      `${HUB_SHADOW_MAP.uShadowMapLight.value.z ? "allumé" : "coupé"} ; ` +
      `direction ${sun.x.toFixed(2)}, ${sun.y.toFixed(2)}, allongement ` +
      `${sun.z.toFixed(2)}, opacité ${sun.w.toFixed(2)} ; coin ${box.x.toFixed(0)}, ` +
      `${box.y.toFixed(0)}, référence ${box.w.toFixed(1)} ; ` +
      `matériau ${(this.mesh.material as { name?: string }).name || "?"}`
    );
  }

  /**
   * Le masque préparé au chargement (même coupé : rien à compiler en jeu) : son
   * matériau pour sa cible, avec au moins une instance
   */
  compileWith(
    compile: (
      scene: Scene,
      camera: Camera,
      target: RenderTarget
    ) => Promise<unknown>
  ) {
    const visible = this.mesh.visible;
    const count = this.geometry.instanceCount;
    this.mesh.visible = true;
    this.geometry.instanceCount = Math.max(1, count);
    const done = compile(this.scene, this.camera, this.target);
    // (compileAsync prend ses objets à son départ)
    const restore = () => {
      this.mesh.visible = visible && this.count > 0;
      this.geometry.instanceCount = this.count;
    };
    void done.then(restore, restore);
    return done;
  }

  /** Recalculées (de nouvelles régions, une île changée) */
  invalidate() {
    this.tiles.clear();
    this.fixedShadows.clear();
    this.drawn = null;
    this.complete = false;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    (this.mesh.material as MeshBasicMaterial).dispose();
    this.target.dispose();
    this.tiles.clear();
    if (HUB_SHADOW_MAP.uShadowMap.value === this.target.texture) {
      resetHubShadowMap();
    }
  }
}
