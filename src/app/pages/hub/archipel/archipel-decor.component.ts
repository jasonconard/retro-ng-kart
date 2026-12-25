import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from "@angular/core";
import { ArchipelService } from "../../../engine/hub/archipel/archipel.service";
import { GRASS, heightOf } from "../../../engine/hub/archipel/land";
import {
  DECORS,
  decorImage,
  decorInfo,
} from "../../../engine/hub/archipel/decor-catalog";
import { LEVEL_HEIGHT, Pose } from "../../../engine/hub/archipel/pieces";
import type { Aim } from "../../../engine/hub/archipel/track";
import { HubService } from "../../../engine/hub/hub.service";
import { GamepadService } from "../../../engine/services/gamepad.service";
import { IconComponent } from "../../../menu/ui/icon.component";
import {
  I18nService,
  TextKey,
  TranslatePipe,
} from "../../../shared/i18n/i18n.service";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";
import { ArchipelDialsComponent } from "./archipel-dials.component";
import { ArchipelFamiliesComponent } from "./archipel-families.component";
import { ArchipelToolsComponent } from "./archipel-tools.component";
import { BuildPanel, Pin, after } from "./build-panel";
import {
  DECOR_FILTERS,
  DECOR_TOOLS,
  DecorFilter,
  decorDials,
} from "./decor-catalog";
import type { Dial } from "./land-catalog";

/** L'onglet Décor : ceux des biomes découverts, à poser un par un ou à semer */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-archipel-decor",
  templateUrl: "./archipel-decor.component.html",
  styleUrl: "./archipel-decor.component.scss",
  providers: [{ provide: BuildPanel, useExisting: ArchipelDecorComponent }],
  imports: [
    ArchipelDialsComponent,
    ArchipelFamiliesComponent,
    ArchipelToolsComponent,
    IconComponent,
    TranslatePipe,
  ],
})
export class ArchipelDecorComponent extends BuildPanel {
  readonly decor = inject(ArchipelService).decor;
  readonly pad = inject(GamepadService);
  private readonly hub = inject(HubService);
  private readonly sfx = inject(MenuSfxService);
  private readonly i18n = inject(I18nService);

  /** Les réglages ouverts (un téléphone : derrière leur bouton) */
  readonly open = input(false);

  private readonly chosenBar = viewChild<ElementRef<HTMLElement>>("chosenBar");

  readonly tools = DECOR_TOOLS;
  readonly families = DECOR_FILTERS;
  readonly family = signal<DecorFilter>("all");
  /** Ceux qui se posent d'abord, puis ceux des biomes à découvrir */
  readonly drawer = computed(() => {
    const family = this.family();
    const own = DECORS.filter(
      (one) => family === "all" || one.family === family
    );
    const tiles = own.map(({ id, biome }) => ({
      id,
      open: this.decor.open(id),
      label: this.nameKey(id),
      biome: `arch.biome.${biome}` as TextKey,
    }));
    return [
      ...tiles.filter(({ open }) => open),
      ...tiles.filter(({ open }) => !open),
    ];
  });

  readonly dials = computed(() =>
    decorDials(
      this.decor.tuned(),
      this.decor.count(),
      this.i18n.language() === "en"
    )
  );
  /** Ses variantes (une autre couleur, une autre façade), s'il en a */
  readonly variants = computed(() => {
    const { kind } = this.decor.tuned();
    const { variants } = decorInfo(kind);
    return variants.length > 1
      ? variants.map((_, n) => ({ n, image: decorImage(kind, n) }))
      : [];
  });
  readonly toolKey = computed(
    () => DECOR_TOOLS.find(({ id }) => id === this.decor.tool()).label
  );
  readonly nameKey = (kind: string) => `arch.decor.${kind}` as TextKey;
  readonly image = (kind: string) =>
    decorImage(kind, kind === this.decor.kind() ? this.held() : 0);
  /** La variante du décor en main */
  private readonly held = computed(() =>
    this.decor.chosen() ? 0 : this.decor.tuned().variant
  );

