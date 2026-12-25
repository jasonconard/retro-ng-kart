/**
 * L'archipel dans le jeu (HubService) : la piste de chaque île construite, son sol, son
 * dessin, sa course ; et deux vues du ciel, le jeu en pause : la construction d'une île
 * (`at`), l'accueil des cinq emplacements. Ce qui se construit, s'achète, se choisit et
 * s'enregistre : archipel.service.ts.
 */
import { Fog, PerspectiveCamera, Scene, Vector3 } from "three";
import { prepareRibbon } from "../../world/antigravity";
import type { BoostPad, HubBoostPads } from "../hub-boost";
import type { HubDecks } from "../hub-decks";
import type { HubFeatures } from "../hub-features";
import type { TunnelTerrain } from "../hub-tunnels";
import type { HubRaceCourse } from "../race/hub-race-data";
import { BuildCamera, Eye, onPlane } from "./build-camera";
import { BuiltDecks } from "./built-decks";
import type { DecorView } from "./decor-tools";
import { PLOT_DOCKS, pier } from "./ferry";
import { FerryView } from "./ferry-view";
import { HOME_FOV, HomeCamera } from "./home-camera";
import { GRASS, LIQUID, Land, bareOf, heightOf, landOf } from "./land";
import { LandGhost } from "./land-ghost";
import type { LandView, Place } from "./land-tools";
import { Piece, Pose } from "./pieces";
import type { Shape } from "./shapes";
import { Aim, Loop, freeEnds } from "./track";
import { gridAt } from "./paint";
import { PLOTS } from "./plot";
import type { PlotsFar } from "./plot-far";
import { PIER_DIP, TrackStyle, trackDecks } from "./track-decks";
import { trackExtras, trackFeatures } from "./track-extras";
import { GhostTone, TrackGhost } from "./track-ghost";
import { PlotBase, levelHeight } from "./track-line";
import { finishOf, trackRace } from "./track-race";

/** L'heure du ciel pendant la construction, quelle que soit celle de l'île */
export const BUILD_HOUR = 11;
export const BUILD_WEATHER = "sunny";
/** La brume repoussée d'autant pendant la construction : l'île entière se voit */
const FOG_AWAY = 4;
/** De l'accueil, plus de brume du tout (px) */
const NO_FOG = 100_000;
/** Le champ de sa caméra (degrés), en largeur quand l'image est plus haute que large */
const FOV = 45;
/** Ce que l'île dépasse du point regardé : jamais au-delà de ce que voit la caméra */
const ISLAND_BEHIND = 950;

/** Ce qui fait vivre les pièces spéciales, les mêmes que sur l'île */
export interface TrackLife {
  pads: Pick<HubBoostPads, "lay">;
  features: Pick<HubFeatures, "setBuilt" | "building">;
}

/** Une île telle qu'elle est posée dans le jeu */
interface Stage {
  readonly base: PlotBase;
  /** Le sol montré (setLand) ; null : encore celui d'une île neuve */
  land: Land | null;
  /** La course de la boucle fermée, faite quand on la demande ; null : aucune */
  course: HubRaceCourse | null;
  /** La piste posée : son style, ses pièces ; ses tabliers tels que dessinés */
  track: { pieces: readonly Piece[]; style: TrackStyle };
  drawn: string;
  lively: string;
  pads: readonly BoostPad[];
}

export class HubArchipel implements LandView, DecorView {
  readonly view = new BuildCamera();
  /** La construction ouverte : sa caméra remplace celle du kart */
  building = false;
  /** L'accueil ouvert : les cinq emplacements vus de très haut */
  home = false;
  readonly homeView = new HomeCamera();
  /** L'île qu'on construit, où l'on court (son rang, plot.ts) */
  at = 0;
  /** Autant d'îles à soi */
  count = 0;
  private readonly stages: Stage[];
  private readonly built = new BuiltDecks();
  /** Ses courbes de niveau dessinées */
  private levels = false;
  private readonly ghost: TrackGhost;
  private readonly landGhost: LandGhost;
  /** Les bateaux de la navette */
  readonly ferry: FerryView;
  private readonly eye: Eye = { x: 0, y: 0, z: 0 };
  private readonly ray = new Vector3();
  /** La caméra du jeu, une fois passée au-dessus de l'île */
  private camera: PerspectiveCamera | null = null;

