import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { HintSteleService } from "../../../engine/hub/carnet/hint-steles";
import { IconComponent } from "../../../menu/ui/icon.component";
import { TranslatePipe } from "../../../shared/i18n/i18n.service";

/**
 * A hint stele's card (design « 11 · Faune rare, stèles, PNJ », frame « 2 · Stèle
 * d'indice »): open by itself while the kart is by a stele (hint-steles.ts), its
 * rare animal's poem in italics, its gold line telling the hint written into the
 * notebook (its first reading) or already there; it fades in and out. Centred at the
 * bottom, between the stick and the buttons (a touch screen in landscape), over them
 * (upright), over the site's line (a computer): placed by the hub's page.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-stele-card",
  imports: [IconComponent, TranslatePipe],
  template: `
    @if (steles.card(); as card) {
      <div
        class="card"
        role="status"
        aria-live="polite"
        animate.enter="stele-in"
        animate.leave="stele-out">
        <div class="head">
          <span class="dot"><app-icon name="scroll-text" /></span>
          <span class="kicker">{{ "island.stele.kicker" | t }}</span>
        </div>
        <p class="poem">
          @for (line of card.poem.lines; track $index) {
            <span>{{ line }}</span>
          }
        </p>
        <div class="foot">
          <app-icon name="book-open" />
          @if (card.fresh) {
            {{ "island.stele.added" | t: { name: card.poem.name } }}
          } @else {
            {{ "island.stele.already" | t }}
          }
        </div>
      </div>
    }
  `,
  styleUrls: ["./stele-card.component.scss"],
})
export class SteleCardComponent {
  readonly steles = inject(HintSteleService);
}
