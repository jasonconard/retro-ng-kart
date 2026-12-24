import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from "@angular/core";
import {
  CARNET_PLACES,
  CARNET_REGIONS,
} from "../../../engine/hub/carnet/carnet-catalog";
import {
  CarnetService,
  placeThumb,
} from "../../../engine/hub/carnet/carnet.service";
import {
  Challenge,
  MEDAL_COINS,
} from "../../../engine/hub/challenges/challenge-catalog";
import { ChallengeService } from "../../../engine/hub/challenges/challenge.service";
import { ZONE_COVERS } from "../../../engine/hub/progression/zone-progress";
import { IconComponent } from "../../../menu/ui/icon.component";
import { TextKey, TranslatePipe } from "../../../shared/i18n/i18n.service";
import { StaggerDirective } from "../../../shared/motion/stagger.directive";
import { CarnetEntry } from "../hub-carnet/carnet-entries";
import { ChallengeTexts } from "./challenge-texts";

/** A place found this near a challenge's start lends it its picture (map px) */
const NEAR_START = 1600;

/**
 * The panel over a zone's page (design/roam-riders.pen, « Défi ouvert »): a challenge
 * (its medals and their coins, the record, « Voyage rapide », « Suivre », the ghost),
 * or a rare animal not met yet, its stele's poem and the conditions it shows in. On the
 * right; a phone upright: from the bottom.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-progression-sheet",
  templateUrl: "./progression-sheet.component.html",
  styleUrls: ["./progression-sheet.component.scss"],
  imports: [IconComponent, TranslatePipe, StaggerDirective],
})
export class ProgressionSheetComponent {
  readonly challenges = inject(ChallengeService);
  private readonly carnet = inject(CarnetService);
  readonly texts = inject(ChallengeTexts);

  readonly challenge = input<Challenge | null>(null);
  /** The rare animal, its hint read or not */
  readonly rare = input<CarnetEntry | null>(null);
  readonly closed = output<void>();
  /** Taken to the challenge's start: the pause to close */
  readonly travelled = output<void>();

  readonly busy = signal(false);
  readonly medals = [
    { key: "ch.medal.1" as TextKey, coins: MEDAL_COINS[1] },
    { key: "ch.medal.2" as TextKey, coins: MEDAL_COINS[2] - MEDAL_COINS[1] },
    { key: "ch.medal.3" as TextKey, coins: MEDAL_COINS[3] - MEDAL_COINS[2] },
  ];
  readonly medal = computed(
    () => this.challenges.medals()[this.challenge()?.id ?? ""] ?? 0
  );
  readonly followed = computed(
    () => this.challenges.tracked()?.id === this.challenge()?.id
  );

  /** The start's picture: the place found nearest it, else its zone's; none: null */
  readonly photo = computed(() => {
    const challenge = this.challenge();
    if (!challenge) {
      return null;
    }
    const start = this.challenges.startOf(challenge);
    const found = this.carnet.places();
    let best: string | null = null;
    let far = NEAR_START;
    for (const place of start ? CARNET_PLACES : []) {
      const [at] = place.points;
      const d = Math.hypot(at.x - start!.x, at.y - start!.y);
      if (found[place.id] && d < far) {
        far = d;
        best = place.id;
      }
    }
    if (!best && CARNET_REGIONS.some((r) => r.id === challenge.region)) {
      best = ZONE_COVERS[challenge.region];
    }
    return best ? (this.carnet.photo(best) ?? placeThumb(best)) : null;
  });

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() =>
      host.querySelector<HTMLElement>("[data-first]")?.focus()
    );
  }

  async travel() {
    const challenge = this.challenge();
    if (!challenge?.start || this.busy()) {
      return;
    }
    this.busy.set(true);
    const there = await this.challenges.travel(challenge);
    this.busy.set(false);
    if (there) {
      this.travelled.emit();
    }
  }

  follow() {
    const challenge = this.challenge();
    if (challenge?.start) {
      this.challenges.track(challenge);
    }
  }
}
