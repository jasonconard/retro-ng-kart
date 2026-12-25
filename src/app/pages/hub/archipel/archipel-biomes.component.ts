import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from "@angular/core";
import { ArchipelService } from "../../../engine/hub/archipel/archipel.service";
import { BRUSH_RADIUS } from "../../../engine/hub/archipel/land-tools";
import { PAINTS, Paint } from "../../../engine/hub/archipel/paint";
import type { Aim } from "../../../engine/hub/archipel/track";
import { GamepadService } from "../../../engine/services/gamepad.service";
import { IconComponent } from "../../../menu/ui/icon.component";
import {
  I18nService,
  TextKey,
  TranslatePipe,
} from "../../../shared/i18n/i18n.service";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";
import { ArchipelDialsComponent } from "./archipel-dials.component";
import {
  ArchipelFamiliesComponent,
  FamilyChip,
} from "./archipel-families.component";
import { ArchipelToolsComponent } from "./archipel-tools.component";
import { BuildPanel, after } from "./build-panel";
import {
  BIOME_TOOLS,
  BRUSH_STEP,
  biomeThumb,
  brushChange,
  brushDials,
} from "./land-catalog";

type Filter = "known" | "unknown";

/** Montrés avec leur cadenas après les biomes découverts, nommés par « À découvrir » */
const TEASED = 2;

/** L'onglet Biomes : le pinceau, le seau, la pipette ; un biome se peint une fois vu */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-archipel-biomes",
  templateUrl: "./archipel-biomes.component.html",
  styleUrl: "./archipel-biomes.component.scss",
  providers: [{ provide: BuildPanel, useExisting: ArchipelBiomesComponent }],
  imports: [
    ArchipelDialsComponent,
    ArchipelFamiliesComponent,
    ArchipelToolsComponent,
    IconComponent,
    TranslatePipe,
  ],
})
export class ArchipelBiomesComponent extends BuildPanel {
  readonly land = inject(ArchipelService).land;
  readonly pad = inject(GamepadService);
  private readonly sfx = inject(MenuSfxService);
  private readonly i18n = inject(I18nService);

  /** Les réglages ouverts (un téléphone : derrière leur bouton) */
  readonly open = input(false);

  readonly tools = BIOME_TOOLS;
  readonly filter = signal<Filter>("known");
  private readonly known = computed(() =>
    PAINTS.filter((paint) => this.land.known().has(paint))
  );
  private readonly unknown = computed(() =>
    PAINTS.filter((paint) => !this.land.known().has(paint))
  );
  readonly families = computed(() => {
    const [known, unknown] = [this.known().length, this.unknown().length];
    const chips: FamilyChip<Filter>[] = [
      { id: "known", label: "arch.known", n: known },
      { id: "unknown", label: "arch.unknown", n: unknown },
    ];
    return unknown > 0 ? chips : chips.slice(0, 1);
  });
  readonly drawer = computed(() =>
    this.filter() === "known"
      ? [...this.known(), ...this.unknown().slice(0, TEASED)]
      : this.unknown()
  );

  /** Ce qu'il reste à découvrir, les premiers nommés ; null : plus rien */
  readonly hint = computed(() => {
    const [a, b] = this.unknown().map((paint) =>
      this.i18n.t(`arch.the.${paint}`)
    );
    if (!a) {
      return null;
    }
    const key: TextKey = b ? "arch.discover.two" : "arch.discover.one";
    return { key, a, b };
  });

  /** Un outil dont la taille et le bord comptent */
  readonly brushing = computed(() => {
    const tool = this.land.biomeTool();
    return tool === "paint" || tool === "even";
  });
  readonly dials = computed(() => brushDials(this.land.brush(), BRUSH_RADIUS));
  readonly toolKey = computed(
    () => BIOME_TOOLS.find(({ id }) => id === this.land.biomeTool()).label
  );
  readonly biomeKey = (paint: Paint) => `arch.biome.${paint}` as const;
  readonly photo = biomeThumb;
  readonly brushChange = brushChange;

  constructor() {
    super();
    this.reveal();
  }

  // ---- Commandé par l'écran (BuildPanel) ----

  use(aim: Aim, touch: boolean) {
    const { land } = this;
    const tool = land.biomeTool();
    if (land.use(aim)) {
      this.sfx.play(tool === "fill" ? "confirm" : "move");
    } else if (tool === "sample") {
      // (prélevé : le pinceau revient en main)
      const taken = land.biomeTool() !== tool;
      this.sfx.play(taken ? "move" : "back");
      if (taken) {
        this.filter.set("known");
        this.reveal();
      }
    }
    if (touch) {
      land.point(null);
    }
  }

  setTool(n: number) {
    this.land.setBiomeTool(BIOME_TOOLS[n].id);
  }

  toolAt(): number {
    return BIOME_TOOLS.findIndex(({ id }) => id === this.land.biomeTool());
  }

  picked(): boolean {
    return false;
  }

  turn() {
    // (rien à tourner)
  }

  raise(by: 1 | -1) {
    this.grow(by);
  }

  grow(by: 1 | -1, held = false) {
    if (this.brushing()) {
      const { radius } = this.land.brush();
      this.land.setBrush({ radius: radius * BRUSH_STEP ** by });
      if (!held) {
        this.sfx.play("move");
      }
    }
  }

  remove() {
    // (rien de choisi : effacer, c'est repeindre)
  }

  /** Le biome suivant, parmi les découverts */
  nextTile(way: 1 | -1) {
    this.filter.set("known");
    this.take(after(this.known(), this.land.paint(), way));
    this.reveal();
  }

  nextFamily(way: 1 | -1) {
    const ids = this.families().map(({ id }) => id);
    this.filter.set(after(ids, this.filter(), way));
    this.sfx.play("move");
  }

  unpick(): boolean {
    return false;
  }

  follow() {
    // (rien ne se place sur l'île)
  }

  // ---- Le tiroir, les réglages ----

  take(paint: Paint) {
    this.sfx.play(this.land.takePaint(paint) ? "move" : "error");
  }
}
