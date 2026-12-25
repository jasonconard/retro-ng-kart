import {
  BufferAttribute,
  BufferGeometry,
  Group,
  Material,
  Mesh,
  Object3D,
  Sphere,
  SphereGeometry,
  Vector3,
} from "three";
import { LID, type LidPart, lidFaces } from "../chest-lid";
import { DeepBuilder, P3, Rgb, blend, rgb, shade } from "./deep-builder";
import {
  DEEP_CELL,
  DEEP_POINTS,
  DeepGround,
  deepLid,
  deepNoise,
  deepRoof,
  lidTop,
} from "./deep-ground";
import {
  DEEP_CHESTS,
  DEEP_ORIGIN,
  DEEP_ZONES,
  DeepChest,
  DeepZone,
  DeepZoneId,
  PASSAGE,
  PATH_MARKS_ALL,
  deepZone,
  deepZoneAt,
  toLine,
  toPath,
  trenchAt,
} from "./deep-layout";
import { DEEP_MODELS, addSolids, builtRoom, deepBuilt } from "./deep-places";
import { DeepDecor, deepScatter } from "./deep-scatter";
import { SWIM_PARTS, lights, swimmers } from "./deep-swimmers";
import { DeepUniforms, deepMaterial, deepUniforms } from "./deep-uniforms";

/**
 * Le grand fond dessiné : ses tuiles (le sol et ses décors fondus ensemble, les petits à
 * part, cachés de loin), ses nageurs, ses lumières, sa bulle d'eau. Sculpté par petits
 * bouts (`build`) quand on approche d'un passage : jamais une image longue en mer. Ses
 * quatre matières se préparent avec celles de l'île (`samples`), rien ne se compile
 * ensuite.
 */

/** Une tuile : 15 cases */
const TILE = 15;
const TILES = (DEEP_POINTS - 1) / TILE;
const TILE_PX = TILE * DEEP_CELL;
/** Les petits décors ne se dessinent que jusque-là (px, au milieu de la tuile) */
const SMALL_FAR = 620;
const SMALL = new Set([
  "herbier",
  "etoile",
  "anemone",
  "eventail",
  "ruban",
  "lueur",
  ...PATH_MARKS_ALL.map((mark) => `balise-${mark}`),
  "amphore",
  "corail",
  "corne",
  "rosace",
  "cierge",
  "eponge",
  "coquille",
  "vaisselle",
  "cerveau",
  "ruban-rouge",
  "lueur-rose",
  "butin",
]);
/** Au-dessus : la falaise du bord, jamais vue (l'eau s'arrête à 0) */
const UNSEEN = 58;

// (le soleil et l'eau s'ajoutent, jusqu'à 1,4 fois : un sable clair serait tout blanc)
const SAND: Record<DeepZoneId, Rgb> = {
  coraux: rgb("#b5ab8a"),
  algues: rgb("#8f9a74"),
  ruines: rgb("#a5a58c"),
  epaves: rgb("#a39a80"),
  fosse: rgb("#5a5f86"),
  village: rgb("#b8a988"),
  carrefour: rgb("#ada587"),
  boyau: rgb("#8f9c96"),
};
const CLIFF: Record<DeepZoneId, Rgb> = {
  coraux: rgb("#8f7f8c"),
  algues: rgb("#5f7f68"),
  ruines: rgb("#6f8494"),
  epaves: rgb("#6f7280"),
  fosse: rgb("#3f4570"),
  village: rgb("#7f7394"),
  carrefour: rgb("#75848c"),
  boyau: rgb("#4c6672"),
};
const TRACK = rgb("#c9bd98");
const TRACK_EDGE = 50;

function hashTone(i: number, j: number): number {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43_758.5453;
  return 0.96 + (s - Math.floor(s)) * 0.08;
}

