import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  afterRenderEffect,
  computed,
  inject,
  input,
  linkedSignal,
  model,
  signal,
  output,
  viewChild,
} from "@angular/core";
import { CarnetService } from "../../../engine/hub/carnet/carnet.service";
import { MultiService } from "../../../engine/multi/multi.service";
import { VehicleShopService } from "../../../menu/vehicle-shop.service";
import { IconComponent } from "../../../menu/ui/icon.component";
import {
  KeyCapComponent,
  PadButtonComponent,
  PadGlyph,
} from "../../../shared/pad-key/pad-key.component";
import { GamepadService } from "../../../engine/services/gamepad.service";
import { ControlsService } from "../../../engine/services/controls.service";
import {
  I18nService,
  TextKey,
  TranslatePipe,
} from "../../../shared/i18n/i18n.service";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";
import { MusicBoardComponent } from "../../music/music-board.component";
import { GarageBoardComponent } from "../../workshop/garage-board.component";
import { HubMapComponent } from "../hub-map/hub-map.component";
import { HubMapService } from "../hub-map/hub-map.service";
import { HubProgressionComponent } from "../hub-progression/hub-progression.component";
import type { ProgressionView } from "../hub-progression/hub-progression.component";
import { CarnetMapTarget } from "../hub-carnet/carnet-page.component";
import { HubMultiComponent } from "../hub-multi/hub-multi.component";
import { OptionsPanelComponent } from "./options-panel.component";
import { HubService } from "../../../engine/hub/hub.service";
import { MapSideComponent } from "./map-side.component";
import { DeepMapComponent } from "../deep/deep-map.component";
import { tabEnterClass } from "../../../shared/motion/pause-tabs";

export type PauseTabId =
  "map" | "progression" | "garage" | "online" | "music" | "options";

export const PAUSE_TABS: { id: PauseTabId; icon: string; label: TextKey }[] = [
  { id: "map", icon: "map", label: "pause.tab.map" },
  { id: "progression", icon: "trophy", label: "pause.tab.progression" },
  { id: "garage", icon: "wrench", label: "pause.tab.garage" },
  { id: "online", icon: "users", label: "pause.tab.online" },
  { id: "music", icon: "music", label: "pause.tab.music" },
  { id: "options", icon: "settings", label: "pause.tab.options" },
];

/** A key's hint at the bottom: the keyboard's key, the pad's buttons, what it does */
interface PauseHint {
  key: string;
  pad: PadGlyph[];
  label: TextKey;
}

/** A hint shown: its text in the game's language */
type ShownHint = Omit<PauseHint, "label"> & { label: string };

const RESUME: PauseHint = {
  key: "Échap",
  pad: ["B"],
  label: "pause.hint.resume",
};
const TABS_HINT: PauseHint = {
  key: "Tab",
  pad: ["LB", "RB"],
  label: "pause.hint.tabs",
};

/** Each tab's keys (design/roam-riders.pen, the « Aides » under each screen) */
const PAUSE_HINTS: Record<PauseTabId, PauseHint[]> = {
  map: [
    { key: "↵", pad: ["A"], label: "pause.hint.travel" },
    { key: "C", pad: ["Y"], label: "pause.hint.center" },
    { key: "I", pad: ["X"], label: "pause.hint.isles" },
    { key: "F", pad: ["R"], label: "island.map.filters" },
    RESUME,
  ],
  progression: [
    { key: "↵", pad: ["A"], label: "prog.hint.openZone" },
    { key: "F", pad: ["X"], label: "pause.hint.showOnMap" },
    RESUME,
  ],
  garage: [
    TABS_HINT,
    { key: "C", pad: ["Y"], label: "pause.hint.random" },
    { key: "Q E", pad: [], label: "pause.hint.turn" },
    RESUME,
  ],
  online: [
    { key: "↵", pad: ["A"], label: "pause.hint.choose" },
    TABS_HINT,
    RESUME,
  ],
  music: [
    { key: "↵", pad: ["A"], label: "music.hint.listen" },
    { key: "F", pad: ["X"], label: "music.hint.favourite" },
    { key: "C", pad: ["Y"], label: "music.hint.toggle" },
    TABS_HINT,
    RESUME,
  ],
  options: [
    { key: "↵", pad: ["A"], label: "pause.hint.change" },
    TABS_HINT,
    RESUME,
  ],
};

/** Options → Aide: its list, a card open (design/roam-riders.pen, « 8 · Aide ») */
const HELP_HINTS: Record<"list" | "card", PauseHint[]> = {
  list: [
    { key: "↵", pad: ["A"], label: "pause.hint.open" },
    { key: "F", pad: ["X"], label: "pause.hint.itemsTips" },
    TABS_HINT,
    RESUME,
  ],
  card: [
    { key: "↵", pad: ["A"], label: "pause.hint.next" },
    TABS_HINT,
    { key: "Échap", pad: ["B"], label: "pause.hint.back" },
  ],
};

