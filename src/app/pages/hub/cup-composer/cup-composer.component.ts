import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  OnDestroy,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import {
  CUP_HOURS,
  CUP_LENGTHS,
  CUP_NAME_LENGTH,
  CUP_RIVALS,
  CUP_TRACKS,
  CUP_WEATHERS,
  CupSettings,
  CustomCup,
  MAX_RACES,
  MIN_RACES,
  cupLaps,
  customCoins,
  trackName,
  trackPhoto,
} from "../../../engine/hub/cup/custom-cup";
import { CustomCupService } from "../../../engine/hub/cup/custom-cup.service";
import { pilotLook, portraitUrl } from "../../../engine/kart3d/kart3d-looks";
import { CUP_KARTS, isOnlineTrack } from "../../../engine/multi/multi-cup";
import { MAX_PLAYERS } from "../../../engine/multi/multi-config";
import { MultiService } from "../../../engine/multi/multi.service";
import { ControlsService } from "../../../engine/services/controls.service";
import { GamepadService, PAD } from "../../../engine/services/gamepad.service";
import { DIFFICULTIES } from "../../../menu/catalog";
import { circuitName } from "../../../menu/catalog-en";
import { IconComponent } from "../../../menu/ui/icon.component";
import {
  I18nService,
  TextKey,
  TranslatePipe,
} from "../../../shared/i18n/i18n.service";
import {
  KeyCapComponent,
  PadButtonComponent,
} from "../../../shared/pad-key/pad-key.component";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";

/** Ce que montre un petit écran, qui n'a pas la place de tout */
type View = "tracks" | "settings" | "cups";
/** Les parties de l'écran, dans l'ordre de Tab */
const PARTS = ["tracks", "mine", "settings", "cups"] as const;
type Part = (typeof PARTS)[number];

