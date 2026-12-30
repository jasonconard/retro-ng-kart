import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  viewChild,
} from "@angular/core";
import { HubRaceHud } from "../../../engine/hub/race/hub-race";
import { IconComponent } from "../../../menu/ui/icon.component";
import { StartGaugeComponent } from "../../../shared/start-gauge/start-gauge.component";
import { LapTimePipe } from "../../../shared/pipes/lap-time.pipe";
import { TimePipe } from "../../../shared/pipes/time.pipe";
import { ArenaHudComponent } from "../../../shared/arena-hud/arena-hud.component";
import { ArenaHudState, ArenaMarker } from "../../../engine/arena/arena-hud";
import { I18nService, TranslatePipe } from "../../../shared/i18n/i18n.service";
import type { HudKey } from "../../../shared/i18n/areas/hud-text";

type Notice = NonNullable<HubRaceHud["notice"]>;

const NOTICES: Record<Notice, HudKey> = {
  missed: "hud.notice.missed",
  offroad: "hud.notice.offroad",
  dome: "hud.notice.dome",
  water: "hud.notice.water",
  fall: "hud.notice.fall",
};

const BATTLE_NOTICES: Record<Notice, HudKey> = {
  missed: "hud.arenaNotice.missed",
  offroad: "hud.arenaNotice.offroad",
  dome: "hud.arenaNotice.dome",
  water: "hud.arenaNotice.water",
  fall: "hud.arenaNotice.fall",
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
  imports: [
    IconComponent,
    StartGaugeComponent,
    LapTimePipe,
    TimePipe,
    ArenaHudComponent,
    TranslatePipe,
  ],
  host: { "[class.touch]": "touch()" },
})
export class HubRaceHudComponent {
  private readonly i18n = inject(I18nService);
  readonly hud = input.required<HubRaceHud>();
  /** A touch screen: the standings beside the minimap, under the bar */
  readonly touch = input(false);
  /** A race together: the players' karts loaded, of those racing (null: unknown) */
  readonly readies = input<{ n: number; of: number } | null>(null);
  /** An arena's game: its marks over the karts and the places (their labels) */
  readonly markers = input<ArenaMarker[]>([]);
  /** Destruction : le joueur hors course termine la manche */
  readonly roundEnded = output<void>();
  /** ... il suit un autre kart : le précédent (-1), le suivant (1) */
  readonly watchOther = output<-1 | 1>();
  /**
   * The arena HUD (a battle's hearts' arc, another game's marks' layer: placed by
   * the hub)
   */
  readonly arena = viewChild(ArenaHudComponent);

  readonly notice = computed(() => {
    const hud = this.hud();
    const notice = hud.notice;
    // (a battle: back into the arena, not onto a track)
    if (notice && hud.battle) {
      return this.i18n.t(BATTLE_NOTICES[notice]);
    }
    return notice ? this.i18n.t(NOTICES[notice]) : null;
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
