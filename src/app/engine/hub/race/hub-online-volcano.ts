import { Racer } from "../../models/racer";
import { ERUPT_BOMBS_MAX, EruptMessage } from "../../multi/multi-protocol";
import { Eruption } from "../../world/volcano";

/**
 * The volcano of a race of the island run together (an online party): its
 * eruptions the same for everybody, round the races' own (world/volcano.ts).
 *
 * The HOST draws them (as alone, a little ahead: ERUPTION_LEAD) and tells the guests
 * racing when each starts, on the race's clock (ms after the start, which every
 * side has from the host's « go »), and where its bombs fall. A GUEST draws none: it
 * plays the host's at the same moment on its own clock. A bomb landing on a kart is
 * judged by the kart's own side, as the circuit's traps (the host for itself, its
 * AIs and the karts of the guests lost it drives): the karts driven elsewhere are
 * left to theirs. A message lost is an eruption missed, nothing more.
 */

/** An eruption drawn by the host starts this long after (ms): the guests told in time */
export const ERUPTION_LEAD = 600;
/** The host's eruptions aim at each human kart this long in turn (ms) */
const AIM_TURN = 7000;

/** The host: an eruption as told to the guests (`start`: the race's start, its clock) */
export function eruptMessage(eruption: Eruption, start: number): EruptMessage {
  return {
    t: "erupt",
    at: Math.max(0, Math.round(eruption.at - start)),
    b: eruption.targets
      .slice(0, ERUPT_BOMBS_MAX)
      .map(([x, y]) => [Math.round(x), Math.round(y)]),
  };
}

/** A guest: the host's eruption on its own clock (`start`: its race's start) */
export function eruptionOf(message: EruptMessage, start: number): Eruption {
  return {
    at: start + message.at,
    targets: message.b.map(([x, y]) => [x, y]),
  };
}

/**
 * The host: whom its eruptions aim at (half their bombs near that kart, as alone at
 * the player): each human kart in turn, a while each
 */
export function eruptionAim(
  humans: readonly Racer[],
  player: Racer,
  now: number
): Racer {
  if (humans.length === 0) {
    return player;
  }
  return humans[Math.floor(Math.max(0, now) / AIM_TURN) % humans.length];
}
