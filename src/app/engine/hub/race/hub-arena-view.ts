import { signal } from "@angular/core";
import { Camera, Vector3 } from "three";
import { ArenaMarker } from "../../arena/arena-hud";
import {
  GeigerClick,
  GeigerCounter,
  geigerDuck,
  geigerLevel,
} from "../../arena/geiger";
import { AudioService } from "../../services/audio.service";
import { newPin, pinToScreen } from "../../../shared/arena-hud/screen-pin";
import { HubBattle } from "./hub-battle";

/** The marks' list (their labels) read at most this often (ms) */
const MARKERS_EVERY = 100;
/** Kept this far from the screen's edges when pinned there (px) */
const EDGE_MARGIN = 56;

/**
 * An arena's game on the island, seen and heard (hub-arena-game.ts plays it): its
 * objects drawn every frame, its marks over the karts and the places (the arena HUD's
 * layer: placed every frame, their labels a signal), the Épidémie's Geiger counter
 * (engine/arena/geiger.ts, its clicks at GEIGER_GAIN, the engines lowered when it
 * races), as on the arenas' maps apart (services/game.service.ts).
 */
export class HubArenaView {
  /** The game's marks (their labels; the HUD lays them out) */
  readonly markers = signal<ArenaMarker[]>([]);
  /** The HUD's layer of marks (its children in the marks' order), set by the page */
  layer: HTMLElement | null = null;
  private markersKey = "[]";
  private markersAt = -Infinity;
  private readonly geiger = new GeigerCounter();
  private readonly at = new Vector3();
  private readonly pin = newPin();

  constructor(private readonly audio: () => AudioService) {}

  private readonly click = (click: GeigerClick) => {
    const audio = this.audio();
    audio.playFile(
      click.url,
      geigerLevel(click.volume, audio.effectsGain, audio.masterGain),
      click.rate,
      "effects",
      click.delay
    );
  };

  /**
   * A physics step (`step` ms): the Geiger counter, a contaminated kart near the
   * healthy player (silent: the pause's menu, the end)
   */
  tick(battle: HubBattle, now: number, step: number, silent: boolean) {
    const danger =
      silent || battle.over ? null : (battle.game?.danger?.() ?? null);
    this.geiger.update(now, danger, step, this.click);
    this.audio().setEngineDuck(geigerDuck(this.geiger.rate));
  }

  /**
   * A frame: the game's objects (the karts placed), its marks on the screen; `box` the
   * canvas's client rect, `heightAt` the arena's ground
   */
  render(
    battle: HubBattle,
    now: number,
    camera: Camera,
    box: DOMRect,
    heightAt: (x: number, y: number) => number,
    shown: boolean
  ) {
    const game = battle.game;
    if (!game) {
      return;
    }
    game.render(now, camera);
    const markers = shown ? (game.markers?.(now) ?? []) : [];
    if (now - this.markersAt >= MARKERS_EVERY || markers.length === 0) {
      this.markersAt = now;
      const key = JSON.stringify(markers);
      if (key !== this.markersKey) {
        this.markersKey = key;
        this.markers.set(markers);
      }
    }
    this.place(markers, camera, box, heightAt);
  }

  /**
   * The marks over their places (game.service.ts placeArenaMarkers): those kept on
   * the edge (the zone, the base) pinned to it when out of view, an arrow toward them
   */
  private place(
    markers: ArenaMarker[],
    camera: Camera,
    box: DOMRect,
    heightAt: (x: number, y: number) => number
  ) {
    const layer = this.layer;
    if (!layer) {
      return;
    }
    const slots = layer.children;
    const host = layer.getBoundingClientRect();
    // (an index loop: the layer's children read in place, nothing allocated a frame)
    // eslint-disable-next-line unicorn/no-for-loop
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i] as HTMLElement;
      const marker = markers[i];
      if (!marker) {
        slot.style.visibility = "hidden";
        continue;
      }
      const at = this.at
        .set(marker.x, -marker.y, heightAt(marker.x, marker.y) + marker.z)
        .project(camera);
      const pin = pinToScreen(
        at.x,
        at.y,
        at.z,
        box,
        host,
        EDGE_MARGIN,
        this.pin
      );
      if (pin.out && !marker.edge) {
        slot.style.visibility = "hidden";
        continue;
      }
      let px = pin.x;
      if (pin.out) {
        slot.style.setProperty("--toward", `${Math.round(pin.toward)}deg`);
      } else if (marker.edge) {
        // (in view near a side: its bubble kept whole on the screen)
        px = Math.min(
          box.width - EDGE_MARGIN * 1.5,
          Math.max(EDGE_MARGIN * 1.5, px)
        );
      }
      slot.classList.toggle("off", pin.out);
      slot.style.transform = `translate(${px.toFixed(1)}px, ${pin.y.toFixed(1)}px)`;
      slot.style.visibility = "visible";
    }
  }

  /** The game over or left: silent, no mark */
  clear() {
    this.geiger.reset();
    this.audio().setEngineDuck(1);
    this.markersKey = "[]";
    this.markersAt = -Infinity;
    this.markers.set([]);
  }
}