/** La couleur du sable, les zones fondues l'une dans l'autre */
function groundTone(u: number, v: number, table: Record<DeepZoneId, Rgb>): Rgb {
  const way = toLine(PASSAGE, u, v);
  if (trenchAt(u, v) < 0.9) {
    return table.fosse;
  }
  if (way.d < 60 && way.t < 0.98) {
    // (le sable du village, au bout du passage)
    const out = Math.max(0, (way.t - 0.78) / 0.2);
    return blend(table.fosse, table.village, out);
  }
  let r = 0;
  let g = 0;
  let b = 0;
  let sum = 0;
  for (const zone of DEEP_ZONES) {
    if (zone.id === "fosse") {
      continue;
    }
    const d = Math.hypot(u - zone.u, v - zone.v) / zone.r;
    const w = Math.exp(-3 * d * d) + 1e-9;
    const c = table[zone.id];
    r += c[0] * w;
    g += c[1] * w;
    b += c[2] * w;
    sum += w;
  }
  const mixed: Rgb = [r / sum, g / sum, b / sum];
  const trench = trenchAt(u, v);
  return trench < 1.15
    ? blend(table.fosse, mixed, Math.max(0, (trench - 0.9) / 0.25))
    : mixed;
}

function seeded(seed: number): () => number {
  let a = seed * 2_654_435_761 + 13_000;
  return () => {
    a = Math.trunc(a + 0x6d_2b_79_f5);
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Un modèle dessiné à sa place */
export function drawDecor(b: DeepBuilder, decor: DeepDecor) {
  b.at(
    {
      x: decor.u,
      y: -decor.v,
      z: decor.z,
      turn: decor.turn,
      scale: decor.scale,
    },
    () => DEEP_MODELS[decor.kind].draw(b, seeded(decor.seed))
  );
}

/** Un modèle tout seul, à l'origine */
export function modelGeometry(kind: string, seed = 1): BufferGeometry {
  const b = new DeepBuilder();
  DEEP_MODELS[kind].draw(b, seeded(seed));
  return b.take() ?? new BufferGeometry();
}

/** Un coffre, fermé ou ouvert, tourné vers +x */
export function chestGeometry(open: boolean): BufferGeometry {
  const b = new DeepBuilder();
  const wood = rgb("#9a6236");
  const gold = rgb("#f2c341");
  b.box(0, 0, -1, 4.6, 6.6, 6.4, wood);
  for (const y of [-5.4, 0, 5.4]) {
    b.box(4.7, y, -1, 0.3, 0.7, 6.4, gold);
  }
  // Le couvercle de tous les coffres (chest-lid.ts), à cette taille, tourné vers +x
  const tints: Record<LidPart, Rgb> = {
    wood: shade(wood, 1.1),
    pale: shade(wood, 1.22),
    inside: shade(wood, 0.55),
    rim: shade(wood, 0.9),
    gold,
  };
  const [deep, wide] = [9.5 / LID.deep, 13.8 / LID.wide];
  const lid = () => {
    for (const { part, p } of lidFaces()) {
      // (fermé, son creux ne se voit jamais)
      if (part === "inside" && !open) {
        continue;
      }
      const [a, c, d, e] = p.map(
        ([x, y, z]) => [-x * deep, -y * wide, z * deep] as const
      );
      b.lit(part === "gold" ? 0.4 : 0, () =>
        b.quad([...a], [...c], [...d], [...e], tints[part])
      );
    }
  };
  b.at({ x: -4.6, y: 0, z: 5.4, lean: open ? -1.75 : 0 }, lid);
  if (open) {
    b.lit(0.5, () => b.ball(0, 0, 4.6, 3.8, 5.8, 1.8, 8, gold, 4));
  }
  return b.take()!;
}

interface Tile {
  mesh: Mesh;
  small: Mesh | null;
  u: number;
  v: number;
}

const TRAIL = 28;
const TRAIL_LIFE = 1.9;

export class DeepView {
  readonly group = new Group();
  readonly uniforms: DeepUniforms = deepUniforms();
  readonly ground = new DeepGround();
  readonly decors: DeepDecor[];
  private readonly materials: Record<
    "ground" | "sea" | "swim" | "light",
    Material
  >;
  private readonly tiles: Tile[] = [];
  private readonly schools: { mesh: Mesh; zone: DeepZone }[] = [];
  private readonly sea: Mesh;
  private readonly chests: { chest: DeepChest; mesh: Mesh }[] = [];
  private chestOpen: BufferGeometry | null = null;
  private chestShut: BufferGeometry | null = null;
  private readonly trail: Mesh;
  private trailNext = 0;
  private trailWait = 0;
  private readonly ages = new Float32Array(TRAIL).fill(TRAIL_LIFE);
  private readonly sculptor = new DeepBuilder();
  private step = 0;
  /** Ce qu'il y a à dessiner est prêt */
  ready = false;
  private readonly now = {
    water: new Float32Array([0.13, 0.55, 0.72]),
    sight: 640,
    sun: 1,
  };
  private settled = false;

  constructor() {
    this.materials = {
      ground: deepMaterial("ground", this.uniforms),
      sea: deepMaterial("sea", this.uniforms),
      swim: deepMaterial("swim", this.uniforms),
      light: deepMaterial("light", this.uniforms),
    };
    this.group.position.set(DEEP_ORIGIN.x, -DEEP_ORIGIN.y, 0);
    const built = deepBuilt(this.ground);
    const rooms = built.map((one) => ({
      u: one.u,
      v: one.v,
      r: builtRoom(one.kind) * one.scale,
    }));
    this.decors = [...built, ...deepScatter(this.ground, rooms)];
    for (const decor of this.decors) {
      addSolids(this.ground, decor);
    }
    this.sea = new Mesh(new SphereGeometry(900, 24, 16), this.materials.sea);
    this.sea.renderOrder = -10;
    this.sea.frustumCulled = false;
    this.trail = new Mesh(trailGeometry(), this.materials.light);
    this.trail.frustumCulled = false;
    this.trail.renderOrder = 6;
    this.group.add(this.sea, this.trail);
    this.group.visible = false;
  }

  /**
   * De quoi préparer les quatre matières au chargement : un triangle de chacune, les
   * mêmes attributs que les vrais objets
   */
  static samples(view: DeepView): Group {
    const group = new Group();
    const triangle = (sizes: Record<string, number>, bytes: string[]) => {
      const geometry = new BufferGeometry();
      for (const [name, size] of Object.entries(sizes)) {
        geometry.setAttribute(
          name,
          bytes.includes(name)
            ? new BufferAttribute(
                name === "deepNormal"
                  ? new Int8Array(size * 3)
                  : new Uint8Array(size * 3),
                size,
                true
              )
            : new BufferAttribute(new Float32Array(size * 3), size)
        );
      }
      return geometry;
    };
    const { ground, swim, light } = view.materials;
    group.add(
      new Mesh(
        triangle({ position: 3, deepNormal: 4, deepColor: 4 }, [
          "deepNormal",
          "deepColor",
        ]),
        ground
      ),
      new Mesh(
        triangle(
          {
            position: 3,
            deepColor: 4,
            deepHome: 4,
            deepSwim: 4,
            deepShift: 3,
          },
          ["deepColor"]
        ),
        swim
      ),
      new Mesh(
        triangle({ position: 3, deepColor: 4, deepHome: 4, deepSwim: 4 }, [
          "deepColor",
        ]),
        light
      ),
      new Mesh(view.sea.geometry, view.materials.sea)
    );
    for (const child of group.children) {
      child.frustumCulled = false;
    }
    return group;
  }

  /** Sculpte encore un peu (`budget` ms) ; true : tout est prêt */
  build(budget: number): boolean {
    const until = performance.now() + budget;
    while (!this.ready) {
      this.buildStep();
      if (performance.now() >= until) {
        break;
      }
    }
    return this.ready;
  }

  /** Les objets pas encore envoyés à la carte graphique (null : pas commencé) */
  private cold: { mesh: Object3D; culled: boolean }[] | null = null;
  private warming: { mesh: Object3D; culled: boolean }[] = [];
  /** Tout est déjà sur la carte graphique */
  warmed = false;

  /**
   * L'île dessinée, `count` objets du fond de plus avec elle : loin hors de la vue (rien
   * ne paraît), mais leurs triangles partent à la carte graphique, un peu par image.
   * Sans cela, les 28 Mo du fond partaient d'un coup à la première image au fond (un
   * arrêt de 0,3 à 0,5 s). Vrai : tout y est.
   */
  warm(count: number): boolean {
    if (this.warmed) {
      return true;
    }
    if (!this.cold) {
      this.cold = this.group.children.map((mesh) => ({
        mesh,
        culled: mesh.frustumCulled,
      }));
      for (const { mesh } of this.cold) {
        mesh.visible = false;
      }
    }
    this.rest();
    this.warming = this.cold.splice(0, count);
    for (const { mesh } of this.warming) {
      mesh.visible = true;
      mesh.frustumCulled = false;
    }
    this.group.visible = this.warming.length > 0;
    if (this.warming.length === 0) {
      this.cool();
      this.warmed = true;
    }
    return this.warmed;
  }

  /** Ceux de l'image d'avant : dessinés une fois, cachés */
  private rest() {
    for (const { mesh, culled } of this.warming) {
      mesh.visible = false;
      mesh.frustumCulled = culled;
    }
    this.warming = [];
  }

  /** Tout remontré, comme avant (le groupe caché) : on arrive, ou c'est fini */
  cool() {
    if (!this.cold) {
      return;
    }
    this.rest();
    this.cold = null;
    for (const mesh of this.group.children) {
      mesh.visible = true;
    }
    this.group.visible = false;
  }

  private buildStep() {
    const step = this.step++;
    if (step < TILES * TILES) {
      this.buildTile(step % TILES, Math.floor(step / TILES));
      return;
    }
    const school = SWIM_PARTS[step - TILES * TILES];
    if (school) {
      const mesh = new Mesh(swimmers(this.ground, school), this.materials.swim);
      this.schools.push({ mesh, zone: deepZone(school) });
      this.group.add(mesh);
      return;
    }
    if (step === TILES * TILES + SWIM_PARTS.length) {
      const light = new Mesh(
        lights(this.ground, this.decors),
        this.materials.light
      );
      light.frustumCulled = false;
      light.renderOrder = 5;
      this.group.add(light);
      return;
    }
    this.chestShut = chestGeometry(false);
    this.chestOpen = chestGeometry(true);
    for (const chest of DEEP_CHESTS) {
      const mesh = new Mesh(this.chestShut, this.materials.ground);
      mesh.position.set(
        chest.u,
        -chest.v,
        this.ground.floorAt(chest.u, chest.v) + chest.up
      );
      mesh.rotation.z = chest.turn;
      mesh.scale.setScalar(1.25);
      this.chests.push({ chest, mesh });
      this.group.add(mesh);
    }
    this.ready = true;
  }

  private buildTile(ti: number, tj: number) {
    const b = this.sculptor;
    const from = [ti * TILE_PX, tj * TILE_PX] as const;
    this.drawFloor(b, ti * TILE, tj * TILE);
    this.drawLid(b, ti * TILE, tj * TILE);
    const mine = this.decors.filter(
      (one) =>
        one.u >= from[0] &&
        one.u < from[0] + TILE_PX &&
        one.v >= from[1] &&
        one.v < from[1] + TILE_PX
    );
    for (const decor of mine) {
      if (!SMALL.has(decor.kind)) {
        drawDecor(b, decor);
      }
    }
    const big = b.take();
    for (const decor of mine) {
      if (SMALL.has(decor.kind)) {
        drawDecor(b, decor);
      }
    }
    const little = b.take();
    if (!big) {
      return;
    }
    const mesh = new Mesh(big, this.materials.ground);
    const small = little ? new Mesh(little, this.materials.ground) : null;
    this.group.add(mesh);
    if (small) {
      this.group.add(small);
    }
    this.tiles.push({
      mesh,
      small,
      u: from[0] + TILE_PX / 2,
      v: from[1] + TILE_PX / 2,
    });
  }

  private drawFloor(b: DeepBuilder, i0: number, j0: number) {
    const ground = this.ground;
    const at = (i: number, j: number): P3 => [
      i * DEEP_CELL,
      -j * DEEP_CELL,
      ground.point(i, j),
    ];
    for (let j = j0; j < j0 + TILE; j++) {
      for (let i = i0; i < i0 + TILE; i++) {
        const a = at(i, j);
        const e = at(i + 1, j);
        const s = at(i, j + 1);
        const d = at(i + 1, j + 1);
        if (Math.min(a[2], e[2], s[2], d[2]) > UNSEEN) {
          continue;
        }
        this.facet(b, a, d, e, i, j);
        this.facet(b, a, s, d, i + 0.5, j);
      }
    }
  }

  private facet(b: DeepBuilder, p: P3, q: P3, r: P3, i: number, j: number) {
    const u = (p[0] + q[0] + r[0]) / 3;
    const v = -(p[1] + q[1] + r[1]) / 3;
    const steep =
      (Math.max(p[2], q[2], r[2]) - Math.min(p[2], q[2], r[2])) / DEEP_CELL;
    const sand = groundTone(u, v, SAND);
    const cliff = groundTone(u, v, CLIFF);
    let tone = blend(sand, cliff, Math.max(0, Math.min(1, steep * 1.5 - 0.6)));
    const ripple = 0.95 + 0.05 * deepNoise(u, v, 34, 11);
    const path = toPath(u, v) + deepNoise(u, v, 30, 12) * 5;
    if (path < TRACK_EDGE && steep < 0.9) {
      // (fondu sur deux cases : sans dents d'escalier au bord)
      const out = Math.max(0, (path - 12) / (TRACK_EDGE - 12));
      tone = blend(TRACK, tone, out * out * (3 - 2 * out));
    }
    b.tri(p, q, r, shade(tone, hashTone(i, j) * ripple));
  }

  /** La roche au-dessus du passage caché : sa voûte, son dessus, ses bouts */
  private drawLid(b: DeepBuilder, i0: number, j0: number) {
    const c = DEEP_CELL;
    const inside = (i: number, j: number) =>
      deepLid((i + 0.5) * c, (j + 0.5) * c) !== null;
    const roof = (i: number, j: number): P3 => [
      i * c,
      -j * c,
      deepRoof(i * c, j * c),
    ];
    const top = (i: number, j: number): P3 => [
      i * c,
      -j * c,
      Math.max(deepRoof(i * c, j * c) + 40, lidTop(i * c, j * c)),
    ];
    for (let j = j0; j < j0 + TILE; j++) {
      for (let i = i0; i < i0 + TILE; i++) {
        if (!inside(i, j)) {
          continue;
        }
        const under = shade(CLIFF.fosse, 0.9 * hashTone(i, j));
        const over = shade(
          groundTone((i + 0.5) * c, (j + 0.5) * c, CLIFF),
          hashTone(j, i)
        );
        b.tri(roof(i, j), roof(i + 1, j), roof(i + 1, j + 1), under);
        b.tri(
          roof(i, j),
          roof(i + 1, j + 1),
          roof(i, j + 1),
          shade(under, 1.1)
        );
        b.tri(top(i, j), top(i + 1, j + 1), top(i + 1, j), over);
        b.tri(top(i, j), top(i, j + 1), top(i + 1, j + 1), shade(over, 1.05));
        for (const [di, dj, p, q] of [
          [0, -1, [i, j], [i + 1, j]],
          [1, 0, [i + 1, j], [i + 1, j + 1]],
          [0, 1, [i + 1, j + 1], [i, j + 1]],
          [-1, 0, [i, j + 1], [i, j]],
        ] as const) {
          if (!inside(i + di, j + dj)) {
            b.quad(
              roof(p[0], p[1]),
              roof(q[0], q[1]),
              top(q[0], q[1]),
              top(p[0], p[1]),
              shade(over, 0.86)
            );
          }
        }
      }
    }
  }

  /** L'aspect d'un coffre : ouvert ou fermé */
  setChest(id: string, open: boolean) {
    const found = this.chests.find((one) => one.chest.id === id);
    if (found && this.chestOpen && this.chestShut) {
      found.mesh.geometry = open ? this.chestOpen : this.chestShut;
    }
  }

  /** La matière des lumières : les remous en mer la prennent aussi (deep-whirl.ts) */
  get lightMaterial(): Material {
    return this.materials.light;
  }

  /** Un habitant ou un objet en plus (un habitant, un anneau), dans la matière du sol */
  addModel(geometry: BufferGeometry): Mesh {
    const mesh = new Mesh(geometry, this.materials.ground);
    this.group.add(mesh);
    return mesh;
  }

  /** Des lumières à soi (le fil de la course sous-marine), dans leur matière */
  addLight(geometry: BufferGeometry): Mesh {
    const mesh = new Mesh(geometry, this.materials.light);
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    this.group.add(mesh);
    return mesh;
  }

  /** On arrive : l'eau d'ici tout de suite, pas fondue depuis la dernière fois */
  settle() {
    this.settled = false;
  }

  /**
   * Une image : la caméra et le kart (scène de l'île), le jour qu'il fait (0..1),
   * l'avance du kart (px/s) pour ses bulles
   */
  update(
    dt: number,
    camera: Vector3,
    kart: Vector3,
    day: number,
    speed: number
  ) {
    const u = this.uniforms;
    // (ses sinus bouclent : le temps reste petit, l'iPad garde sa précision)
    u.uDeepTime.value = (u.uDeepTime.value + dt) % 7200;
    this.sea.position.set(
      camera.x - DEEP_ORIGIN.x,
      camera.y + DEEP_ORIGIN.y,
      camera.z
    );
    this.blendWater(dt, camera, day);
    const { sight, sun } = this.now;
    const dark = 1 - Math.min(1, sun * (0.45 + 0.55 * day));
    u.uDeepKart.value.set(kart.x, kart.y, kart.z, 0.22 + dark * 1.35);
    const cu = camera.x - DEEP_ORIGIN.x;
    const cv = -camera.y - DEEP_ORIGIN.y;
    for (const tile of this.tiles) {
      const d = Math.hypot(tile.u - cu, tile.v - cv);
      tile.mesh.visible = d < sight * 2.1 + TILE_PX * 0.75;
      if (tile.small) {
        tile.small.visible = d < SMALL_FAR;
      }
    }
    for (const { chest, mesh } of this.chests) {
      mesh.visible = Math.hypot(chest.u - cu, chest.v - cv) < SMALL_FAR;
    }
    for (const { mesh, zone } of this.schools) {
      mesh.visible =
        Math.hypot(zone.u - cu, zone.v - cv) < sight * 2 + zone.r + 100;
    }
    this.moveTrail(dt, kart, speed);
  }

  private blendWater(dt: number, camera: Vector3, day: number) {
    const zone = deepZoneAt(
      camera.x - DEEP_ORIGIN.x,
      -camera.y - DEEP_ORIGIN.y
    );
    // (au-dessus de la fosse, l'eau reste claire : elle noircit en descendant)
    let sink = 1;
    let base = zone;
    if (zone.id === "fosse") {
      base = deepZone("carrefour");
      sink = Math.max(0, Math.min(1, (-camera.z - 210) / 190));
    }
    const k = this.settled ? 1 - Math.exp(-dt * 0.9) : 1;
    this.settled = true;
    const now = this.now;
    const to = (a: number, b: number) => a + (b - a) * sink;
    for (let c = 0; c < 3; c++) {
      now.water[c] += (to(base.water[c], zone.water[c]) - now.water[c]) * k;
    }
    now.sight += (to(base.sight, zone.sight) - now.sight) * k;
    now.sun += (to(base.sun, zone.sun) - now.sun) * k;
    const u = this.uniforms;
    const light = 0.36 + 0.64 * day;
    const [r, g, b] = now.water;
    u.uDeepWater.value.setRGB(r * light, g * light, b * light);
    const lift = 0.3 + 0.5 * now.sun;
    u.uDeepTop.value.setRGB(
      (r + (0.72 - r) * lift * 0.8) * light,
      (g + (0.97 - g) * lift) * light,
      (b + (1 - b) * lift) * light
    );
    u.uDeepLow.value.setRGB(
      r * light * 0.4,
      g * light * 0.52,
      b * light * 0.62
    );
    const s = now.sun * light;
    u.uDeepSun.value.setRGB(0.92 * s, 0.94 * s, 0.82 * s);
    const a = 0.3 + 0.7 * Math.min(1, s);
    u.uDeepAmbient.value.setRGB(0.4 * a, 0.52 * a, 0.64 * a);
    u.uDeepLook.value.set(now.sight, 620, 0.75 * s, s);
  }

  /** Les bulles du kart : plus il va vite, plus il en lâche */
  private moveTrail(dt: number, kart: Vector3, speed: number) {
    const home = this.trail.geometry.getAttribute(
      "deepHome"
    ) as BufferAttribute;
    const swim = this.trail.geometry.getAttribute(
      "deepSwim"
    ) as BufferAttribute;
    const time = this.uniforms.uDeepTime.value;
    let changed = false;
    for (let k = 0; k < TRAIL; k++) {
      if (this.ages[k] >= TRAIL_LIFE) {
        continue;
      }
      this.ages[k] += dt;
      if (this.ages[k] >= TRAIL_LIFE) {
        for (let c = 0; c < 6; c++) {
          swim.setX(k * 6 + c, 0);
        }
        changed = true;
      }
    }
    this.trailWait -= dt * (0.25 + Math.min(1.4, speed / 60));
    if (this.trailWait <= 0) {
      this.trailWait = 0.1;
      const k = this.trailNext;
      this.trailNext = (k + 1) % TRAIL;
      this.ages[k] = 0;
      const high = 34;
      const rise = high / TRAIL_LIFE;
      const phase = 1 - (((time * rise) / high) % 1);
      const size = 0.5 + ((k * 7) % 5) * 0.24;
      for (let c = 0; c < 6; c++) {
        home.setXYZW(
          k * 6 + c,
          kart.x - DEEP_ORIGIN.x + ((k * 13) % 7) - 3,
          kart.y + DEEP_ORIGIN.y + ((k * 5) % 7) - 3,
          kart.z + 2,
          phase
        );
        swim.setXYZW(k * 6 + c, size, high, rise, 1);
      }
      changed = true;
    }
    if (changed) {
      home.needsUpdate = true;
      swim.needsUpdate = true;
    }
  }

  dispose() {
    this.group.traverse((one) => {
      if (one instanceof Mesh) {
        (one.geometry as BufferGeometry).dispose();
      }
    });
    this.chestOpen?.dispose();
    this.chestShut?.dispose();
    for (const material of Object.values(this.materials)) {
      material.dispose();
    }
  }
}

function trailGeometry(): BufferGeometry {
  const geometry = new BufferGeometry();
  const n = TRAIL * 6;
  const corners = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1];
  const spots = new Float32Array(n * 3);
  const colors = new Uint8Array(n * 4);
  for (let k = 0; k < n; k++) {
    spots[k * 3] = corners[(k % 6) * 2];
    spots[k * 3 + 1] = corners[(k % 6) * 2 + 1];
    colors.set([215, 255, 255, 170], k * 4);
  }
  geometry.setAttribute("position", new BufferAttribute(spots, 3));
  geometry.setAttribute("deepColor", new BufferAttribute(colors, 4, true));
  geometry.setAttribute(
    "deepHome",
    new BufferAttribute(new Float32Array(n * 4), 4)
  );
  geometry.setAttribute(
    "deepSwim",
    new BufferAttribute(new Float32Array(n * 4), 4)
  );
  geometry.boundingSphere = new Sphere(new Vector3(), 1e6);
  return geometry;
}
