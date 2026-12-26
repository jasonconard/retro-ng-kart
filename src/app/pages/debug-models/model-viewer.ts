import {
  Box3,
  BufferGeometry,
  Color,
  ColorManagement,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearSRGBColorSpace,
  Material,
  Matrix4,
  Mesh,
  Object3D,
  PerspectiveCamera,
  Scene,
  Sphere,
  Vector3,
} from "three";
import type * as ThreeWebGPU from "three/webgpu";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  PropMaterials,
  PropPlacer,
  farSplits,
  hasFarModel,
  propTints,
} from "../../engine/hub/hub-props";
import {
  setHubBiomeCount,
  setHubGround,
  setHubLight,
} from "../../engine/hub/hub-light";
import { applyHubPalettes, updateHubStyle } from "../../engine/hub/hub-style";
import { createSkyState, skyAt } from "../../engine/hub/time-of-day";
import { HubWind, advanceHubTime } from "../../engine/hub/hub-wind";
import { HubKartLights } from "../../engine/hub/hub-kart3d";
import { keepCompiled } from "../../engine/hub/hub-compile";
import { toonify } from "../../engine/hub/boss/wukong-view";
import { Kart3d } from "../../engine/kart3d/kart3d";
import {
  LowPolyBuilder,
  LowPolyModel,
  PropBuilder,
} from "../../engine/world/lowpoly";
import { MotionBlur } from "../../engine/render/motion-blur";
import {
  adaptPointsForWebGPU,
  createRenderer,
} from "../../engine/render/renderer-factory";
import type { Settings } from "../../shared/services/settings.service";
import { KITS, ModelEntry, PILOT_DETAILS } from "./model-inventory";
import { ISLAND_BIOMES } from "./models-index";
import { DisplayOptions, outlinesOn, profileOf } from "./display-options";

/*
 * La visionneuse de /debug/models : le rendu de l'île, rien de dupliqué — son moteur
 * (WebGPURenderer, WebGPU ou son repli WebGL 2), ses matériaux TSL (hubLit et les
 * extensions des décors : PropMaterials de hub-props.ts), sa lumière de l'heure
 * (setHubLight, skyAt), le style dessiné (updateHubStyle, les palettes des biomes),
 * la passe des contours dans sa cible comme l'écran (MotionBlur : outline.ts,
 * screen-like-target.ts), le vent et l'horloge des animations, les lumières des karts
 * (HubKartLights). Les décors posés comme sur l'île (PropPlacer : variante, teinte,
 * biome). Les matériaux d'une vue préparés en une fois (compileAsync) avant d'être
 * montrés ; tout libéré en quittant la page.
 */

// (comme l'île : ses couleurs telles qu'écrites, la sortie linéaire ; hub.service.ts)
ColorManagement.enabled = false;

/** Le sol neutre (gris clair) */
const NEUTRAL_GROUND: readonly [number, number, number] = [0.6, 0.58, 0.55];
/** Le sol s'étend à tant de fois le rayon de la vue */
const GROUND_REACH = 6;
/** L'écart entre deux modèles côte à côte (part de leur rayon) */
const GRID_GAP = 0.25;

/** Un objet montré : ce qu'il compte, comment le libérer */
interface Shown {
  object: Object3D;
  triangles: number;
  dispose: () => void;
  /** Mis à jour à chaque image (un kart : son pilote) */
  update?: (dt: number) => void;
}

/** Ce que la vue montre (le panneau d'informations) */
export interface ViewInfo {
  triangles: number;
  objects: number;
  /** Les matériaux préparés en (ms) */
  compileMs: number;
  /** Ce qui n'a pas pu se construire */
  failed: string[];
}

/** Ce qu'une vue montre : un modèle par élément, sa variante, proche ou lointain */
export interface ViewItem {
  entry: ModelEntry;
  variant: number;
  far: boolean;
}

const triangleCount = (geometry: BufferGeometry) =>
  (geometry.index?.count ?? geometry.getAttribute("position").count) / 3;