  constructor(
    scene: Scene,
    private readonly decks: HubDecks,
    private readonly terrain: TunnelTerrain,
    /** Le milieu de chaque emplacement */
    bases: readonly PlotBase[],
    private readonly life: TrackLife,
    /** Les îles vues de loin ; null : pas de relief lointain */
    readonly far: PlotsFar | null = null
  ) {
    this.stages = bases.map((base) => ({
      base,
      land: null,
      course: null,
      track: { pieces: [], style: "wood" },
      drawn: "",
      lively: "",
      pads: [],
    }));
    this.ghost = new TrackGhost(scene, this.base);
    this.landGhost = new LandGhost(scene, this.base);
    this.ferry = new FerryView(scene);
    terrain.built = this.built;
  }

  /** L'île de maintenant : son milieu, son sol, sa course */
  get base(): PlotBase {
    return this.stages[this.at].base;
  }

  get land(): Land {
    return this.landAt(this.at);
  }

  get course(): HubRaceCourse | null {
    return this.stages[this.at].course;
  }

  /** La vue du ciel : le jeu attend dessous, en plein jour */
  get aloft(): boolean {
    return this.building || this.home;
  }

  landAt(at: number): Land {
    return (this.stages[at].land ??= landOf(
      bareOf(this.stages[at].base.coast)
    ));
  }

  /** La course de l'île de cet id (plot.ts), si sa boucle est prête ; null : aucune */
  courseOf(id: string): HubRaceCourse | null {
    const at = PLOTS.findIndex((plot) => plot.id === id);
    return this.stages[at]?.course ?? null;
  }

  /** Autant d'îles à soi, dans l'ordre des emplacements : leur ponton, leur bateau */
  own(count: number) {
    const from = this.count;
    this.count = this.ferry.count = count;
    for (let k = from; k < count; k++) {
      this.layTrack(k);
    }
    for (let k = count; k < from; k++) {
      this.clear(k);
    }
  }

  /** Une île de moins (celles d'un ami remplacent les siennes) : sa piste, son ponton */
  private clear(at: number) {
    const stage = this.stages[at];
    this.decks.setBuilt(at, []);
    this.built.lay(at, []);
    this.life.features.setBuilt(at, null);
    stage.land = stage.course = null;
    stage.track = { pieces: [], style: "wood" };
    stage.drawn = stage.lively = "";
    stage.pads = [];
    this.life.pads.lay(this.stages.flatMap(({ pads }) => pads));
    this.far?.drop(at);
  }

  /** L'île de maintenant */
  select(at: number) {
    if (at === this.at) {
      return;
    }
    this.ghost.hide();
    this.landGhost.hide();
    this.at = at;
    this.ghost.base = this.landGhost.base = this.base;
    this.showLevels(this.levels);
  }

  /** La piste refaite : son sol, son dessin (l'arrivée de `course`), ses bouts libres */
  setTrack(pieces: readonly Piece[], style: TrackStyle, at = this.at) {
    this.stages[at].track = { pieces, style };
    this.layTrack(at);
    if (at === this.at) {
      this.ends(pieces);
    }
  }

