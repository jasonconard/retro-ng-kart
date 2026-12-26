import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
} from "@angular/core";
import { ME } from "../../../engine/hub/cup/cup-run";
import type { CupBoard } from "../../../engine/hub/cup/cup.service";
import { pilotLook, portraitUrl } from "../../../engine/kart3d/kart3d-looks";
import { ControlsService } from "../../../engine/services/controls.service";
import { GamepadService, PAD } from "../../../engine/services/gamepad.service";
import { paintById, paintThumb } from "../../../menu/paints";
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

const MEDALS = ["gold", "silver", "bronze"];
/** « Continuer » pris après ce temps (ms) : la touche des scores ne le passe pas */
const GUARD = 500;

/**
 * Le classement d'une coupe, après les scores de chaque course : les points gagnés, le
 * total, les places prises ou perdues ; à la fin, la place, la coupe gagnée et les
 * pièces. L'allure (et les styles) des scores.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-cup-board",
  templateUrl: "./cup-board.component.html",
  styleUrls: [
    "../../scores/scores.component.scss",
    "./cup-board.component.scss",
  ],
  imports: [IconComponent, KeyCapComponent, PadButtonComponent, TranslatePipe],
  host: {
    class: "s2 s3 s4 s5",
    role: "dialog",
    "aria-modal": "true",
    "[class.victory]": "board().final?.place === 1",
    "(document:keydown)": "onKey($event)",
  },
})
export class CupBoardComponent {
  private readonly pad = inject(GamepadService);
  private readonly i18n = inject(I18nService);
  readonly padActive = this.pad.active;
  readonly touch = inject(ControlsService).isTouchDevice;

  readonly board = input.required<CupBoard>();
  readonly cup = input("");
  /** Le nom du prochain circuit (vide : la coupe est finie) */
  readonly next = input("");
  readonly continued = output<void>();
  /** S'arrêter là : la coupe attend chez son commissaire */
  readonly stopped = output<void>();

  private readonly since = performance.now();

  readonly rows = computed(() =>
    this.board().rows.map((row, i) => ({
      ...row,
      me: row.id === ME,
      color: pilotLook(row.driverId).color,
      portrait: portraitUrl(row.driverId),
      medal: MEDALS[i] ?? "",
      delay: i * 60,
    }))
  );
  readonly mine = computed(() => this.rows().find((row) => row.me));
  readonly medal = computed(() => {
    const place = this.board().final?.place;
    return place ? (MEDALS[place - 1] ?? null) : null;
  });
  readonly metal = computed(() => {
    const medal = this.medal();
    return medal ? this.i18n.t(`cup.board.${medal}.short` as TextKey) : "";
  });
  /** La peinture gagnée à l'instant */
  readonly paint = computed(() => {
    const paint = paintById(this.board().final?.paint);
    return (
      paint && {
        name: this.i18n.language() === "en" ? paint.nameEn : paint.name,
        thumb: paintThumb(paint),
      }
    );
  });
  readonly title = computed(() => {
    const final = this.board().final;
    const medal = this.medal();
    if (!final) {
      return this.i18n.t("cup.board.after", {
        n: this.board().done,
        total: this.board().total,
      });
    }
    return this.i18n.t(
      (medal ? `cup.board.${medal}` : "cup.board.end") as TextKey
    );
  });

  constructor() {
    const sub = this.pad.pressed$.subscribe(({ button, driving }) => {
      if (!driving && button === PAD.X && !this.board().final) {
        this.act("stop");
      }
    });
    inject(DestroyRef).onDestroy(() => sub.unsubscribe());
  }

  act(what: "continue" | "stop") {
    if (performance.now() - this.since < GUARD) {
      return;
    }
    if (what === "stop") {
      this.stopped.emit();
    } else {
      this.continued.emit();
    }
  }

  onKey(event: KeyboardEvent) {
    if (event.repeat) {
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      // (un bouton visé : son propre clic)
      if ((event.target as HTMLElement | null)?.closest?.("button")) {
        return;
      }
      event.preventDefault();
      this.act("continue");
    } else if (event.key === "Escape") {
      event.preventDefault();
      // (rien d'arrêté par mégarde : Échap continue, comme aux scores)
      this.act("continue");
    } else if (event.key.toLowerCase() === "q" && !this.board().final) {
      this.act("stop");
    }
  }
}
