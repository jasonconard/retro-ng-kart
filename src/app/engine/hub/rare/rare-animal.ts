import { BufferGeometry, Camera, Group, Material, Mesh, Vector3 } from "three";
import type { FaunaSighting } from "../carnet/carnet-detect";
import type { Island } from "../island";
import { RareKind, inHours, inWeather, spotOfDay } from "./rare-table";

/** Une place (island.json `rareFauna` : px de carte, le tour d'un décor en degrés) */
export type RareSpot = readonly [x: number, y: number, turn: number];

/** Les places d'un animal rare (tools/hub/rare_fauna.py) */
export interface RareFauna {
  species: string;
  spots: RareSpot[];
}

/** Où il en est : il apparaît, il est là, il s'efface (l'heure passée), il s'en va */
export type RareState = "hidden" | "appearing" | "out" | "fading" | "flash";

/** À l'écran : son milieu dans cette part de la demi-image */
const SEEN_FRAME = 0.92;

/** Au-delà, on ne le verrait plus (px) */
const FAR = 1500;

/** Ce qu'il fait entendre, ce qu'il laisse */
export interface RareEvents {
  sound?(species: string, kind: "call" | "leave", x: number, y: number): void;
  /** La pièce du macareux ramassée */
  coin?(coins: number): void;
}

/**
 * La vie d'un animal rare : caché, il apparaît à son heure et par sa météo à l'une de
 * ses places (celle du jour, jamais tirée au hasard) ; le carnet le découvre à
 * l'écran ; le kart trop près, il s'en va à sa façon et revient plus tard. Ses objets
 * sont dans la scène dès le chargement, cachés : ses matières se préparent avec le
 * reste (hub-compile.ts), rien ne saccade quand il se montre.
 */
export abstract class RareAnimal {
  readonly group = new Group();
  events: RareEvents = {};
  protected appear = 1;
  protected fade = 1.5;
  /** Temps dans son état, le sien (s) */
  protected since = 0;
  protected time = 0;
  protected ground: number | null = null;
  /** Le kart, à la dernière image (px de carte) */
  protected kartX = 0;
  protected kartY = 0;
  private index = -1;
  private backAt = 0;
  private stateNow: RareState = "hidden";
  private readonly ndc = new Vector3();

  protected constructor(
    readonly kind: RareKind,
    protected readonly island: Island,
    private readonly spots: readonly RareSpot[]
  ) {
    this.group.name = "rare-" + kind.species;
    this.group.visible = false;
  }

  get state(): RareState {
    return this.stateNow;
  }

  /** Sa place, null : aucune encore */
  get spot(): RareSpot | null {
    return this.spots[this.index] ?? null;
  }

  /** Sa place d'aujourd'hui, montré ou non (la console) */
  spotAt(totalHours: number): RareSpot | null {
    return (
      this.spots[spotOfDay(this.kind.hours, this.spots.length, totalHours)] ??
      null
    );
  }

  /** De retour tout de suite (la console) */
  callBack() {
    this.backAt = this.time;
    if (this.stateNow === "flash" || this.stateNow === "fading") {
      this.set("hidden");
    }
  }

  /**
   * Chaque image : `dt` (s), le kart en (x, y) de carte, l'heure de l'île et ses heures
   * écoulées, la météo de son biome, la caméra
   */
  update(
    dt: number,
    kartX: number,
    kartY: number,
    hour: number,
    totalHours: number,
    weather: string | null,
    camera: Camera
  ) {
    this.time += dt;
    this.since += dt;
    this.kartX = kartX;
    this.kartY = kartY;
    const out = inHours(this.kind.hours, hour) && inWeather(this.kind, weather);
    const state = this.stateNow;
    if (state === "hidden") {
      const index = spotOfDay(this.kind.hours, this.spots.length, totalHours);
      if (out && this.time >= this.backAt && this.place(index)) {
        this.set("appearing");
      }
    } else if (!out && (state === "appearing" || state === "out")) {
      this.set("fading");
    } else if (state === "appearing" && this.since >= this.appear) {
      this.set("out");
    } else if (
      (state === "fading" && this.since >= this.fade) ||
      (state === "flash" && this.since >= this.kind.leaving)
    ) {
      this.set("hidden");
    }
    const at = this.at;
    if (
      at &&
      this.shown &&
      Math.hypot(kartX - at.x, kartY - at.y) < this.kind.flee
    ) {
      this.leave();
    }
    // (trop loin pour être vu : ni dessiné, ni animé)
    this.group.visible =
      this.stateNow !== "hidden" &&
      !!at &&
      Math.hypot(kartX - at.x, kartY - at.y) < FAR;
    if (this.group.visible) {
      this.live(dt, camera);
    }
  }

