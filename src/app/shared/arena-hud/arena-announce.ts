import { ArenaHudState } from "../../engine/arena/arena-hud";

/**
 * The arena's announcements (the Pencil board « 8 · Annonces par jeu »): one at a
 * time under the timer, its colour saying what it means for the player: gold good for
 * you, red danger, green the epidemic, cyan the zone, blue your team, white neutral.
 */
export type AnnounceTone =
  "gold" | "red" | "white" | "green" | "cyan" | "blue" | "paint";

export interface Announcement {
  /** What happened (a new one replaces the shown one, the same one doesn't) */
  id: string;
  icon: string;
  text: string;
  /** A phone held upright: shorter */
  short?: string;
  tone: AnnounceTone;
  /** Big in the middle of the screen too (« ZONE PRISE +1 ») */
  big?: { eyebrow: string; value: string };
}

/** An announcement stays this long (ms) */
export const ANNOUNCE_TIME = 3000;

/** What has just happened between two states of the HUD (null: nothing to say) */
export function announce(
  prev: ArenaHudState | null,
  next: ArenaHudState
): Announcement | null {
  if (!prev || prev.game !== next.game) {
    return null;
  }
  switch (next.game) {
    case "battle": {
      if (prev.game !== "battle") {
        return null;
      }
      if (next.hearts < prev.hearts) {
        return next.hearts === 0
          ? {
              id: "battle-ko",
              icon: "eye",
              text: "K.O. · tu regardes la fin",
              tone: "white",
            }
          : {
              id: `battle-hit-${next.hearts}`,
              icon: "heart-crack",
              text: "Touché · −1 cœur",
              tone: "red",
            };
      }
      if (next.left === 1 && prev.left > 1 && next.hearts > 0) {
        return {
          id: "battle-last",
          icon: "crown",
          text: "Dernier debout !",
          tone: "gold",
        };
      }
      if (next.left < prev.left && next.lastOut) {
        const byYou = next.hitsGiven > prev.hitsGiven;
        return {
          id: `battle-out-${next.lastOut}`,
          icon: "skull",
          text: `${next.lastOut} K.O.${byYou ? " · par toi" : ""}`,
          tone: byYou ? "gold" : "white",
        };
      }
      return null;
    }
    case "survival": {
      if (prev.game !== "survival") {
        return null;
      }
      if (next.out && !prev.out) {
        return {
          id: "survival-out",
          icon: "flame",
          text: "Météorite · éliminé",
          tone: "red",
        };
      }
      if (!next.out && next.left < prev.left && next.left <= 3) {
        return {
          id: `survival-left-${next.left}`,
          icon: "users",
          text: `Plus que ${next.left} en lice`,
          tone: "white",
        };
      }
      return null;
    }
    case "bomb": {
      if (prev.game !== "bomb") {
        return null;
      }
      if (next.exploded && !prev.exploded) {
        return {
          id: "bomb-boom",
          icon: "flame",
          text: `Boum ! ${next.exploded} perd`,
          tone: "white",
        };
      }
      const had = prev.holder;
      const has = next.holder;
      if (has && has.name !== had?.name) {
        if (has.isPlayer) {
          return {
            id: "bomb-mine",
            icon: "bomb",
            text: "Tu as la bombe",
            tone: "red",
          };
        }
        if (had?.isPlayer) {
          return {
            id: `bomb-passed-${has.name}`,
            icon: "zap",
            text: `Bombe passée à ${has.name}`,
            tone: "gold",
          };
        }
      }
      return null;
    }
    case "virus": {
      if (prev.game !== "virus") {
        return null;
      }
      if (next.infected && !prev.infected) {
        return {
          id: "virus-mine",
          icon: "biohazard",
          text: next.byPotion ? "Contaminé par la potion !" : "Contaminé !",
          short: "Contaminé !",
          tone: "green",
        };
      }
      if (next.potion && !prev.potion) {
        return {
          id: "virus-potion",
          icon: "flask-conical",
          text: "Potion : lance-la, sa flaque contamine",
          short: "Potion : sa flaque contamine",
          tone: "green",
        };
      }
      if (
        next.healthy < prev.healthy &&
        next.healthy > 0 &&
        next.healthy <= 3
      ) {
        return {
          id: `virus-left-${next.healthy}`,
          icon: "users",
          text: `Plus que ${next.healthy} sain${next.healthy > 1 ? "s" : ""}`,
          tone: "green",
        };
      }
      return null;
    }
    case "zone": {
      if (prev.game !== "zone") {
        return null;
      }
      const by = next.takenBy;
      if (by && !prev.takenBy) {
        const points =
          next.scores.find((score) => score.name === by.name)?.points ?? 0;
        const score = `${points} / ${next.target}`;
        return by.isPlayer
          ? {
              id: `zone-mine-${points}`,
              icon: "plus",
              text: `Tu marques · ${score}`,
              tone: "gold",
              big: { eyebrow: "Zone prise", value: "+1" },
            }
          : {
              id: `zone-${by.name}-${points}`,
              icon: "plus",
              text: `${by.name} marque · ${score}`,
              tone: "white",
            };
      }
      return null;
    }
    case "flag": {
      if (prev.game !== "flag") {
        return null;
      }
      const [blues, reds] = next.scores;
      if (blues > prev.scores[0]) {
        return {
          id: `flag-blues-${blues}`,
          icon: "trophy",
          text: `Prise ! Bleus ${blues} – ${reds}`,
          tone: "blue",
        };
      }
      if (reds > prev.scores[1]) {
        return {
          id: `flag-reds-${reds}`,
          icon: "trophy",
          text: `Prise des rouges · ${blues} – ${reds}`,
          tone: "red",
        };
      }
      if (next.carrying && !prev.carrying) {
        return {
          id: "flag-mine",
          icon: "flag",
          text: "Tu as le drapeau",
          tone: "gold",
        };
      }
      if (next.stolen && !prev.stolen) {
        return {
          id: "flag-stolen",
          icon: "siren",
          text: "Ton drapeau est volé !",
          tone: "red",
        };
      }
      if (prev.dropped && !next.dropped && !next.stolen) {
        return {
          id: "flag-home",
          icon: "undo-2",
          text: "Drapeau rendu à sa base",
          tone: "white",
        };
      }
      return null;
    }
    case "paint": {
      if (prev.game !== "paint") {
        return null;
      }
      // (the lead changing hands)
      const [blues, reds] = next.shares;
      const [wasBlues, wasReds] = prev.shares;
      if (blues > reds && wasBlues <= wasReds && wasBlues + wasReds > 0) {
        return {
          id: `paint-blues-${blues}`,
          icon: "trophy",
          text: `Les bleus passent devant · ${blues} %`,
          short: "Les bleus devant",
          tone: "blue",
        };
      }
      if (reds > blues && wasReds <= wasBlues && wasBlues + wasReds > 0) {
        return {
          id: `paint-reds-${reds}`,
          icon: "siren",
          text: `Les rouges passent devant · ${reds} %`,
          short: "Les rouges devant",
          tone: "red",
        };
      }
      return null;
    }
  }
}