export class ModelViewer {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(45, 1, 0.1, 10_000);
  private readonly controls: OrbitControls;
  private readonly sky = createSkyState();
  private readonly wind = new HubWind();
  private readonly kartLights: HubKartLights;
  private readonly placer = new PropPlacer();
  private readonly loader = new GLTFLoader();
  private readonly bossMaterials = new Map<string, Material>();
  private readonly ground: InstancedMesh;
  private readonly content = new Group();
  private materials: PropMaterials;
  private lighter: boolean;
  private shown: Shown[] = [];
  private frame = new Sphere(new Vector3(), 50);
  private showing = 0;
  private primed = false;
  private last = performance.now();
  private resize: ResizeObserver | null = null;
  private wireframe = false;
  private disposed = false;
  /** Les images dessinées (la console) */
  frames = 0;

  private constructor(
    private readonly renderer: ThreeWebGPU.WebGPURenderer,
    private readonly webgpu: typeof ThreeWebGPU,
    private readonly blur: MotionBlur,
    readonly backend: string,
    private options: DisplayOptions,
    private settings: Settings
  ) {
    this.lighter = profileOf(options, settings).lighterFar;
    this.materials = new PropMaterials(this.lighter);
    this.camera.up.set(0, 0, 1);
    this.camera.position.set(80, -120, 70);
    this.controls = new OrbitControls(this.camera, renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.kartLights = new HubKartLights(this.scene);
    this.ground = this.makeGround();
    this.scene.add(this.ground, this.content);
  }

  /**
   * La visionneuse dans ce canevas : le moteur de l'île, ses matériaux TSL installés,
   * les emplacements des biomes de l'île et leurs palettes (avant toute compilation)
   */
  static async create(
    canvas: HTMLCanvasElement,
    options: DisplayOptions,
    settings: Settings
  ): Promise<ModelViewer> {
    const [{ renderer, used, webgpu }, tsl] = await Promise.all([
      createRenderer({
        choice: settings.renderer,
        canvas,
        alpha: false,
        antialias: settings.antialias,
        powerPreference: "high-performance",
        stencil: true,
      }),
      import("../../engine/hub/tsl"),
    ]);
    tsl.installHubNodeMaterials();
    keepCompiled(renderer);
    renderer.outputColorSpace = LinearSRGBColorSpace;
    // (les biomes de l'île à leurs emplacements, leurs palettes ; pas de météo)
    setHubBiomeCount(ISLAND_BIOMES.length);
    applyHubPalettes(ISLAND_BIOMES.map(([id]) => id));
    ISLAND_BIOMES.forEach((_, b) => setHubGround(b, 0, 0, NO_COVER));
    const blur = new MotionBlur(webgpu, renderer);
    const viewer = new ModelViewer(
      renderer,
      webgpu,
      blur,
      used,
      options,
      settings
    );
    viewer.watchSize(canvas);
    void renderer.setAnimationLoop(() => viewer.draw());
    // (la console : debugModels.renderer, .scene...)
    (globalThis as { debugModels?: ModelViewer }).debugModels = viewer;
    return viewer;
  }

  /** Les options changées : des uniformes, sauf le profil léger et le fil de fer */
  setOptions(options: DisplayOptions, settings: Settings) {
    this.options = options;
    this.settings = settings;
    this.applyPixelRatio();
    if (options.wireframe !== this.wireframe) {
      this.wireframe = options.wireframe;
      this.applyWireframe();
    }
    this.paintGround();
    for (const { object } of this.shown) {
      this.setBiome(object);
    }
  }

  /** Le profil léger changé (ses modèles lointains, ses modèles proches) */
  needsRebuild(options: DisplayOptions, settings: Settings): boolean {
    return profileOf(options, settings).lighterFar !== this.lighter;
  }

  /**
   * Montre ces modèles (un seul au centre, ou côte à côte) : construits, leurs
   * matériaux préparés en une fois, puis posés et cadrés. Une vue plus récente
   * l'emporte (celle-ci abandonnée)
   */
  async show(items: readonly ViewItem[]): Promise<ViewInfo | null> {
    const id = ++this.showing;
    const lighter = profileOf(this.options, this.settings).lighterFar;
    if (lighter !== this.lighter) {
      this.clear();
      this.materials.dispose();
      this.lighter = lighter;
      this.materials = new PropMaterials(lighter);
      this.ground.material = this.materials.base;
    }
    const failed: string[] = [];
    const built: Shown[] = [];
    for (const item of items) {
      try {
        const one = await this.build(item);
        if (one) {
          built.push(one);
        } else {
          failed.push(item.entry.name);
        }
      } catch (error) {
        console.warn(`Modèle ${item.entry.id}`, error);
        failed.push(item.entry.name);
      }
      if (id !== this.showing) {
        for (const one of built) {
          one.dispose();
        }
        return null;
      }
    }
    const staging = new Group();
    for (const one of built) {
      staging.add(one.object);
      this.setBiome(one.object);
    }
    this.layout(built);
    if (this.wireframe) {
      this.applyWireframe(staging);
    }
    adaptPointsForWebGPU(staging, this.webgpu);
    // (tous leurs matériaux préparés ensemble, hors de la scène : rien à compiler
    // pendant les images ; la première fois, la passe des contours aussi)
    const start = performance.now();
    if (this.primed) {
      await this.renderer
        .compileAsync(staging, this.camera, this.scene)
        .catch(() => undefined);
    } else {
      this.scene.add(staging);
      await this.blur.prime(this.renderer, this.scene, this.camera);
      staging.removeFromParent();
      this.primed = true;
    }
    const compileMs = Math.round(performance.now() - start);
    if (id !== this.showing || this.disposed) {
      for (const one of built) {
        one.dispose();
      }
      return null;
    }
    this.clear();
    this.shown = built;
    for (const one of built) {
      this.content.add(one.object);
    }
    this.reframe();
    return {
      triangles: built.reduce((sum, one) => sum + one.triangles, 0),
      objects: built.length,
      compileMs,
      failed,
    };
  }

  /** La caméra recadrée sur ce qui est montré */
  reframe() {
    const box = new Box3();
    for (const { object } of this.shown) {
      box.union(boxOf(object));
    }
    if (box.isEmpty()) {
      box.set(new Vector3(-20, -20, 0), new Vector3(20, 20, 30));
    }
    box.getBoundingSphere(this.frame);
    const radius = Math.max(0.5, this.frame.radius);
    // (la plus étroite des deux ouvertures : une vue en hauteur sur tablette)
    const halfY = (this.camera.fov * Math.PI) / 360;
    const halfX = Math.atan(Math.tan(halfY) * this.camera.aspect);
    const distance = radius / Math.sin(Math.min(halfX, halfY));
    const direction = new Vector3(0.55, -1, 0.6).normalize();
    this.controls.target.copy(this.frame.center);
    this.camera.position
      .copy(this.frame.center)
      .addScaledVector(direction, distance * 1.05);
    this.camera.near = Math.max(0.01, radius / 200);
    this.camera.far = radius * 60 + distance * 4;
    this.camera.updateProjectionMatrix();
    this.controls.maxDistance = distance * 8;
    this.controls.update();
    const reach = Math.max(radius * GROUND_REACH, 40);
    this.ground.scale.set(reach, reach, 1);
    this.ground.position.set(this.frame.center.x, this.frame.center.y, 0);
    this.ground.updateMatrixWorld();
  }

  dispose() {
    this.disposed = true;
    this.showing++;
    delete (globalThis as { debugModels?: ModelViewer }).debugModels;
    void this.renderer.setAnimationLoop(null);
    this.resize?.disconnect();
    this.controls.dispose();
    this.clear();
    this.kartLights.dispose();
    this.ground.geometry.dispose();
    this.ground.dispose();
    this.materials.dispose();
    for (const material of this.bossMaterials.values()) {
      material.dispose();
    }
    this.blur.dispose();
    this.renderer.dispose();
  }

  // ---- building ----

  private async build(item: ViewItem): Promise<Shown | null> {
    const { entry } = item;
    switch (entry.kind) {
      case "prop": {
        return this.buildProp(item);
      }
      case "kit": {
        return this.buildKit(entry.key);
      }
      case "kart": {
        return entry.look ? this.buildKart(entry.look, item) : null;
      }
      case "boss": {
        return this.buildBoss(entry.key);
      }
    }
  }

  /** Un décor de l'île, comme sur l'île : son maillage, son matériau, sa variante */
  private buildProp({ entry, variant, far }: ViewItem): Shown | null {
    const type = entry.key;
    const useFar = far && hasFarModel(type, this.lighter);
    const own =
      entry.split && (!useFar || farSplits(type, this.lighter))
        ? variant
        : undefined;
    const mesh = this.materials.mesh(type, 1, useFar, own);
    if (!mesh) {
      return null;
    }
    mesh.userData["debugProp"] = { type, hue: variant };
    this.placeProp(mesh, type, variant);
    return {
      object: mesh,
      triangles: triangleCount(mesh.geometry),
      dispose: () => {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.dispose();
      },
    };
  }

  /** Un élément d'un kit des courses (world/props), dans le matériau de base de l'île */
  private buildKit(key: string): Shown | null {
    const build = KITS.map(([, , kit]) => kit[key]).find(Boolean);
    if (!build) {
      return null;
    }
    const made = kitMesh(build, key, false) ?? kitMesh(build, key, true);
    if (!made) {
      return null;
    }
    (made.material as Material).dispose();
    const geometry = made.geometry;
    geometry.setAttribute(
      "hubBiome",
      new InstancedBufferAttribute(new Float32Array(1), 1)
    );
    const mesh = new InstancedMesh(geometry, this.materials.base, 1);
    mesh.userData["debugProp"] = { type: key, hue: 0 };
    this.placeProp(mesh, key, 0);
    return {
      object: mesh,
      triangles: triangleCount(geometry),
      dispose: () => {
        mesh.removeFromParent();
        geometry.dispose();
        mesh.dispose();
      },
    };
  }

  /** Un kart (véhicule, pilote, roues, accessoire), tourné z en haut comme sur l'île ;
   * `variant` : son modèle et celui de son pilote (PILOT_DETAILS) ; `far` : vu de loin */
  private async buildKart(
    look: ModelEntry["look"] & object,
    { variant, far }: ViewItem
  ): Promise<Shown> {
    const kart = await Kart3d.create(look, PILOT_DETAILS[variant]);
    if (!kart) {
      throw new Error(`véhicule ${look.vehicle} introuvable`);
    }
    const still = { speed: 0, steer: 0, boost: 0 };
    kart.update(0, still, undefined, far);
    const upright = new Group();
    upright.rotation.x = Math.PI / 2;
    upright.add(kart.group);
    const holder = new Group();
    holder.add(upright);
    return {
      object: holder,
      triangles: trianglesOf(holder),
      update: (dt) => kart.update(dt, still, undefined, far),
      dispose: () => {
        holder.removeFromParent();
        kart.dispose();
      },
    };
  }

  /** Un modèle du boss (.glb), ses matériaux toon (wukong-view.ts) */
  private async buildBoss(key: string): Promise<Shown> {
    const gltf = await this.loader.loadAsync(`assets/models/${key}.glb`);
    const model = gltf.scene;
    toonify(model, this.bossMaterials);
    const holder = new Group();
    model.rotation.x = Math.PI / 2;
    holder.add(model);
    return {
      object: holder,
      triangles: trianglesOf(holder),
      dispose: () => {
        holder.removeFromParent();
        model.traverse((child) => (child as Mesh).geometry?.dispose());
      },
    };
  }

  /** Un décor posé à l'origine (déplacé ensuite par layout), comme sur l'île */
  private placeProp(
    mesh: InstancedMesh,
    type: string,
    hue: number,
    x = 0,
    y = 0
  ) {
    this.placer.set(
      mesh,
      0,
      { type: 0, x, y, scale: 1, rotation: 0, hue },
      // (PropPlacer pose le pied 0,5 sous le sol : ici sur le sol, z 0)
      0.5,
      this.biomeIndex(type),
      propTints(type)
    );
    PropPlacer.commit(mesh, 1);
  }

  // ---- the view ----

  /** Les modèles côte à côte, en rangées (un seul : au centre) */
  private layout(built: Shown[]) {
    if (built.length <= 1) {
      return;
    }
    const sizes = built.map(({ object }) => {
      const box = boxOf(object);
      return {
        radius: Math.max(1, box.getSize(new Vector3()).length() / 2),
        center: box.getCenter(new Vector3()),
      };
    });
    const area = sizes.reduce((sum, s) => sum + (2 * s.radius) ** 2, 0);
    const width = Math.sqrt(area) * 1.3;
    let x = 0;
    let y = 0;
    let row = 0;
    built.forEach(({ object }, i) => {
      const { radius, center } = sizes[i];
      const size = radius * 2 * (1 + GRID_GAP);
      if (x > 0 && x + size > width) {
        x = 0;
        y -= row;
        row = 0;
      }
      this.moveTo(object, x + size / 2 - center.x, y - size / 2 - center.y);
      x += size;
      row = Math.max(row, size);
    });
  }

  private moveTo(object: Object3D, x: number, y: number) {
    const prop = object.userData["debugProp"] as
      { type: string; hue: number } | undefined;
    if (prop && object instanceof InstancedMesh) {
      // (an instance: its matrix, its foot where the shaders read it)
      this.placeProp(object, prop.type, prop.hue, x, -y);
    } else {
      object.position.set(x, y, 0);
    }
    object.updateMatrixWorld(true);
  }

  private biomeIndex(type: string): number {
    const chosen =
      this.options.biome ??
      this.shownBiome(type) ??
      (this.options.ground === "biome" ? "meadow" : null);
    const index = ISLAND_BIOMES.findIndex(([id]) => id === chosen);
    return Math.max(0, index < 0 ? MEADOW : index);
  }

  /** Les biomes des modèles montrés (leur biome principal sur l'île) */
  private readonly biomes = new Map<string, string | null>();

  /** Le biome principal d'un type (noté par la page : setEntryBiome) */
  private shownBiome(type: string): string | null {
    return this.biomes.get(type) ?? null;
  }

  /** Le biome principal d'un modèle (sa palette par défaut) */
  setEntryBiome(entry: ModelEntry) {
    this.biomes.set(entry.key, entry.biome);
  }

  /** Le biome des options sur un décor montré (sa palette, sa couverture) */
  private setBiome(object: Object3D) {
    const prop = object.userData["debugProp"] as
      { type: string; hue: number } | undefined;
    if (!(object instanceof InstancedMesh) || !prop) {
      return;
    }
    const attribute = object.geometry.getAttribute(
      "hubBiome"
    ) as InstancedBufferAttribute;
    (attribute.array as Float32Array)[0] = this.biomeIndex(prop.type);
    attribute.needsUpdate = true;
  }

  /** Le sol : un disque à facettes, éclairé comme les décors (sa couleur : instance) */
  private makeGround(): InstancedMesh {
    const segments = 36;
    const positions: number[] = [];
    const colors: number[] = [];
    for (let k = 0; k < segments; k++) {
      const a = (k / segments) * Math.PI * 2;
      const b = ((k + 1) / segments) * Math.PI * 2;
      positions.push(
        0,
        0,
        0,
        Math.cos(a),
        Math.sin(a),
        0,
        Math.cos(b),
        Math.sin(b),
        0
      );
      colors.push(1, 1, 1, 1, 1, 1, 1, 1, 1);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    geometry.setAttribute(
      "hubBiome",
      new InstancedBufferAttribute(new Float32Array(1), 1)
    );
    const ground = new InstancedMesh(geometry, this.materials.base, 1);
    ground.instanceColor = new InstancedBufferAttribute(
      new Float32Array(3).fill(1),
      3
    );
    ground.frustumCulled = false;
    this.paintGround(ground);
    return ground;
  }

  /** Le sol neutre, du biome choisi, ou aucun */
  private paintGround(ground = this.ground) {
    const choice = this.options.ground;
    ground.visible = choice !== "none";
    const biome = this.options.biome ?? this.firstBiome() ?? "meadow";
    const index = ISLAND_BIOMES.findIndex(([id]) => id === biome);
    const color =
      choice === "biome" && index >= 0
        ? ISLAND_BIOMES[index][2].map((c) => c / 255)
        : NEUTRAL_GROUND;
    ground.instanceColor?.set(color, 0);
    if (ground.instanceColor) {
      ground.instanceColor.needsUpdate = true;
    }
    const attribute = ground.geometry.getAttribute(
      "hubBiome"
    ) as InstancedBufferAttribute;
    (attribute.array as Float32Array)[0] =
      choice === "biome" ? Math.max(0, index) : MEADOW;
    attribute.needsUpdate = true;
  }

  private firstBiome(): string | null {
    for (const { object } of this.shown) {
      const prop = object.userData["debugProp"] as { type: string } | undefined;
      const biome = prop ? this.shownBiome(prop.type) : null;
      if (biome) {
        return biome;
      }
    }
    return null;
  }

  /** Le fil de fer sur les matériaux montrés (un changement de pipeline : compilé) */
  private applyWireframe(root: Object3D = this.content) {
    root.traverse((child) => {
      const mesh = child as Mesh;
      if (!mesh.isMesh) {
        return;
      }
      const materials = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      for (const material of materials) {
        const wired = material as Material & { wireframe?: boolean };
        if ("wireframe" in wired && wired.wireframe !== this.wireframe) {
          wired.wireframe = this.wireframe;
          wired.needsUpdate = true;
        }
      }
    });
  }

  private applyPixelRatio() {
    const profile = profileOf(this.options, this.settings);
    this.renderer.setPixelRatio(
      Math.min(globalThis.devicePixelRatio || 1, profile.pixelRatio)
    );
  }

  private watchSize(canvas: HTMLCanvasElement) {
    const fit = () => {
      const width = Math.max(1, canvas.clientWidth);
      const height = Math.max(1, canvas.clientHeight);
      this.applyPixelRatio();
      this.renderer.setSize(width, height, false);
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    };
    fit();
    this.resize = new ResizeObserver(fit);
    this.resize.observe(canvas);
  }

  private clear() {
    for (const one of this.shown) {
      one.dispose();
    }
    this.shown = [];
  }

  /** Une image : la lumière de l'heure, le style, le vent, la passe des contours */
  private draw() {
    if (this.disposed) {
      return;
    }
    this.frames++;
    // (l'écran : une compilation peut avoir laissé une cible)
    this.renderer.setRenderTarget(null);
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const { hour, animate, drawStyle } = this.options;
    const sky = skyAt(hour, this.sky);
    setHubLight(sky);
    updateHubStyle(hour, drawStyle);
    if (animate) {
      advanceHubTime(dt, hour);
      this.wind.update(dt, 0, hour);
      for (const one of this.shown) {
        one.update?.(dt);
      }
    }
    this.kartLights.update(this.frame.center);
    this.scene.background = sky.skyHorizon;
    this.controls.update();
    this.blur.setOutline(
      outlinesOn(this.options, this.settings),
      this.camera,
      sky.night
    );
    this.blur.render(this.renderer, 0, () =>
      this.renderer.render(this.scene, this.camera)
    );
  }
}

/** Pas de couverture (neige, sable) sur les biomes : le modèle tel quel */
const NO_COVER = new Color(1, 1, 1);
/** La prairie : le biome du sol neutre */
const MEADOW = Math.max(
  0,
  ISLAND_BIOMES.findIndex(([id]) => id === "meadow")
);

/**
 * Un élément de kit construit seul ; `line` : posé le long d'une ligne de 80 px (les
 * murs, rails, filets tracés entre des poteaux : `points`, `tops`, `feet`)
 */
function kitMesh(build: PropBuilder, key: string, line: boolean): Mesh | null {
  const builder = new LowPolyBuilder(() => 0, key.length * 31);
  builder.albedo = true;
  const model: LowPolyModel = { type: key, x: 0, y: 0 };
  if (line) {
    model.points = [
      [-40, 0],
      [0, 0],
      [40, 0],
    ];
    model.tops = [20, 20, 20];
    model.feet = [0, 0, 0];
  }
  try {
    build(builder, [0, 0, 0], 1, -Math.PI / 2, model);
    return builder.mesh();
  } catch {
    return null;
  }
}

/** La boîte d'un objet (un décor : celle de son modèle à sa place) */
function boxOf(object: Object3D): Box3 {
  object.updateMatrixWorld(true);
  if (object instanceof InstancedMesh) {
    const geometry = object.geometry;
    geometry.computeBoundingBox();
    const box = geometry.boundingBox?.clone() ?? new Box3();
    const matrix = new Matrix4();
    object.getMatrixAt(0, matrix);
    return box.applyMatrix4(matrix).applyMatrix4(object.matrixWorld);
  }
  // (ce qui se voit seulement : pas les flammes, le néon, les traînées éteints)
  const box = new Box3();
  object.traverseVisible((child) => {
    const mesh = child as Mesh;
    if (mesh.isMesh && mesh.geometry) {
      mesh.geometry.computeBoundingBox();
      const own = mesh.geometry.boundingBox;
      if (own) {
        box.union(own.clone().applyMatrix4(mesh.matrixWorld));
      }
    }
  });
  return box;
}

/** Les triangles dessinés (le modèle de loin d'un pilote, caché, ne compte pas) */
function trianglesOf(root: Object3D): number {
  let count = 0;
  root.traverseVisible((child) => {
    const mesh = child as Mesh;
    if (mesh.isMesh && mesh.geometry) {
      count += triangleCount(mesh.geometry);
    }
  });
  return count;
}
