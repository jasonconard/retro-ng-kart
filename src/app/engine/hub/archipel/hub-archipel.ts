/**
 * L'archipel dans le jeu (HubService) : la piste d'une île construite, son sol, son
 * dessin, sa course ; et le mode construction, une caméra du ciel sur l'île en pause.
 * Ce qui se construit, se choisit et s'enregistre : archipel.service.ts.
 */
import { Fog, PerspectiveCamera, Scene, Vector3 } from "three";
import { prepareRibbon } from "../../world/antigravity";
import type { HubBoostPads } from "../hub-boost";
import type { HubDecks } from "../hub-decks";
import type { HubFeatures } from "../hub-features";
import { PlatformSet } from "../hub-platforms";
import type { TunnelTerrain } from "../hub-tunnels";
import type { HubRaceCourse } from "../race/hub-race-data";
import { BuildCamera, Eye, onPlane } from "./build-camera";
import type { DecorView } from "./decor-tools";
import { FerryView } from "./ferry-view";
import { BARE, GRASS, LIQUID, Land, heightOf, landOf } from "./land";
import { LandGhost } from "./land-ghost";
import type { LandView, Place } from "./land-tools";
import { Piece, Pose } from "./pieces";
import type { Shape } from "./shapes";
import { Aim, Loop, freeEnds } from "./track";
import { gridAt } from "./paint";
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
/** Le champ de sa caméra (degrés), en largeur quand l'image est plus haute que large */
const FOV = 45;
/** Ce que l'île dépasse du point regardé : jamais au-delà de ce que voit la caméra */
const ISLAND_BEHIND = 950;

/** Ce qui fait vivre les pièces spéciales, les mêmes que sur l'île */
export interface TrackLife {
  pads: Pick<HubBoostPads, "lay">;
  features: Pick<HubFeatures, "setBuilt" | "building">;
}

export class HubArchipel implements LandView, DecorView {
  readonly view = new BuildCamera();
  /** La construction ouverte : sa caméra remplace celle du kart */
  building = false;
  /** La course de la boucle fermée, faite quand on la demande ; null : aucune */
  course: HubRaceCourse | null = null;
  /** Le sol montré (setLand) */
  land: Land = landOf(BARE);
  /** Ses courbes de niveau dessinées */
  private levels = false;
  private readonly ghost: TrackGhost;
  private readonly landGhost: LandGhost;
  /** La piste posée : son style, ses pièces ; ses tabliers tels que dessinés */
  private track: { pieces: readonly Piece[]; style: TrackStyle } | null = null;
  private drawn = "";
  private lively = "";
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
    readonly base: PlotBase,
    private readonly life: TrackLife
  ) {
    this.ghost = new TrackGhost(scene, base);
    this.landGhost = new LandGhost(scene, base);
    this.ferry = new FerryView(scene);
  }

  /** La piste refaite : son sol, son dessin (l'arrivée de `course`), ses bouts libres */
  setTrack(pieces: readonly Piece[], style: TrackStyle) {
    this.track = { pieces, style };
    this.layTrack();
    this.ends(pieces);
  }

  /** Le sol a changé : les rambardes, les piliers de la piste le suivent */
  layTrack() {
    if (!this.track) {
      return;
    }
    const { base, course, land } = this;
    const { pieces, style } = this.track;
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
    const drawn = JSON.stringify(decks);
    if (drawn !== this.drawn) {
      this.drawn = drawn;
      const { ribbons } = trackExtras(pieces, base);
      this.decks.setBuilt(
        decks,
        ribbons.map((ribbon) => prepareRibbon(ribbon))
      );
      this.terrain.built = decks.length > 0 ? new PlatformSet([], decks) : null;
    }
    this.enliven(pieces);
  }

  /** Les plaques, les pièges, les rubans de la piste, refaits s'ils ont changé */
  private enliven(pieces: readonly Piece[]) {
    const { base, life } = this;
    const extras = trackExtras(pieces, base);
    const lively = JSON.stringify(extras);
    if (lively !== this.lively) {
      this.lively = lively;
      life.pads.lay(extras.pads);
      life.features.setBuilt(trackFeatures(extras, base));
    }
  }

  /** La boucle prête à courir (null : ouverte, ou refusée) */
  prepareRace(id: string, name: string, loop: Loop | null): boolean {
    this.course = loop ? trackRace(id, name, loop, this.base) : null;
    return this.course !== null;
  }

  open(pieces: readonly Piece[]) {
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
    this.building = false;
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

  /** Le sol a changé (HubService.setPlotLand) */
  setLand(land: Land) {
    this.land = land;
    this.showLevels(this.levels);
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

  /** La caméra de la construction cette image ; false : fermée */
  film(camera: PerspectiveCamera, target: Vector3): boolean {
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

  /** La brume au loin, à chaque image */
  clear(fog: Fog) {
    if (this.building) {
      fog.near *= FOG_AWAY;
      fog.far *= FOG_AWAY;
    }
  }

  dispose() {
    this.close();
    this.decks.setBuilt([]);
    this.terrain.built = null;
    this.life.pads.lay([]);
    this.life.features.setBuilt(null);
    this.ghost.dispose();
    this.landGhost.dispose();
    this.ferry.dispose();
  }
}