/** The game's lasting state under the timer, when nothing is announced */
export function standing(
  state: ArenaHudState,
  timeLeft: string | null
): Announcement | null {
  switch (state.game) {
    case "survival":
      return state.outside && !state.out
        ? {
            id: "survival-outside",
            icon: "shrink",
            text: "Hors de la zone : les météorites te visent",
            short: "Hors de la zone !",
            tone: "red",
          }
        : null;
    case "virus":
      return state.infected
        ? {
            id: "virus-infected",
            icon: "biohazard",
            text: "Contaminé !",
            tone: "green",
          }
        : {
            id: "virus-healthy",
            icon: "shield",
            text: timeLeft ? `Tu es sain · tiens ${timeLeft}` : "Tu es sain",
            tone: "white",
          };
    case "zone":
      return state.open
        ? {
            id: "zone-open",
            icon: "zap",
            text: "Fonce dans la zone !",
            tone: "cyan",
          }
        : null;
    case "paint":
      if (state.ground === "own") {
        return {
          id: "paint-own",
          icon: "paint-roller",
          text: "Sur ta peinture · vitesse +",
          short: "Ta peinture · vitesse +",
          tone: "paint",
        };
      }
      return state.ground === "rival"
        ? {
            id: "paint-rival",
            icon: "paint-roller",
            text: "Sur la peinture rouge · vitesse −",
            short: "Peinture rouge · vitesse −",
            tone: "red",
          }
        : null;
    case "flag":
      if (state.blocked) {
        // (its own flag away: no capture until it is back home)
        return {
          id: "flag-blocked",
          icon: "flag",
          text: "Ton drapeau est volé · récupère-le d'abord",
          short: "Récupère ton drapeau",
          tone: "red",
        };
      }
      return state.carrying
        ? {
            id: "flag-carrying",
            icon: "flag",
            text: "Tu as le drapeau · ramène-le à ta base",
            short: "Ramène le drapeau",
            tone: "gold",
          }
        : null;
    default:
      return null;
  }
}
