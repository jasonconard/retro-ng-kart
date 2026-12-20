import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from "@angular/core";
import { ARENA_GAMES, DIFFICULTIES } from "../../../menu/catalog";
import { HOST_ID } from "../../../engine/multi/multi-session";
import {
  INVITE_WINDOW,
  PROPOSAL_WINDOW,
} from "../../../engine/multi/multi-race";
import { MultiService } from "../../../engine/multi/multi.service";
import { RaceSettings } from "../../../engine/multi/multi-protocol";
import { distanceText } from "../../../shared/speedometer/speedometer";

/** The countdown's refresh (ms) */
const EVERY = 250;
/** The ring's circumference (its radius 26) */
const RING = 2 * Math.PI * 26;

/**
 * A race's settings in a line: « 150cc · 3 tours · objets · IA pour compléter »; an
 * arena's game: « Bombe · sans limite · sans objets · IA pour compléter »
 */
export function settingsLine(settings: RaceSettings): string {
  const arena = settings.arena;
  if (arena) {
    const minutes = Math.round(arena.duration / 60_000);
    return [
      ARENA_GAMES.find((info) => info.id === arena.game)?.name ?? "Bataille",
      arena.game === "battle"
        ? `${arena.hearts} cœur${arena.hearts > 1 ? "s" : ""}`
        : "",
      arena.duration > 0 ? `${minutes} min` : "sans limite de temps",
      settings.items ? (arena.crazy ? "objets fous" : "objets") : "sans objets",
      settings.ai ? "IA pour compléter" : "sans IA",
    ]
      .filter(Boolean)
      .join(" · ");
  }
  const cc =
    DIFFICULTIES.find((info) => info.value === settings.cc)?.label ?? "";
  return [
    cc,
    `${settings.laps} ${settings.laps > 1 ? "tours" : "tour"}`,
    settings.items ? "objets" : "sans objets",
    settings.ai ? "IA pour compléter" : "sans IA",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** A chip of the invitation: a player, where its answer is */
interface Chip {
  id: string;
  text: string;
  color: string;
}

/**
 * A race called over the island, high in the middle: a guest's invitation (MP05: the
 * host launches a race, « Je viens » / « Rester sur l'île », its countdown, who
 * comes), or a guest's proposal to the host (MP07: « On y va tous » / « Pas
 * maintenant »). The kart drives on under it; Enter (the pad's A) says yes.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-hub-race-call",
  templateUrl: "./hub-race-call.component.html",
  styleUrl: "./hub-race-call.component.scss",
})
export class HubRaceCallComponent {
  readonly multi = inject(MultiService);
  /** The proposal's circuit's name (the host's island knows it) */
  readonly courseName = input("");
  /**
   * How far this player is from a circuit's entrance (map px; null: unknown): the
   * proposal's « à 3,4 km de toi »
   */
  readonly distanceOf = input<(course: string) => number | null>(() => null);
  /** The keys shown (a keyboard) */
  readonly keys = input(false);
  /** « On y va tous »: the host's lobby opened for the proposal */
  readonly take = output<void>();
  private readonly now = signal(performance.now());
  readonly ring = RING;

  readonly invitation = this.multi.invitation;
  /** The proposal: only when no invitation shows */
  readonly proposal = computed(() =>
    this.invitation() ? null : this.multi.proposal()
  );

  readonly hostDriver = computed(
    () => this.multi.players().find((p) => p.host)?.look.driver ?? ""
  );

  /** The seconds left, the ring's share left */
  readonly left = computed(() => {
    const until =
      this.invitation()?.deadline ?? this.proposal()?.until ?? this.now();
    return Math.max(0, Math.ceil((until - this.now()) / 1000));
  });
  readonly share = computed(() => {
    const invitation = this.invitation();
    const window = invitation ? INVITE_WINDOW : PROPOSAL_WINDOW;
    const until = invitation?.deadline ?? this.proposal()?.until ?? this.now();
    return Math.min(1, Math.max(0, (until - this.now()) / window));
  });

  /** The proposal's circuit, how far from this player (« à 3,4 km de toi »), as it drives */
  readonly distance = computed(() => {
    const proposal = this.proposal();
    this.now();
    const px = proposal ? this.distanceOf()(proposal.course) : null;
    return px === null ? "" : `à ${distanceText(px)} de toi`;
  });

  /** « lance une course », « lance une partie d'arène » */
  readonly launches = computed(() =>
    this.invitation()?.offer.settings.arena
      ? "lance une partie d'arène"
      : "lance une course"
  );

  readonly line = computed(() => {
    const invitation = this.invitation();
    return invitation ? settingsLine(invitation.offer.settings) : "";
  });

  /** Who comes: the host leaves, the others as they answered (this player: « Toi ») */
  readonly chips = computed((): Chip[] => {
    const invitation = this.invitation();
    if (!invitation) {
      return [];
    }
    return this.multi.players().map((player) => {
      const color = this.multi.colorOf(player.id);
      if (player.id === HOST_ID) {
        return { id: player.id, text: `${player.name} · part`, color };
      }
      const answer = player.me
        ? invitation.mine
        : (invitation.offer.answers[player.id] ?? null);
      const name = player.me ? "Toi" : player.name;
      const text = {
        yes: player.me ? "je viens" : "a accepté",
        no: "reste sur l'île",
      }[answer ?? ""];
      return {
        id: player.id,
        text: `${name} · ${text ?? "?"}`,
        color: answer === "yes" ? "#4be38b" : "#8a8696",
      };
    });
  });

  constructor() {
    const timer = window.setInterval(
      () => this.now.set(performance.now()),
      EVERY
    );
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  /** Yes: « Je viens », or « On y va tous » */
  yes() {
    if (this.invitation()) {
      if (this.invitation()?.mine === null) {
        this.multi.answer(true);
      }
    } else if (this.proposal()) {
      this.take.emit();
    }
  }

  /** No: « Rester sur l'île », or « Pas maintenant » */
  no() {
    if (this.invitation()) {
      this.multi.answer(false);
    } else {
      this.multi.declineProposal();
    }
  }
}