  /** Le sol a changé : les rambardes, les piliers de la piste le suivent */
  layTrack(at = this.at) {
    if (at >= this.count) {
      return;
    }
    const stage = this.stages[at];
    const { base, course } = stage;
    const land = this.landAt(at);
    const { pieces, style } = stage.track;
    const decks = trackDecks(
      pieces,
      base,
      style,
      course && finishOf(course),
      (x, y) => {
        const wet = land.liquid[gridAt(x, y)] !== LIQUID.none;
        return base.h - GRASS + heightOf(land, x, y) - (wet ? PIER_DIP : 0);
      }
    );
    // (le ponton de la navette avec eux : il vient avec l'île)
    decks.push(pier(PLOT_DOCKS[at]));
    const extras = trackExtras(pieces, base);
    const drawn = JSON.stringify(decks);
    if (drawn !== stage.drawn) {
      stage.drawn = drawn;
      this.decks.setBuilt(
        at,
        decks,
        extras.ribbons.map((ribbon) => prepareRibbon(ribbon))
      );
      this.built.lay(at, decks);
    }
    // Les plaques, les pièges, les rubans de la piste, refaits s'ils ont changé
    const lively = JSON.stringify(extras);
    if (lively !== stage.lively) {
      stage.lively = lively;
      stage.pads = extras.pads;
      this.life.pads.lay(this.stages.flatMap(({ pads }) => pads));
      this.life.features.setBuilt(
        at,
        trackFeatures(extras, base, PLOTS[at].id)
      );
    }
  }

  /** La boucle d'une île prête à courir (`loop` null : ouverte ; false : refusée) */
  prepareRace(name: string, loop: Loop | null, at = this.at): boolean {
    const stage = this.stages[at];
    stage.course = loop
      ? trackRace(PLOTS[at].id, name, loop, stage.base)
      : null;
    return stage.course !== null;
  }

  /** L'accueil : les cinq emplacements */
  openHome() {
    this.close();
    this.home = true;
  }

  open(pieces: readonly Piece[]) {
    this.home = false;
    this.building = true;
    this.life.features.building = true;
    this.view.home();
    this.ends(pieces);
  }

  /** Les flèches des bouts libres de ces pièces */
  ends(pieces: readonly Piece[]) {
    this.ghost.free(this.building ? freeEnds(pieces) : []);
  }

  close() {
    this.building = this.home = false;
    this.life.features.building = false;
    this.ghost.hide();
    this.landGhost.hide();
  }

  hold(piece: Piece | null, tone: GhostTone = "ok") {
    this.ghost.hold(this.building ? piece : null, tone);
  }

  choose(piece: Piece | null) {
    this.ghost.choose(this.building ? piece : null);
  }

  /** Le sol d'une île a changé (HubService.setPlotLand) */
  setLand(at: number, land: Land) {
    this.stages[at].land = land;
    if (at === this.at) {
      this.showLevels(this.levels);
    }
  }

  showLevels(shown: boolean) {
    this.levels = shown;
    this.landGhost.levels(shown && this.building ? this.land : null);
  }

  holdShape(shape: Shape | null, bad = false) {
    this.landGhost.hold(this.building ? shape : null, bad, this.land);
  }

  chooseShape(shape: Shape | null) {
    this.landGhost.choose(this.building ? shape : null, this.land);
  }

  brushAt(place: Place | null, radius: number) {
    this.landGhost.brush(this.building ? place : null, radius, this.land);
  }

  holdDecor(outline: readonly Place[] | null, bad = false) {
    this.landGhost.outline(
      this.building ? outline : null,
      bad ? "bad" : "ok",
      this.land
    );
  }

  chooseDecor(outline: readonly Place[] | null) {
    this.landGhost.outline(this.building ? outline : null, "chosen", this.land);
  }

  /** Une pose de la piste, sur la carte : où poser le kart, son cap */
  place(pose: Pose): { x: number; y: number; h: number; rotation: number } {
    return {
      x: this.base.x + pose.x,
      y: this.base.y + pose.y,
      h: levelHeight(this.base, pose.level),
      rotation: pose.dir,
    };
  }