interface Choice {
  id: string;
  label: TextKey;
  options: { text: string; key?: TextKey; on: boolean; pick: () => void }[];
}

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/**
 * La coupe à composer (design/roam-riders.pen, « 17 · Coupe à composer ») : les
 * circuits, la coupe dans l'ordre, ses réglages, les cinq coupes gardées. Un grand écran
 * montre tout ; une tablette, un pliant, un téléphone le montrent par onglets. Les
 * touches viennent de la page (onKey), la manette envoie les mêmes.
 *
 * En ligne (`online`, « 19 · Coupe en ligne ») : l'hôte compose, ses amis voient la coupe
 * se remplir et proposent un circuit ; les joueurs à la place des coupes gardées.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-cup-composer",
  templateUrl: "./cup-composer.component.html",
  styleUrl: "./cup-composer.component.scss",
  imports: [IconComponent, KeyCapComponent, PadButtonComponent, TranslatePipe],
  host: {
    role: "dialog",
    "aria-modal": "true",
    "aria-labelledby": "cup-composer-name",
    "[attr.data-view]": "view()",
    "[class.online]": "online()",
    "[class.guest]": "guest()",
    "(document:pointermove)": "onDrag($event)",
    "(document:pointerup)": "drop()",
    "(document:pointercancel)": "drop()",
  },
})
export class CupComposerComponent implements OnDestroy {
  readonly customs = inject(CustomCupService);
  private readonly sfx = inject(MenuSfxService);
  private readonly i18n = inject(I18nService);
  private readonly multi = inject(MultiService);
  private readonly pad = inject(GamepadService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly list = viewChild<ElementRef<HTMLElement>>("list");
  private readonly nameInput =
    viewChild<ElementRef<HTMLInputElement>>("nameInput");
  private readonly pencil = viewChild<ElementRef<HTMLElement>>("pencil");
  readonly padActive = this.pad.active;
  readonly touch = inject(ControlsService).isTouchDevice;

  /** Une coupe en cours, que celle-ci remplacerait */
  readonly instead = input<string | null>(null);
  /** La coupe d'une partie en ligne */
  readonly online = input(false);
  readonly launched = output<CustomCup>();
  readonly closed = output<void>();

  readonly view = signal<View>("tracks");
  /** La course choisie dans la coupe (−1 : aucune) */
  readonly picked = signal(-1);
  /** Prise en main : les flèches, ou le doigt, la déplacent */
  readonly held = signal(false);
  private dragging = false;
  /** La corbeille touchée une fois : elle demande confirmation */
  readonly sure = signal(-1);

  readonly nameLength = CUP_NAME_LENGTH;
  readonly max = MAX_RACES;
  /** Un ami : il regarde, et propose */
  readonly guest = computed(
    () => this.online() && this.multi.role() === "guest"
  );
  readonly hostName = computed(() => this.multi.hostName());
  /** Les karts de l'ordinateur voulus par l'hôte (moins, si la place manque) */
  private readonly ais = signal(CUP_KARTS);
  /** Celle que l'on compose ; un ami : celle de l'hôte */
  readonly cup = computed<{
    name: string;
    races: string[];
    settings: CupSettings;
  } | null>(() => (this.guest() ? this.multi.cup.view() : this.customs.cup()));
  readonly full = computed(() => this.count() >= MAX_RACES);
  /** Les courses qui se courront */
  private readonly playable = computed(() =>
    (this.cup()?.races ?? []).filter((id) => this.fits(id))
  );
  private readonly members = computed(
    () => this.multi.cup.view()?.members ?? []
  );
  /** Elle peut partir ; en ligne : avec un ami au moins */
  readonly ready = computed(
    () =>
      this.playable().length >= MIN_RACES &&
      (!this.online() || (!this.guest() && this.members().length > 1))
  );
  /** Ce qui manque pour partir, ou ce qu'elle rapporte */
  readonly note = computed<TextKey>(() => {
    if (this.playable().length < MIN_RACES && !this.guest()) {
      return "cup.own.two";
    }
    if (!this.online()) {
      return "cup.own.coins";
    }
    return this.ready() || this.guest() ? "online.cup.fun" : "online.cup.alone";
  });

  /** Les joueurs de la coupe, ce que chacun propose */
  readonly crew = computed(() => {
    const view = this.online() ? this.multi.cup.view() : null;
    const players = this.multi.players();
    return (view?.members ?? []).flatMap((id) => {
      const player = players.find((one) => one.id === id);
      if (!player) {
        return [];
      }
      const ask = view?.asks[id];
      return [
        {
          id,
          name: player.name,
          me: player.me,
          host: player.host,
          portrait: portraitUrl(player.look.driver),
          color: pilotLook(player.look.driver).color,
          ask: ask && { name: this.trackName(ask), photo: trackPhoto(ask) },
        },
      ];
    });
  });
  /** Un téléphone n'en montre qu'une (chez un ami : la sienne d'abord) */
  readonly asking = computed(() => {
    const asks = this.crew().filter((one) => one.ask);
    return asks.find((one) => one.me) ?? asks[0] ?? null;
  });
  readonly free = computed(() =>
    Array.from({ length: Math.max(0, MAX_PLAYERS - this.crew().length) })
  );
  readonly code = computed(() => {
    const code = this.multi.code();
    return `${code.slice(0, 3)}-${code.slice(3)}`;
  });
  /** Ce que ce joueur propose */
  private readonly mine = computed(
    () => this.multi.cup.view()?.asks[this.multi.myId()] ?? null
  );

  private fits(id: string): boolean {
    return !this.online() || isOnlineTrack(id);
  }

  private trackName(id: string): string {
    return circuitName(id, trackName(id), this.i18n.language());
  }

  readonly tracks = computed(() => {
    const races = this.cup()?.races ?? [];
    return CUP_TRACKS.map((track) => ({
      id: track.id,
      name: this.trackName(track.id),
      photo: trackPhoto(track.id),
      times: races.filter((id) => id === track.id).length,
      off: !this.fits(track.id),
      asked: this.guest() && this.mine() === track.id,
    }));
  });
  /** Les huit places de la coupe (null : à remplir) */
  readonly places = computed(() => {
    const cup = this.cup();
    return Array.from({ length: MAX_RACES }, (_, k) => {
      const id = cup?.races[k];
      return id
        ? {
            name: this.trackName(id),
            photo: trackPhoto(id),
            laps: cupLaps(id, cup!.settings.length),
            off: !this.fits(id),
          }
        : null;
    });
  });
  readonly slots = computed(() =>
    this.customs.slots().map((cup, at) => ({
      at,
      on: at === this.customs.at(),
      cup: cup && {
        name: cup.name,
        detail: this.short(cup),
        photos: cup.races.slice(0, 4).map(trackPhoto),
        place:
          cup.best > 0 ? this.i18n.t(`hud.ord.${cup.best}` as TextKey) : "",
        medal: cup.best,
      },
    }))
  );
  readonly count = computed(() => this.cup()?.races.length ?? 0);
  readonly detail = computed(() => {
    const cup = this.cup();
    return cup ? this.short(cup) : "";
  });
  readonly small = computed(() => {
    const detail = this.detail();
    if (!this.online()) {
      return `${detail} · +${this.coins()}`;
    }
    return this.guest()
      ? this.i18n.t("online.cup.smallGuest", { host: this.hostName(), detail })
      : this.i18n.t("online.cup.small", { detail });
  });
  readonly coins = computed(() => {
    const cup = this.cup();
    return cup ? customCoins(1, cup.races.length, cup.settings) : 0;
  });

  readonly choices = computed<Choice[]>(() => {
    const settings = this.cup()?.settings;
    if (!settings) {
      return [];
    }
    const { customs } = this;
    return [
      {
        id: "cc",
        label: "cup.own.cc",
        options: DIFFICULTIES.map(({ id, label }) => ({
          text: label.replace(/\D+$/, ""),
          on: settings.cc === id,
          pick: () => customs.set({ cc: id }),
        })),
      },
      {
        id: "length",
        label: "cup.own.length",
        options: CUP_LENGTHS.map((length) => ({
          text: "",
          key: `cup.own.length.${length}` as TextKey,
          on: settings.length === length,
          pick: () => customs.set({ length }),
        })),
      },
      this.online()
        ? this.aisChoice()
        : {
            id: "rivals",
            label: "cup.own.rivals",
            options: CUP_RIVALS.map((opponents) => ({
              text: String(opponents),
              on: settings.opponents === opponents,
              pick: () => customs.set({ opponents }),
            })),
          },
      {
        id: "hour",
        label: "cup.own.hour",
        options: CUP_HOURS.map((hour) => ({
          text: "",
          key: (hour === "island"
            ? "cup.own.island"
            : `cup.own.hour.${hour}`) as TextKey,
          on: settings.hour === hour,
          pick: () => customs.set({ hour }),
        })),
      },
      {
        id: "weather",
        label: "cup.own.weather",
        options: CUP_WEATHERS.map((weather) => ({
          text: "",
          key: (weather === "island"
            ? "cup.own.island"
            : `cup.own.weather.${weather}`) as TextKey,
          on: settings.weather === weather,
          pick: () => customs.set({ weather }),
        })),
      },
      {
        id: "items",
        label: "cup.own.items",
        options: [true, false].map((items) => ({
          text: "",
          key: items ? "cup.own.items.on" : "cup.own.items.off",
          on: settings.items === items,
          pick: () => customs.set({ items }),
        })),
      },
    ];
  });

  /** En ligne : les karts de l'ordinateur, tant qu'il reste de la place */
  private aisChoice(): Choice {
    const room = CUP_KARTS - Math.max(1, this.members().length);
    const ais = this.guest()
      ? (this.multi.cup.view()?.ais ?? 0)
      : Math.min(this.ais(), room);
    return {
      id: "ais",
      label: "online.cup.ais",
      options: Array.from({ length: room + 1 }, (_, count) => ({
        text: String(count),
        on: ais === count,
        pick: () => this.ais.set(count === room ? CUP_KARTS : count),
      })),
    };
  }

  /** L'hôte : ce qu'il change part tout de suite chez ses amis */
  private share() {
    const cup = this.online() && !this.guest() ? this.customs.cup() : null;
    const ais = this.ais();
    if (cup) {
      const { name, races, settings } = cup;
      untracked(() => this.multi.cup.compose({ name, races, settings, ais }));
    }
  }

  constructor() {
    this.sfx.setOverlay(true);
    this.customs.open();
    effect(() => this.share());
    afterNextRender(() => this.enter("tracks"));
    const sub = this.pad.pressed$.subscribe(({ button, driving }) => {
      if (!driving && button === PAD.X) {
        this.removeFocused();
      } else if (!driving && button === PAD.LB && this.online()) {
        this.take();
      }
    });
    inject(DestroyRef).onDestroy(() => sub.unsubscribe());
  }

  ngOnDestroy() {
    this.sfx.setOverlay(false);
  }

  private short(cup: { races: string[]; settings: { cc: string } }): string {
    const n = cup.races.length;
    const cc =
      DIFFICULTIES.find(({ id }) => id === cup.settings.cc)?.label ?? "";
    const key = n === 0 ? "short0" : n === 1 ? "shortOne" : "short";
    return this.i18n.t(`cup.own.${key}`, { n, cc });
  }

  // ---- Les gestes ----

  /** Un ami : il propose ce circuit, ou retire sa proposition */
  add(id: string) {
    if (!this.fits(id)) {
      this.sfx.play("back");
      return;
    }
    if (this.guest()) {
      const asked = this.mine() === id;
      this.multi.cup.ask(asked ? null : id);
      this.sfx.play(asked ? "back" : "confirm");
      return;
    }
    this.sfx.play(this.customs.add(id) ? "confirm" : "back");
    // (la bande d'un téléphone suit la dernière course)
    this.later(() => {
      const last = this.item(this.count() - 1);
      last?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    });
  }

  /** L'hôte prend la proposition d'un ami (la première, sans `id`) */
  take(id = this.asking()?.id) {
    const course = id && this.multi.cup.view()?.asks[id];
    if (this.guest() || !id || !course) {
      return;
    }
    if (this.full()) {
      this.sfx.play("back");
      return;
    }
    this.add(course);
    this.dismiss(id);
  }

  /** L'hôte l'écarte ; un ami retire la sienne */
  dismiss(id: string) {
    if (this.guest()) {
      this.multi.cup.ask(null);
    } else {
      this.multi.cup.dismiss(id);
    }
    this.later(() => {
      if (!this.host.nativeElement.contains(document.activeElement)) {
        this.enter(this.view());
      }
    });
  }

  pick(at: number) {
    if (!this.dragging && !this.guest()) {
      this.held.set(false);
      this.picked.set(at);
    }
  }

  /** (tenue, une course déplacée reprend le focus : elle reste en main) */
  onFocus(at: number) {
    if (!this.held() && !this.guest()) {
      this.picked.set(at);
    }
  }

  remove(at: number) {
    const focused = this.focusedRace() >= 0;
    this.held.set(false);
    this.customs.remove(at);
    const left = this.count();
    this.picked.set(Math.min(at, left - 1));
    this.sfx.play("back");
    if (focused) {
      this.later(() =>
        left > 0 ? this.focusRace(this.picked()) : this.enter("tracks")
      );
    }
  }

  select(at: number) {
    this.sure.set(-1);
    this.picked.set(-1);
    this.customs.open(at);
  }

  erase(at: number) {
    if (this.sure() !== at) {
      this.sure.set(at);
      return;
    }
    this.sure.set(-1);
    this.picked.set(-1);
    this.customs.erase(at);
  }

  shuffle() {
    this.picked.set(-1);
    this.customs.shuffle((id) => this.fits(id));
  }

  rename(input: HTMLInputElement) {
    this.customs.rename(input.value);
    input.value = this.cup()?.name ?? "";
  }

  editName() {
    const input = this.nameInput()?.nativeElement;
    input?.focus();
    input?.select();
  }

  save() {
    if (this.customs.dirty()) {
      this.customs.save();
    }
  }

  /** Courir la coupe l'enregistre */
  go() {
    const cup = this.ready() ? this.customs.save() : null;
    if (cup) {
      this.launched.emit(cup);
    } else {
      this.sfx.play("back");
    }
  }

  // ---- Une course déplacée à la souris, au doigt ----

  /** `strip` : la bande d'un téléphone, où seule la course choisie se déplace */
  grab(event: PointerEvent, at: number, strip = false) {
    if (this.guest() || event.button !== 0 || (strip && this.picked() !== at)) {
      return;
    }
    this.picked.set(at);
    this.held.set(true);
    this.dragging = true;
  }

  onDrag(event: PointerEvent) {
    if (!this.dragging) {
      return;
    }
    const items = [...(this.list()?.nativeElement.children ?? [])]
      .slice(0, this.count())
      .map((item) => item.getBoundingClientRect());
    let to = this.picked();
    let least = Infinity;
    for (const [k, { left, top, width, height }] of items.entries()) {
      const away = Math.hypot(
        event.clientX - left - width / 2,
        event.clientY - top - height / 2
      );
      if (away < least) {
        [least, to] = [away, k];
      }
    }
    this.shift(to);
  }

  drop() {
    if (this.dragging) {
      this.held.set(false);
      // (le clic qui suit le geste ne choisit rien d'autre)
      setTimeout(() => (this.dragging = false));
    }
  }

  private shift(to: number) {
    const from = this.picked();
    if (to !== from && to >= 0 && to < this.count()) {
      this.customs.move(from, to);
      this.picked.set(to);
      this.sfx.play("move");
    }
  }

  // ---- Le clavier et la manette ----

  /**
   * Les flèches vont au plus proche dans leur sens, Entrée appuie, Suppr retire une
   * course, C la prend en main (les flèches la déplacent), Tab passe à la partie
   * suivante, Échap referme
   */
  onKey(event: KeyboardEvent) {
    const input = this.nameInput()?.nativeElement;
    if (event.target === input && input) {
      if (event.key === "Enter" || event.key === "Escape") {
        event.preventDefault();
        if (event.key === "Escape") {
          input.value = this.cup()?.name ?? "";
        }
        this.pencil()?.nativeElement.focus();
      }
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    const arrow = ARROWS[event.key];
    if (arrow) {
      event.preventDefault();
      if (this.held()) {
        this.shift(this.picked() + arrow[0] + arrow[1]);
        this.later(() => this.focusRace(this.picked()));
      } else {
        this.walk(arrow);
      }
    } else
      switch (event.key) {
        case "Escape": {
          event.preventDefault();
          if (this.held()) {
            this.held.set(false);
          } else {
            this.closed.emit();
          }

          break;
        }
        case "Tab": {
          event.preventDefault();
          // (LB prend la proposition d'un ami)
          if (event.shiftKey && this.online() && this.padActive()) {
            break;
          }
          this.turn(event.shiftKey ? -1 : 1);

          break;
        }
        case "Delete":
        case "Backspace": {
          event.preventDefault();
          this.removeFocused();

          break;
        }
        default:
          if (event.repeat || this.guest()) {
            break;
          }
          if (event.key.toLowerCase() === "p" && this.online()) {
            this.take();
          } else if (event.key.toLowerCase() === "c") {
            const at = this.focusedRace();
            if (at >= 0) {
              this.picked.set(at);
              this.held.update((held) => !held);
            }
          }
      }
  }

  private removeFocused() {
    const at = this.focusedRace();
    if (at >= 0 && !this.guest()) {
      this.remove(at);
    }
  }

  private later(run: () => void) {
    afterNextRender(run, { injector: this.injector });
  }

  private item(at: number): Element | undefined {
    return at < 0 ? undefined : this.list()?.nativeElement.children[at];
  }

  private focusedRace(): number {
    const item = document.activeElement?.closest<HTMLElement>("[data-race]");
    return item && this.host.nativeElement.contains(item)
      ? Number(item.dataset["race"])
      : -1;
  }

  private focusRace(at: number) {
    this.item(at)?.querySelector<HTMLElement>("[data-nav]")?.focus();
  }

  /** Ce qui se vise, visible */
  private targets(within: ParentNode = this.host.nativeElement) {
    return [...within.querySelectorAll<HTMLElement>("[data-nav]")].filter(
      (one) => one.getClientRects().length > 0
    );
  }

  private walk([dx, dy]: readonly [number, number]) {
    const from = document.activeElement as HTMLElement | null;
    if (!from?.matches("[data-nav]")) {
      this.enter("tracks");
      return;
    }
    const middle = (one: HTMLElement) => {
      const { left, top, width, height } = one.getBoundingClientRect();
      return [left + width / 2, top + height / 2] as const;
    };
    const [x, y] = middle(from);
    let best: HTMLElement | null = null;
    let least = Infinity;
    for (const one of this.targets()) {
      const [ox, oy] = middle(one);
      const along = (ox - x) * dx + (oy - y) * dy;
      const across = Math.abs((ox - x) * dy) + Math.abs((oy - y) * dx);
      const away = along + across * 2.5;
      if (one !== from && along > 4 && away < least) {
        [best, least] = [one, away];
      }
    }
    best?.focus();
  }

  private turn(by: number) {
    const part = document.activeElement?.closest<HTMLElement>("[data-part]")
      ?.dataset["part"] as Part | undefined;
    let at = part ? PARTS.indexOf(part) : -1;
    do {
      at = (at + by + PARTS.length) % PARTS.length;
    } while (
      (PARTS[at] === "mine" && this.count() === 0) ||
      (PARTS[at] === "cups" && this.guest())
    );
    this.sfx.play("move");
    this.enter(PARTS[at]);
  }

  /** À une partie de l'écran : son onglet ouvert, son premier choix visé */
  private enter(part: Part) {
    this.held.set(false);
    this.view.set(part === "mine" ? "tracks" : part);
    this.later(() => {
      const box = this.host.nativeElement.querySelector<HTMLElement>(
        `[data-part="${part}"]`
      );
      const all = box ? this.targets(box) : [];
      const on = all.find((one) => one.getAttribute("aria-current") === "true");
      (on ?? all[0])?.focus({ preventScroll: part === "tracks" });
    });
  }
}
