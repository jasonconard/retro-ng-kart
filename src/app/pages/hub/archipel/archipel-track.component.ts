import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  model,
  signal,
  viewChild,
} from "@angular/core";
import {
  ArchipelService,
  BuildTool,
} from "../../../engine/hub/archipel/archipel.service";
import { Piece } from "../../../engine/hub/archipel/pieces";
import { Aim, trackPath } from "../../../engine/hub/archipel/track";
import {
  TRACK_STYLES,
  TrackStyle,
} from "../../../engine/hub/archipel/track-decks";
import { GamepadService } from "../../../engine/services/gamepad.service";
import { MenuStateService } from "../../../menu/menu-state.service";
import { IconComponent } from "../../../menu/ui/icon.component";
import { TranslatePipe } from "../../../shared/i18n/i18n.service";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";
import { ArchipelFamiliesComponent } from "./archipel-families.component";
import { ArchipelToolsComponent, ToolTile } from "./archipel-tools.component";
import {
  DRAWER,
  DrawerPiece,
  FAMILIES,
  Family,
  lapEstimate,
  linkLabel,
} from "./build-catalog";
import { BuildPanel, Pin, after } from "./build-panel";
import { builtLength, trackState } from "./track-state";

const TOOLS: readonly ToolTile<BuildTool>[] = [
  { id: "place", icon: "plus", label: "arch.tool.place" },
  { id: "pick", icon: "mouse-pointer-2", label: "arch.tool.pick" },
  { id: "copy", icon: "copy", label: "arch.tool.copy" },
  { id: "erase", icon: "trash-2", label: "arch.tool.erase" },
];

/** L'onglet Piste : le tiroir des pièces, les outils, l'état du circuit, ses styles */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-archipel-track",
  templateUrl: "./archipel-track.component.html",
  styleUrl: "./archipel-track.component.scss",
  providers: [{ provide: BuildPanel, useExisting: ArchipelTrackComponent }],
  imports: [
    ArchipelFamiliesComponent,
    ArchipelToolsComponent,
    IconComponent,
    TranslatePipe,
  ],
})
export class ArchipelTrackComponent extends BuildPanel {
  readonly archipel = inject(ArchipelService);
  readonly pad = inject(GamepadService);
  private readonly sfx = inject(MenuSfxService);
  private readonly menu = inject(MenuStateService);

  /** Les styles ouverts (un téléphone : derrière leur bouton) */
  readonly open = model(false);

  private readonly chosenBar = viewChild<ElementRef<HTMLElement>>("chosenBar");
  private readonly bubble = viewChild<ElementRef<HTMLElement>>("bubble");

  readonly tools = TOOLS;
  readonly families = FAMILIES;
  readonly styles = TRACK_STYLES;
  readonly toolKey = computed(
    () => TOOLS.find(({ id }) => id === this.archipel.tool()).label
  );
  readonly family = signal<Family>("all");
  readonly drawer = computed(() => {
    const family = this.family();
    return DRAWER.filter((one) => family === "all" || one.family === family);
  });

  readonly built = computed(() => builtLength(this.archipel));
  readonly state = computed(() => trackState(this.archipel));
  readonly lap = computed(() => {
    const length = this.archipel.length();
    return length > 0 ? lapEstimate(length, this.menu.difficulty().value) : "–";
  });
  readonly bubbleText = computed(() => {
    const link = this.archipel.linkPiece();
    return link ? linkLabel(link.kind) : null;
  });
  readonly styleKey = (style: TrackStyle) => `arch.style.${style}` as const;

  // ---- Commandé par l'écran (BuildPanel) ----

  /** Le bruit d'une pose, d'un choix, d'un refus */
  use(aim: Aim, touch: boolean) {
    const { archipel } = this;
    const before = archipel.pieces();
    const [tool, chosen] = [archipel.tool(), archipel.chosen()];
    archipel.use(aim, touch);
    if (archipel.pieces() !== before) {
      this.sfx.play(tool === "erase" ? "back" : "confirm");
    } else if (archipel.chosen() !== chosen || archipel.tool() !== tool) {
      this.sfx.play("move");
    } else if (archipel.fault()) {
      this.sfx.play("back");
    }
    if (touch && !archipel.fault()) {
      archipel.point(null);
    }
  }

  setTool(n: number) {
    this.archipel.setTool(TOOLS[n].id);
  }

  toolAt(): number {
    return TOOLS.findIndex(({ id }) => id === this.archipel.tool());
  }

  picked(): boolean {
    return !!this.archipel.chosen();
  }

  turn() {
    this.archipel.turn();
    this.sfx.play("move");
  }

  raise(by: 1 | -1) {
    this.archipel.raise(by);
    this.sfx.play(this.archipel.fault() ? "back" : "move");
  }

  grow() {
    // (une pièce a sa taille)
  }

  remove() {
    this.archipel.removeChosen();
    this.sfx.play("back");
  }

  /** La pièce suivante du tiroir, parmi celles qu'on peut poser */
  override vary() {
    this.archipel.setStyle(after(TRACK_STYLES, this.archipel.style(), 1));
    this.sfx.play("move");
  }

  nextTile(way: 1 | -1) {
    const kinds = this.drawer().flatMap(({ kind }) => (kind ? [kind] : []));
    if (kinds.length > 0) {
      this.archipel.take(after(kinds, this.archipel.kind(), way));
      this.sfx.play("move");
    }
  }

  nextFamily(way: 1 | -1) {
    const ids = FAMILIES.map(({ id }) => id);
    this.family.set(after(ids, this.family(), way));
    this.sfx.play("move");
  }

  unpick(): boolean {
    if (!this.archipel.chosen()) {
      return false;
    }
    this.archipel.setTool("place");
    return true;
  }

  /** La barre de la pièce choisie et la bulle du raccord suivent leur pièce */
  follow(pin: Pin) {
    this.pin(pin, this.chosenBar(), this.archipel.chosen(), -64);
    this.pin(pin, this.bubble(), this.archipel.linkPiece(), 26);
  }

  private pin(
    pin: Pin,
    bar: ElementRef<HTMLElement> | undefined,
    piece: Piece | null,
    below: number
  ) {
    if (bar && piece) {
      const path = trackPath(piece);
      pin(bar.nativeElement, path[path.length >> 1], below);
    }
  }

  // ---- Le tiroir, le circuit ----

  take(piece: DrawerPiece) {
    // (déjà en main : sa variante suivante, seul geste d'un téléphone pour ça)
    if (
      piece.kind === this.archipel.kind() &&
      this.archipel.tool() === "place"
    ) {
      this.turn();
    } else {
      this.archipel.take(piece.kind);
      this.sfx.play("move");
    }
  }

  link() {
    if (this.archipel.placeLink()) {
      this.sfx.play("confirm");
    }
  }
}
