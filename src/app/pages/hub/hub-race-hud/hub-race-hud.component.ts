import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  viewChild,
} from "@angular/core";
import { HubRaceHud } from "../../../engine/hub/race/hub-race";
import { StartGaugeComponent } from "../../../shared/start-gauge/start-gauge.component";
import { LapTimePipe } from "../../../shared/pipes/lap-time.pipe";
import { TimePipe } from "../../../shared/pipes/time.pipe";
import { ArenaHudComponent } from "../../../shared/arena-hud/arena-hud.component";
import { ArenaHudState, ArenaMarker } from "../../../engine/arena/arena-hud";

const NOTICES: Record<NonNullable<HubRaceHud["notice"]>, string> = {
  missed: "Checkpoint manqué !",
  offroad: "Hors-piste : retour sur la piste",
  dome: "Hors du dôme : retour sur la piste",
  water: "À l'eau : retour sur la piste",
  fall: "Chute : retour au checkpoint",
};

const BATTLE_NOTICES: Record<NonNullable<HubRaceHud["notice"]>, string> = {
  missed: "Retour dans l'arène",
  offroad: "Coincé : retour dans l'arène",
  dome: "Hors du dôme : retour dans l'arène",
  water: "À l'eau : retour dans l'arène",
  fall: "Chute : retour dans l'arène",
};

/**
 * A race run on the island (engine/hub/race/hub-race.ts): what the island's own HUD
 * row does not show (its lap, time and position are in that row, hub-page): the
 * countdown, the standings, the laps' times and why the kart has just been carried
 * back (a checkpoint missed, off the road). Over the island, catching no click.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-hub-race-hud",
  templateUrl: "./hub-race-hud.component.html",
  styleUrls: ["./hub-race-hud.component.scss"],
  imports: [StartGaugeComponent, LapTimePipe, TimePipe, ArenaHudComponent],
  host: { "[class.touch]": "touch()" },
})
export class HubRaceHudComponent {
  readonly hud = input.required<HubRaceHud>();
  /** A touch screen: the standings beside the minimap, under the bar */
  readonly touch = input(false);
  /** A race together: the players' karts loaded, of those racing (null: unknown) */
  readonly readies = input<{ n: number; of: number } | null>(null);
  /** An arena's game: its marks over the karts and the places (their labels) */
  readonly markers = input<ArenaMarker[]>([]);
  private readonly arenaHud = viewChild(ArenaHudComponent);
  /** The arena HUD's layer of marks (placed every frame by the hub) */
  readonly marks = computed<ElementRef<HTMLElement> | undefined>(() =>
    this.arenaHud()?.marks()
  );

  readonly notice = computed(() => {
    const hud = this.hud();
    const notice = hud.notice;
    // (a battle: back into the arena, not onto a track)
    if (notice && hud.battle) {
      return BATTLE_NOTICES[notice];
    }
    return notice ? NOTICES[notice] : null;
  });
  /**
   * A battle: the arena's HUD's state (its rivals, its hearts); another arena game:
   * its own (the bomb's fuse, the zone's points, the flags...)
   */
  readonly battleState = computed<ArenaHudState | null>(() => {
    const battle = this.hud().battle;
    if (!battle) {
      return null;
    }
    if (battle.game) {
      return battle.game;
    }
    const rivals = battle.standings.filter((standing) => !standing.isPlayer);
    return {
      game: "battle",
      hearts: battle.hearts,
      maxHearts: Math.max(battle.maxHearts ?? 3, battle.hearts),
      left: battle.left,
      rivals: rivals.map((standing) => ({
        name: standing.name,
        driverId: standing.driverId ?? "",
        isPlayer: false,
        out: standing.out,
      })),
      // (the knocked out last, the last one out first)
      lastOut: battle.standings.find((standing) => standing.out)?.name ?? null,
      hitsGiven: battle.hitsGiven ?? 0,
    };
  });
  readonly bestLap = computed(() => {
    const times = this.hud().lapTimes;
    return times.length > 0 ? Math.min(...times) : null;
  });
}
