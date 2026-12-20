import { Racer } from "../models/racer";
import { KartRings, TEAM_COLORS } from "./arena-mode";

/** The teams' names, as their colours (TEAM_COLORS): the player's first */
export const TEAM_NAMES = ["Bleus", "Rouges"];

/**
 * Two teams of an arena game (the Drapeau; the Peinture next): the karts alternate in
 * their order, the player first, so it is always blue and 8 karts make 4 against 4
 * (online: in the grid's order, the players spread over both teams, the AIs filling);
 * each kart's team, its colour, its mates and its rivals, the rings of its colour
 * under the karts. The game's rules are its own; this is only who is with whom.
 */
export class ArenaTeams {
  private readonly teams = new Map<Racer, number>();

  constructor(
    readonly racers: readonly Racer[],
    /**
     * Online: the karts in the grid's order, the same on every side (the host
     * first: blue, the first guest red...); none: `racers`
     */
    order: readonly Racer[] = racers
  ) {
    for (const [i, racer] of order.entries()) {
      this.teams.set(racer, i % 2);
    }
  }

  /** 0: blue (the player's), 1: red */
  teamOf(racer: Racer): number {
    return this.teams.get(racer) ?? 0;
  }

  color(racer: Racer): string {
    return TEAM_COLORS[this.teamOf(racer)];
  }

  name(team: number): string {
    return TEAM_NAMES[team] ?? TEAM_NAMES[0];
  }

  same(a: Racer, b: Racer): boolean {
    return this.teamOf(a) === this.teamOf(b);
  }

  /** The karts of a team, in their order */
  members(team: number): Racer[] {
    return this.racers.filter((racer) => this.teamOf(racer) === team);
  }

  /** Each kart's ring in its team's colour */
  paint(rings: KartRings) {
    for (const racer of this.racers) {
      rings.set(racer, this.color(racer));
    }
  }
}