  /** L'observation du carnet par `camera` : là, assez près du kart, à l'écran */
  sighting(camera: Camera, kartX: number, kartY: number): FaunaSighting | null {
    const at = this.at;
    if (
      !at ||
      !this.shown ||
      !this.posing ||
      Math.hypot(kartX - at.x, kartY - at.y) > this.kind.seen
    ) {
      return null;
    }
    const ndc = this.ndc;
    this.middleNow(ndc);
    ndc.project(camera);
    if (
      ndc.z > 1 ||
      Math.abs(ndc.x) > SEEN_FRAME ||
      Math.abs(ndc.y) > SEEN_FRAME
    ) {
      return null;
    }
    return {
      species: this.kind.species,
      variant: 0,
      key: this.kind.species,
      at: {
        x: at.x,
        y: at.y,
        prop: this.kind.prop,
        scale: this.sightScale,
        rotation: ((this.spot?.[2] ?? 0) * Math.PI) / 180,
        live: this.middleNow,
      },
    };
  }

  dispose() {
    this.group.removeFromParent();
    const materials = new Set<Material>();
    const geometries = new Set<BufferGeometry>();
    this.group.traverse((child) => {
      const mesh = child as Mesh;
      if (mesh.isMesh) {
        geometries.add(mesh.geometry);
        materials.add(mesh.material as Material);
      }
    });
    for (const one of [...geometries, ...materials]) {
      one.dispose();
    }
  }

  /** Là, qu'on peut découvrir */
  protected get shown(): boolean {
    return this.stateNow === "out" || this.stateNow === "appearing";
  }

  /** Bien en vue (la photo du carnet se prend à cet instant) */
  protected get posing(): boolean {
    return true;
  }

  protected get sightScale(): number {
    return 1;
  }

  /** Où il est (px de carte ; `h` : ses pieds), null : nulle part */
  protected get at(): { x: number; y: number; h: number } | null {
    const spot = this.spot;
    return spot && this.ground !== null
      ? { x: spot[0], y: spot[1], h: this.ground }
      : null;
  }

  /** Le milieu de son corps en ce moment (monde) : le miroir et la photo le suivent */
  protected readonly middleNow = (out: Vector3): void => {
    const at = this.at;
    if (at) {
      out.set(at.x, -at.y, at.h + this.kind.middle);
      this.bodyMiddle?.(out);
    }
  };

  /** Un corps qui n'est pas au-dessus de sa place : son vrai milieu */
  protected bodyMiddle?(out: Vector3): void;

  /** Il s'en va, il reviendra plus tard */
  protected leave() {
    this.set("flash");
    this.backAt = this.time + this.kind.leaving + this.kind.away;
    const at = this.at;
    if (at) {
      this.events.sound?.(this.kind.species, "leave", at.x, at.y);
    }
  }

  /** De 0 à 1 quand il apparaît, de 1 à 0 quand il s'efface */
  protected get presence(): number {
    const t =
      this.stateNow === "appearing"
        ? this.since / this.appear
        : this.stateNow === "fading"
          ? 1 - this.since / this.fade
          : 1;
    const k = Math.min(1, Math.max(0, t));
    return k * k * (3 - 2 * k);
  }

  /** Il vient d'être posé à sa place (`this.spot`, `this.ground`) */
  protected settle() {
    // (rien de plus)
  }

  /** Autour de sa place, le relief chargé jusque-là (px) */
  protected get footprint(): number {
    return 50;
  }

  /** Une image de sa vie (son groupe est montré) */
  protected abstract live(dt: number, camera: Camera): void;

  /** Le sol de l'île en (x, y) de carte */
  protected heightAt(x: number, y: number): number {
    return this.island.heightAt(x, y);
  }

  private set(state: RareState) {
    this.stateNow = state;
    this.since = 0;
  }

  /** Posé à sa place `index` ; faux : pas encore (son relief pas chargé) */
  private place(index: number): boolean {
    const spot = this.spots[index];
    const island = this.island;
    if (!spot) {
      return false;
    }
    const size = island.info.region * island.info.cell;
    const reach = this.footprint;
    for (const [dx, dy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      if (
        !island.region(
          Math.floor((spot[0] + dx * reach) / size),
          Math.floor((spot[1] + dy * reach) / size)
        )
      ) {
        return false;
      }
    }
    this.index = index;
    this.ground = island.heightAt(spot[0], spot[1]);
    this.group.position.set(spot[0], -spot[1], this.ground);
    this.settle();
    return true;
  }
}
