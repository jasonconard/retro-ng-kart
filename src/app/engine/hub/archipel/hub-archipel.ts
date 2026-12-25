/**
 * L'archipel dans le jeu (HubService) : la piste d'une île construite, son sol, son
 * dessin, sa course ; et le mode construction, une caméra du ciel sur l'île en pause.
 * Ce qui se construit, se choisit et s'enregistre : archipel.service.ts.
 */
import { Fog, Object3D, PerspectiveCamera, Scene, Vector3 } from "three";
import type { HubDecks } from "../hub-decks";
import { PlatformSet } from "../hub-platforms";
import type { TunnelTerrain } from "../hub-tunnels";
import type { HubRaceCourse } from "../race/hub-race-data";
import { BuildCamera, Eye, onPlane } from "./build-camera";
import { Piece, Pose } from "./pieces";
import { offShore } from "./plot-shape";
import { Loop, freeEnds } from "./track";
import { TrackStyle, trackDecks } from "./track-decks";
import { GhostTone, TrackGhost } from "./track-ghost";
import { PlotBase, levelHeight } from "./track-line";
import { trackRace } from "./track-race";

/** La brume repoussée d'autant pendant la construction : l'île entière se voit */
const FOG_AWAY = 4;
/** Le champ de sa caméra (degrés), en largeur quand l'image est plus haute que large */
const FOV = 45;
/** Ce que l'île dépasse du point regardé : jamais au-delà de ce que voit la caméra */
const ISLAND_BEHIND = 950;
/** Où le kart attend : la plage du sud, à cette distance de l'eau (px) */
const QUAY_BACK = 14;

export class HubArchipel {
  readonly view = new BuildCamera();
  /** La construction ouverte : sa caméra remplace celle du kart */
  building = false;
  /** La course de la boucle fermée, faite quand on la demande ; null : aucune */
  course: HubRaceCourse | null = null;
  private readonly ghost: TrackGhost;
  private readonly eye: Eye = { x: 0, y: 0, z: 0 };
  private readonly ray = new Vector3();

  constructor(
    scene: Scene,
    private readonly decks: HubDecks,
    private readonly terrain: TunnelTerrain,
    readonly base: PlotBase
  ) {
    this.ghost = new TrackGhost(scene, base);
  }

  /** Ce qui ne sert qu'en construisant : préparé au chargement (HubService.warm) */
  get objects(): Object3D[] {
    return this.ghost.meshes;
  }

  /** La plage où le kart arrive (px de la carte) */
  get quay(): { x: number; y: number } {
    const at = offShore(Math.PI / 2, -QUAY_BACK);
    return { x: this.base.x + at.x, y: this.base.y + at.y };
  }

  /** La piste refaite : son sol, son dessin, ses bouts libres */
  setTrack(pieces: readonly Piece[], style: TrackStyle) {
    const decks = trackDecks(pieces, this.base, style);
    this.decks.setBuilt(decks);
    this.terrain.built = decks.length > 0 ? new PlatformSet([], decks) : null;
    this.course = null;
    this.ghost.free(this.building ? freeEnds(pieces) : []);
  }

  /** La boucle prête à courir (null : ouverte, ou refusée) */
  prepareRace(id: string, name: string, loop: Loop | null): boolean {
    this.course = loop ? trackRace(id, name, loop, this.base) : null;
    return this.course !== null;
  }

  open(pieces: readonly Piece[]) {
    this.building = true;
    this.view.home();
    this.ghost.free(freeEnds(pieces));
  }

  close() {
    this.building = false;
    this.ghost.hide();
  }

  hold(piece: Piece | null, tone: GhostTone = "ok") {
    this.ghost.hold(this.building ? piece : null, tone);
  }

  choose(piece: Piece | null) {
    this.ghost.choose(this.building ? piece : null);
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
  aim(
    camera: PerspectiveCamera,
    x: number,
    y: number
  ): (level: number) => { x: number; y: number } | null {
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

  /** La caméra de la construction cette image ; false : fermée */
  film(camera: PerspectiveCamera, target: Vector3): boolean {
    if (!this.building) {
      return false;
    }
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
    this.ghost.dispose();
  }
}