/** Progression: a zone open, a challenge's panel over it, a notebook's page */
const PROGRESSION_HINTS: Record<
  Exclude<ProgressionView, "zones">,
  PauseHint[]
> = {
  zone: [
    { key: "↵", pad: ["A"], label: "pause.hint.open" },
    { key: "F", pad: ["X"], label: "pause.hint.showOnMap" },
    { key: "Échap", pad: ["B"], label: "prog.allZones" },
  ],
  sheet: [
    { key: "↵", pad: ["A"], label: "pause.hint.choose" },
    { key: "C", pad: ["Y"], label: "pause.hint.follow" },
    { key: "Échap", pad: ["B"], label: "prog.close" },
  ],
  page: [
    { key: "Échap", pad: ["B"], label: "prog.backToZone" },
    { key: "← →", pad: [], label: "pause.hint.prevNext" },
    { key: "↵", pad: ["A"], label: "pause.hint.showOnMap" },
    { key: "V", pad: [], label: "pause.hint.travel" },
  ],
};

/**
 * The island's pause (Roam Riders): its tabs (Carte, Progression, Garage, En ligne,
 * Musiques, Options) in a bar with the place and « Reprendre ». The map, the progress and the
 * online screen are the island's own, shown inside their tab. Keys from the hub's page
 * (onKey): Tab / Shift+Tab (RB / LB) change the tab, Escape resumes (a tab's own
 * screen first: a zone, a notebook page, an aimed point, the effects).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-hub-pause",
  templateUrl: "./hub-pause.component.html",
  styleUrls: ["./hub-pause.component.scss"],
  imports: [
    IconComponent,
    KeyCapComponent,
    PadButtonComponent,
    TranslatePipe,
    GarageBoardComponent,
    HubMapComponent,
    HubProgressionComponent,
    HubMultiComponent,
    MusicBoardComponent,
    OptionsPanelComponent,
    MapSideComponent,
    DeepMapComponent,
  ],
  host: {
    role: "dialog",
    "aria-modal": "true",
    "[attr.aria-label]": "i18n.t('pause.title')",
    "[class.garage]": "tab() === 'garage'",
    "[class.trading]": "trading()",
  },
})
export class HubPauseComponent implements OnDestroy {
  private readonly sfx = inject(MenuSfxService);
  protected readonly i18n = inject(I18nService);
  private readonly maps = inject(HubMapService);
  /** (au grand fond : sa carte à lui) */
  readonly hub = inject(HubService);
  readonly carnet = inject(CarnetService);
  readonly multi = inject(MultiService);

  readonly tab = model<PauseTabId>("map");
  /** Where the kart waits ("Île n°1 · Prairie · 09:00") */
  readonly place = input("");
  /** Upright: the line over the place's name, and its name */
  readonly where = input<{ eyebrow: string; name: string }>({
    eyebrow: "",
    name: "",
  });
  /** A party code to join (a shared link) */
  readonly joinCode = input<string | null>(null);
  readonly resumed = output<void>();
  readonly quit = output<void>();
  /** La coupe entre amis (l'onglet En ligne) */
  readonly cup = output<void>();
  /** Vers son île de l'archipel */
  readonly archipel = output<void>();

  private readonly shop = inject(VehicleShopService);
  /** At a merchant's: the garage alone, under a header of its own (no bar, no tabs) */
  readonly trading = computed(
    () => this.tab() === "garage" && this.shop.open()
  );

  readonly tabs = PAUSE_TABS;
  /** The Carte tab's column folded away: the map takes the whole width */
  readonly mapWide = signal(false);
  readonly padActive = inject(GamepadService).active;
  /** (no keys to show on a touch screen) */
  readonly touch = inject(ControlsService).isTouchDevice;
  private readonly mapView = viewChild(HubMapComponent);
  private readonly progressionView = viewChild(HubProgressionComponent);
  private readonly multiView = viewChild(HubMultiComponent);
  private readonly garage = viewChild(GarageBoardComponent);
  private readonly music = viewChild(MusicBoardComponent);
  private readonly options = viewChild(OptionsPanelComponent);
  private readonly tabsNav = viewChild<ElementRef<HTMLElement>>("tabsNav");
  private readonly ink = viewChild<ElementRef<HTMLElement>>("ink");
  /** (the bar's size changed: the gold mark set again, without gliding) */
  private readonly resized =
    typeof ResizeObserver === "undefined"
      ? undefined
      : new ResizeObserver(() => this.placeInk(false));
  private inkPlaced = false;

  /**
   * The class the tab's content enters with (styles/_motion.scss): from the side of
   * the tab chosen; the pause opening, it rises
   */
  readonly enterClass = linkedSignal<PauseTabId, string>({
    source: this.tab,
    computation: (tab, previous) =>
      tabEnterClass(
        PAUSE_TABS.map((t) => t.id),
        previous?.source,
        tab
      ),
  });

  /** The keys of the tab shown (a key with no pad button: hidden on a pad) */
  readonly hints = computed(() => {
    const list = this.tabHints();
    return this.padActive() ? list.filter((h) => h.pad.length) : list;
  });

  /** The tab's keys: the garage's from its board (its effects' window: theirs alone) */
  private tabHints(): ShownHint[] {
    const shown = (list: PauseHint[]): ShownHint[] =>
      list.map((hint) => ({ ...hint, label: this.i18n.t(hint.label) }));
    const garage = this.tab() === "garage" ? this.garage() : undefined;
    if (garage) {
      // (at a merchant's: the board's alone, no tabs)
      return garage.windowOpen()
        ? garage.hints()
        : [...garage.hints(), ...shown([TABS_HINT, RESUME])];
    }
    const view =
      this.tab() === "progression" ? this.progressionView()?.view() : undefined;
    if (view && view !== "zones") {
      const challenge = this.progressionView()?.challenge()?.start;
      return shown(
        PROGRESSION_HINTS[view].filter(
          // (a rare animal's panel, a notebook's challenge: nothing to follow)
          (hint) => challenge || hint.label !== "pause.hint.follow"
        )
      );
    }
    const help = this.tab() === "options" ? this.options()?.help() : undefined;
    if (help) {
      return shown(HELP_HINTS[help.hints()]);
    }
    return shown(PAUSE_HINTS[this.tab()]);
  }

  /** The online tab's badge: the party's size */
  readonly partySize = computed(() =>
    this.multi.active() ? this.multi.players().length + 1 : 0
  );

  constructor() {
    this.sfx.setOverlay(true);
    afterRenderEffect({
      write: () => {
        this.tab();
        const nav = this.tabsNav()?.nativeElement;
        if (nav && !this.inkPlaced) {
          this.resized?.observe(nav);
        }
        this.placeInk(this.inkPlaced);
      },
    });
  }

  /**
   * The gold mark on the tab shown: its box, from the tab's (the same in the three
   * layouts: the bar, the tabs at the bottom, the rail); it glides there (a transition)
   * unless `glide` is false (the pause opening, the screen turned)
   */
  private placeInk(glide: boolean) {
    const ink = this.ink()?.nativeElement;
    const on =
      this.tabsNav()?.nativeElement.querySelector<HTMLElement>(".tab.on");
    if (!ink || !on) {
      return;
    }
    if (!glide) {
      ink.style.transition = "none";
    }
    ink.style.width = `${on.offsetWidth}px`;
    ink.style.height = `${on.offsetHeight}px`;
    ink.style.transform = `translate(${on.offsetLeft}px, ${on.offsetTop}px)`;
    if (!glide) {
      // (the box taken at once, then the transitions back)
      void ink.offsetWidth;
      ink.style.transition = "";
    }
    this.inkPlaced = true;
  }

  ngOnDestroy() {
    this.resized?.disconnect();
    this.sfx.setOverlay(false);
    this.maps.clearFocus();
  }

  select(id: PauseTabId) {
    if (id !== this.tab()) {
      this.tab.set(id);
      this.sfx.play("move");
    }
  }

  /** The next / previous tab (Tab, Shift+Tab, RB, LB) */
  cycle(step: number) {
    const index = this.tabs.findIndex((t) => t.id === this.tab());
    this.select(
      this.tabs[(index + step + this.tabs.length) % this.tabs.length].id
    );
  }

  resume() {
    this.resumed.emit();
  }

  /** « Y aller » from beside the map: the kart taken near that player */
  goToPlayer(id: string) {
    const map = this.mapView();
    const spot = map?.players().find((p) => p.id === id);
    if (map && spot) {
      void map.goTo(spot);
    }
  }

  /** The map closed from inside: taken somewhere or not, back to the game */
  mapClosed() {
    this.resume();
  }

  /** « Voir sur la carte » from the progress: the Carte tab on that place */
  showOnMap(target: CarnetMapTarget) {
    this.maps.focusOn(target.x, target.y, undefined, target.name);
    this.tab.set("map");
  }

  onKey(event: KeyboardEvent) {
    if (event.key === "Tab") {
      event.preventDefault();
      // (at a merchant's: their categories, no other tab)
      const garage = this.tab() === "garage" ? this.garage() : undefined;
      if (garage?.windowOpen()) {
        garage.onKey(event);
      } else {
        this.cycle(event.shiftKey ? -1 : 1);
      }
      return;
    }
    switch (this.tab()) {
      case "map":
        this.mapView()?.onKey(event);
        return;
      case "progression":
        this.progressionView()?.onKey(event);
        return;
      case "online":
        this.multiView()?.onKey(event);
        return;
      case "garage":
        if (!this.garage()?.onKey(event) && event.key === "Escape") {
          this.resume();
        }
        return;
      case "music":
        if (!this.music()?.onKey(event) && event.key === "Escape") {
          this.resume();
        }
        return;
      case "options":
        if (!this.options()?.onKey(event) && event.key === "Escape") {
          this.resume();
        }
        return;
      default:
        if (event.key === "Escape" || event.key === "Enter") {
          event.preventDefault();
          this.resume();
        } else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
          this.cycle(event.key === "ArrowRight" ? 1 : -1);
        }
    }
  }
}