  /**
   * Ce que vise un point de l'image (-1 à 1, y vers le haut) : pour chaque niveau, le
   * point de l'île (px depuis son milieu) ; null : le ciel
   */
  aim(x: number, y: number): Aim | null {
    const { camera } = this;
    if (!camera) {
      return null;
    }
    const { position } = camera;
    camera.updateMatrixWorld();
    const ray = this.ray.set(x, y, 0.5).unproject(camera).sub(position);
    const eye = { x: position.x, y: -position.y, z: position.z };
    const way = { x: ray.x, y: -ray.y, z: ray.z };
    return (level) => {
      const at = onPlane(eye, way, levelHeight(this.base, level));
      return at && { x: at.x - this.base.x, y: at.y - this.base.y };
    };
  }

  /** Où se voit une pose de la piste dans l'image (-1 à 1) ; false : derrière */
  seen(pose: Pose, out: { x: number; y: number }): boolean {
    const { camera, base } = this;
    if (!camera) {
      return false;
    }
    const at = this.ray
      .set(base.x + pose.x, -(base.y + pose.y), levelHeight(base, pose.level))
      .project(camera);
    out.x = at.x;
    out.y = at.y;
    return at.z < 1;
  }

  /** L'île glissée sous le doigt, de tant de pixels d'une image haute de `height` */
  drag(dx: number, dy: number, height: number) {
    const { camera, view } = this;
    if (!camera) {
      return;
    }
    const tall =
      2 *
      Math.tan((camera.fov * Math.PI) / 360) *
      Math.min(view.distance, view.limit);
    const scale = tall / height;
    view.pan(
      -dx * scale,
      (dy * scale) / Math.sin((view.pitch * Math.PI) / 180)
    );
  }

  /** La caméra de la construction, de l'accueil, cette image ; false : fermés */
  film(camera: PerspectiveCamera, target: Vector3): boolean {
    if (this.home) {
      this.filmHome(camera, target);
      return true;
    }
    if (!this.building) {
      return false;
    }
    this.camera = camera;
    const { view, base } = this;
    view.limit = camera.far - ISLAND_BEHIND;
    const fov =
      camera.aspect >= 1
        ? FOV
        : (Math.atan(Math.tan((FOV * Math.PI) / 360) / camera.aspect) * 360) /
          Math.PI;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const eye = view.eye(base, this.eye);
    camera.position.set(eye.x, -eye.y, eye.z);
    target.set(base.x + view.x, -(base.y + view.y), base.h);
    camera.up.set(0, 0, 1);
    camera.lookAt(target);
    return true;
  }

  private filmHome(camera: PerspectiveCamera, target: Vector3) {
    if (camera.fov !== HOME_FOV) {
      camera.fov = HOME_FOV;
      camera.updateProjectionMatrix();
    }
    const { homeView } = this;
    const eye = homeView.eye(this.eye);
    camera.position.set(eye.x, -eye.y, eye.z);
    target.set(homeView.x, -homeView.y, 0);
    camera.up.set(0, 0, 1);
    camera.lookAt(target);
  }

  /**
   * Chaque image : les bateaux, les îles vues de loin (`x`, `y` la caméra, repères du
   * monde ; le relief proche va jusqu'à `hole` px, le lointain jusqu'à `range`)
   */
  update(x: number, y: number, hole: number, range: number) {
    const now = performance.now() / 1000;
    this.ferry.update(x, -y, now);
    this.far?.update(x, y, this.home ? 0 : hole, range, now);
  }

  /** La brume au loin, à chaque image */
  thin(fog: Fog) {
    if (this.home) {
      fog.near = NO_FOG;
      fog.far = 2 * NO_FOG;
    } else if (this.building) {
      fog.near *= FOG_AWAY;
      fog.far *= FOG_AWAY;
    }
  }

  dispose() {
    this.close();
    for (let k = 0; k < this.count; k++) {
      this.decks.setBuilt(k, []);
      this.life.features.setBuilt(k, null);
    }
    this.terrain.built = null;
    this.life.pads.lay([]);
    this.far?.dispose();
    this.ghost.dispose();
    this.landGhost.dispose();
    this.ferry.dispose();
  }
}
