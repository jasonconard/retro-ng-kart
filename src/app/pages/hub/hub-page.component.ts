import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import { Router } from "@angular/router";
import { HubService } from "../../engine/hub/hub.service";
import { HubStateService } from "../../engine/hub/hub-state.service";
import { IslandSite } from "../../engine/hub/island";
import { DriverService } from "../../engine/services/driver.service";
import { ControlsService } from "../../engine/services/controls.service";
import { CircuitService } from "../../engine/services/circuit.service";
import { ControlsKey } from "../../engine/enums/controls";
import { StickComponent } from "../../engine/stick/stick.component";
import { SettingsService } from "../../shared/services/settings.service";
import { MenuStateService } from "../../menu/menu-state.service";
import { ARENAS, CIRCUITS } from "../../menu/catalog";
import { HubMinimapComponent } from "./hub-minimap.component";
import { HubMapComponent } from "./hub-map.component";

/** A teleport pad's flash (ms) before its race starts */
const TELEPORT_FLASH = 650;

/** Sizes of the touch buttons (the settings) */
const BUTTON_SCALE = { small: 0.85, normal: 1, large: 1.25 } as const;

/**
 * The hub: the island, driven freely. A small HUD (the island, the biome, the nearby
 * race, the minimap), the touch controls on the touch screens. Near a race's entrance,
 * Enter launches it (back on the island after); driving onto a teleport pad (the alien
 * ship's) launches its race after a flash; Escape goes back to the menu. [ / ] (or
 * Page down / up) move the island's clock by an hour, N
 * forces the next weather.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-hub-page",
  templateUrl: "./hub-page.component.html",
  styleUrls: ["./hub-page.component.scss"],
  imports: [StickComponent, HubMinimapComponent, HubMapComponent],
  host: {
    "(document:keydown.escape)": "back()",
    "(document:keydown.enter)": "enter()",
    "(document:keydown)": "clockKey($event)",
    "(window:resize)": "hub.resize()",
  },
})
export class HubPageComponent implements OnDestroy {
  readonly hub = inject(HubService);
  private router = inject(Router);
  private drivers = inject(DriverService);
  private controls = inject(ControlsService);
  private circuits = inject(CircuitService);
  private state = inject(MenuStateService);
  private hubState = inject(HubStateService);
  private readonly settings = inject(SettingsService).settings;

  private readonly screen =
    viewChild.required<ElementRef<HTMLElement>>("screen");

  readonly isTouchScreen = this.controls.isTouchDevice;
  readonly keys = ControlsKey;
  readonly showFps = computed(() => this.settings().showFps);
  readonly showMinimap = computed(() => this.settings().showMinimap);
  readonly buttonsLeft = computed(() => this.settings().stickSide === "right");
  readonly buttonScale = computed(
    () => BUTTON_SCALE[this.settings().buttonSize] ?? 1
  );
  /** The race whose entrance the kart is at, if it can be played */
  readonly entrance = computed(() => {
    const site = this.hub.hud().site;
    return site && HubPageComponent.playable(site) ? site : null;
  });
  private launching = false;
  /** A teleport pad's flash on screen (its race about to start) */
  readonly teleporting = signal(false);
  private teleportTimer = 0;
  /** The island's map open (M): the kart waits */
  readonly mapOpen = signal(false);
  /** The wind indicator's bars (1-5) */
  readonly windBars = [1, 2, 3, 4, 5];

  toggleMap(open = !this.mapOpen()) {
    if (this.hub.loading() || this.hub.error()) {
      return;
    }
    this.mapOpen.set(open);
    this.hub.setPaused(open);
  }

  /**
   * [ / ] or Page down / up: an hour less / more (to see the light); N / Shift+N: the
   * next / previous weather forced everywhere (back to the island's after the last)
   */
  clockKey(event: KeyboardEvent) {
    if (event.key === "[" || event.key === "PageDown") {
      this.hub.clock.shift(-1);
    } else if (event.key === "]" || event.key === "PageUp") {
      this.hub.clock.shift(1);
    } else if (event.code === "KeyM" && !event.repeat) {
      this.toggleMap();
    } else if (event.code === "KeyN") {
      this.hub.cycleWeather(event.shiftKey ? -1 : 1);
    }
  }

  constructor() {
    // Onto a teleport pad: a flash, then its race
    effect(() => {
      const pad = this.hub.padEntered();
      if (pad) {
        untracked(() => this.teleport(pad));
      }
    });
    afterNextRender(() => {
      // (the driver and the parts chosen in the garage)
      this.state.commitDriver();
      const driver = this.drivers.currentDriver ?? this.drivers.drivers()[0];
      this.hub.start(
        this.screen().nativeElement,
        driver,
        this.hubState.takeReturn()
      );
    });
  }

  ngOnDestroy() {
    clearTimeout(this.teleportTimer);
    this.hub.stop();
  }

  /** The kart on a teleport pad: the screen flashes, the kart waits, its race starts */
  private teleport(site: IslandSite) {
    if (
      !HubPageComponent.playable(site) ||
      this.launching ||
      this.teleporting() ||
      this.mapOpen()
    ) {
      return;
    }
    this.teleporting.set(true);
    this.hub.setPaused(true);
    this.teleportTimer = window.setTimeout(
      () => this.enter(site),
      TELEPORT_FLASH
    );
  }

  private static playable(site: IslandSite): boolean {
    if (site.kind === "arena") {
      return ARENAS.some((arena) => arena.id === site.id && arena.available);
    }
    return (
      site.kind === "race" &&
      CIRCUITS.some((circuit) => circuit.id === site.id && circuit.available)
    );
  }

  /** At a race's entrance (or on its pad): off to it (the kart comes back here after) */
  enter(site = this.entrance()) {
    if (!site || this.launching || this.mapOpen()) {
      return;
    }
    this.launching = true;
    this.hubState.returnTo.set(this.hub.position());
    const arena = site.kind === "arena";
    if (arena) {
      this.state.arenaId.set(site.id);
    } else {
      this.state.circuitId.set(site.id);
    }
    this.circuits.selectCircuit(site.id).subscribe({
      next: () =>
        this.router.navigate(arena ? ["/arene", "combat"] : ["/course"]),
      error: () => {
        this.launching = false;
        this.hubState.returnTo.set(null);
        if (this.teleporting()) {
          this.teleporting.set(false);
          this.hub.setPaused(false);
        }
      },
    });
  }

  back() {
    if (this.mapOpen()) {
      this.toggleMap(false);
      return;
    }
    this.router.navigate(["/"]);
  }

  touch(event: Event, key: ControlsKey, pressed: boolean) {
    event.preventDefault();
    this.controls.touchButton(key, pressed);
  }
}