  /** Où se voit le décor choisi : son sommet */
  private readonly top: Pose = { x: 0, y: 0, dir: 0, level: 0 };

  constructor() {
    super();
    this.reveal();
  }

  // ---- Commandé par l'écran (BuildPanel) ----

  use(aim: Aim, touch: boolean) {
    const { decor } = this;
    const [tool, chosen] = [decor.tool(), decor.chosen()];
    if (decor.use(aim)) {
      this.sfx.play(tool === "erase" ? "back" : "confirm");
    } else if (decor.fault()) {
      this.sfx.play("back");
    } else if (decor.chosen() !== chosen) {
      this.sfx.play("move");
    }
    if (touch && !decor.fault()) {
      decor.point(null);
    }
  }

  setTool(n: number) {
    this.decor.setTool(DECOR_TOOLS[n].id);
  }

  toolAt(): number {
    return DECOR_TOOLS.findIndex(({ id }) => id === this.decor.tool());
  }

  picked(): boolean {
    return !!this.decor.chosen();
  }

  turn() {
    this.adjust(() => this.decor.turn());
  }

  raise(by: 1 | -1) {
    this.grow(by);
  }

  grow(by: 1 | -1, held = false) {
    if (!held) {
      this.adjust(() => this.decor.grow(by));
    }
  }

  override vary() {
    this.adjust(() => this.decor.nextVariant());
  }

  remove() {
    if (this.decor.chosen()) {
      this.decor.removeChosen();
      this.sfx.play("back");
    }
  }

  /** Le décor suivant, parmi ceux qui se posent */
  nextTile(way: 1 | -1) {
    const ids = this.drawer()
      .filter(({ open }) => open)
      .map(({ id }) => id);
    if (ids.length > 0) {
      this.take(after(ids, this.decor.kind(), way));
      this.reveal();
    }
  }

  nextFamily(way: 1 | -1) {
    const ids = DECOR_FILTERS.map(({ id }) => id);
    this.family.set(after(ids, this.family(), way));
    this.sfx.play("move");
  }

  unpick(): boolean {
    if (!this.decor.chosen()) {
      return false;
    }
    this.decor.setTool("place");
    return true;
  }

  follow(pin: Pin) {
    const bar = this.chosenBar();
    const decor = this.decor.chosen();
    const land = this.hub.archipel?.land;
    if (bar && decor && land) {
      const { top } = this;
      const high = decorInfo(decor.kind).high * decor.scale;
      top.x = decor.x;
      top.y = decor.y;
      top.level =
        (heightOf(land, decor.x, decor.y) - GRASS + high) / LEVEL_HEIGHT;
      pin(bar.nativeElement, top, -64);
    }
  }

  // ---- Le tiroir, les réglages ----

  take(kind: string) {
    this.sfx.play(this.decor.take(kind) ? "move" : "error");
  }

  setVariant(variant: number) {
    this.adjust(() => {
      this.decor.tune({ variant });
      this.decor.release();
    });
  }

  tune({ dial, value }: { dial: Dial<"scale" | "count">; value: number }) {
    if (dial.id === "count") {
      this.decor.setCount(value);
    } else {
      const [, , start] = decorInfo(this.decor.tuned().kind).scale;
      this.decor.tune({ scale: (value / 100) * start });
    }
  }

  /** Régler d'un cran le décor choisi, ou celui qu'on s'apprête à poser */
  private adjust(change: () => void) {
    const { decor } = this;
    if (
      decor.tool() !== "erase" &&
      (decor.chosen() || decor.tool() !== "pick")
    ) {
      const before = decor.tuned();
      change();
      const same = decor.tuned() === before || !!decor.fault();
      this.sfx.play(same ? "back" : "move");
    }
  }
}
