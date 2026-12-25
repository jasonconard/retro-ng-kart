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
import { BRUSH_RADIUS } from "../../../engine/hub/archipel/land-tools";
import { LEVEL_HEIGHT, Pose } from "../../../engine/hub/archipel/pieces";
import { SHAPES, ShapeKind, infoOf } from "../../../engine/hub/archipel/shapes";
import type { Aim } from "../../../engine/hub/archipel/track";
import { GamepadService } from "../../../engine/services/gamepad.service";
import { IconComponent } from "../../../menu/ui/icon.component";
import { TranslatePipe } from "../../../shared/i18n/i18n.service";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";
import { ArchipelDialsComponent } from "./archipel-dials.component";
import { ArchipelFamiliesComponent } from "./archipel-families.component";
import { ArchipelToolsComponent } from "./archipel-tools.component";
import { BuildPanel, Pin, after } from "./build-panel";
import {
  BRUSH_STEP,
  Dial,
  RELIEF_TOOLS,
  SHAPE_ART,
  SHAPE_FAMILIES,
  ShapeFilter,
  brushChange,
  brushDials,
  dialValue,
  shapeDials,
} from "./land-catalog";

/** L'onglet Relief : les formes du terrain, leurs réglages, le pinceau qui adoucit */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-archipel-relief",
  templateUrl: "./archipel-relief.component.html",
  styleUrl: "./archipel-relief.component.scss",
  providers: [{ provide: BuildPanel, useExisting: ArchipelReliefComponent }],
  imports: [
    ArchipelDialsComponent,
    ArchipelFamiliesComponent,
    ArchipelToolsComponent,
    IconComponent,
    TranslatePipe,
  ],
})
export class ArchipelReliefComponent extends BuildPanel {
  private readonly archipel = inject(ArchipelService);
  readonly land = this.archipel.land;
  readonly pad = inject(GamepadService);
  private readonly sfx = inject(MenuSfxService);

  /** Les réglages ouverts (un téléphone : derrière leur bouton) */
  readonly open = input(false);

  private readonly chosenBar = viewChild<ElementRef<HTMLElement>>("chosenBar");

  readonly tools = RELIEF_TOOLS;
  readonly families = SHAPE_FAMILIES;
  readonly art = SHAPE_ART;
  readonly family = signal<ShapeFilter>("all");
  readonly drawer = computed(() => {
    const family = this.family();
    return SHAPES.filter((one) => family === "all" || one.family === family);
  });

  /** Le pinceau en main : ses réglages à la place de ceux d'une forme */
  readonly brushing = computed(() => this.land.reliefTool() === "soften");
  readonly shapeDials = computed(() => shapeDials(this.land.tuned()));
  readonly brushDials = computed(() =>
    brushDials(this.land.softBrush(), BRUSH_RADIUS)
  );
  readonly toolKey = computed(
    () => RELIEF_TOOLS.find(({ id }) => id === this.land.reliefTool()).label
  );
  readonly shapeKey = (kind: ShapeKind) => `arch.shape.${kind}` as const;

  /** Où se voit la forme choisie : son sommet */
  private readonly top: Pose = { x: 0, y: 0, dir: 0, level: 0 };

  constructor() {
    super();
    this.reveal();
  }

  // ---- Commandé par l'écran (BuildPanel) ----

  use(aim: Aim, touch: boolean) {
    const { land } = this;
    const [tool, chosen] = [land.reliefTool(), land.chosen()];
    if (land.use(aim)) {
      const sound = { place: "confirm", erase: "back" } as const;
      this.sfx.play(sound[tool as keyof typeof sound] ?? "move");
    } else if (land.fault()) {
      this.sfx.play("back");
    } else if (land.chosen() !== chosen) {
      this.sfx.play("move");
    }
    if (touch && !land.fault()) {
      land.point(null);
    }
  }

  setTool(n: number) {
    this.land.setReliefTool(RELIEF_TOOLS[n].id);
  }

  toolAt(): number {
    return RELIEF_TOOLS.findIndex(({ id }) => id === this.land.reliefTool());
  }

  picked(): boolean {
    return !!this.land.chosen();
  }

  turn() {
    this.adjust(() => this.land.turn());
  }

  raise(by: 1 | -1) {
    if (this.brushing()) {
      this.grow(by);
      return;
    }
    // (un lac n'a pas de hauteur : sa largeur)
    const { height } = infoOf(this.land.tuned().kind);
    this.adjust(() => (height ? this.land.lift(by) : this.land.grow(by)));
  }

  grow(by: 1 | -1, held = false) {
    if (this.brushing()) {
      const { radius } = this.land.softBrush();
      this.land.setBrush({ radius: radius * BRUSH_STEP ** by });
      if (!held) {
        this.sfx.play("move");
      }
    } else if (!held) {
      this.adjust(() => this.land.grow(by));
    }
  }

  remove() {
    if (this.land.chosen()) {
      this.land.removeChosen();
      this.sfx.play("back");
    }
  }

  nextTile(way: 1 | -1) {
    const kinds = this.drawer().map(({ kind }) => kind);
    this.take(after(kinds, this.land.kind(), way));
    this.reveal();
  }

  /** Une forme choisie : sa taille (sa hauteur est sur la croix, de haut en bas) */
  override side(way: 1 | -1) {
    if (this.picked()) {
      this.grow(way);
    } else {
      this.nextTile(way);
    }
  }

  nextFamily(way: 1 | -1) {
    const ids = SHAPE_FAMILIES.map(({ id }) => id);
    this.family.set(after(ids, this.family(), way));
    this.sfx.play("move");
  }

  unpick(): boolean {
    if (!this.land.chosen()) {
      return false;
    }
    this.land.setReliefTool("place");
    return true;
  }

  follow(pin: Pin) {
    const bar = this.chosenBar();
    const shape = this.land.chosen();
    if (bar && shape) {
      const { top } = this;
      top.x = shape.x;
      top.y = shape.y;
      top.level =
        infoOf(shape.kind).family === "high" ? shape.height / LEVEL_HEIGHT : 0;
      pin(bar.nativeElement, top, -64);
    }
  }

  // ---- Le tiroir, les réglages ----

  take(kind: ShapeKind) {
    this.land.take(kind);
    this.sfx.play("move");
  }

  tuneShape({ dial, value }: { dial: Dial<string>; value: number }) {
    this.land.tune({ [dial.id]: dialValue(dial, value) });
  }

  readonly brushChange = brushChange;

  /** Régler d'un cran la forme choisie, ou celle qu'on s'apprête à poser */
  private adjust(change: () => void) {
    const { land } = this;
    if (land.chosen() || land.reliefTool() === "place") {
      const before = land.tuned();
      change();
      this.sfx.play(land.tuned() === before ? "back" : "move");
    }
  }
}
