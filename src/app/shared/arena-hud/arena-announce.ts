import { ArenaHudState } from "../../engine/arena/arena-hud";
import { HudTr, hudFr } from "../i18n/areas/hud-text";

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

/**
 * What has just happened between two states of the HUD (null: nothing to say), told
 * in the player's language (`t`: French by default)
 */
export function announce(
  prev: ArenaHudState | null,
  next: ArenaHudState,
  t: HudTr = hudFr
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
              text: t("hud.news.koWatch"),
              tone: "white",
            }
          : {
              id: `battle-hit-${next.hearts}`,
              icon: "heart-crack",
              text: t("hud.news.hit"),
              tone: "red",
            };
      }
      if (next.left === 1 && prev.left > 1 && next.hearts > 0) {
        return {
          id: "battle-last",
          icon: "crown",
          text: t("hud.news.lastStanding"),
          tone: "gold",
        };
      }
      if (next.left < prev.left && next.lastOut) {
        const byYou = next.hitsGiven > prev.hitsGiven;
        return {
          id: `battle-out-${next.lastOut}`,
          icon: "skull",
          text: t(byYou ? "hud.news.outByYou" : "hud.news.out", {
            name: next.lastOut,
          }),
          tone: byYou ? "gold" : "white",
        };
      }
      return null;
    }
    case "destruction": {
      if (prev.game !== "destruction") {
        return null;
      }
      if (next.phase === "end" && prev.phase !== "end") {
        return {
          id: `wreck-round-${next.round}`,
          icon: "crown",
          text: next.winner
            ? next.winner.isPlayer
              ? t("hud.news.roundMine")
              : t("hud.news.roundBy", { name: next.winner.name })
            : t("hud.news.roundNone"),
          tone: next.winner?.isPlayer ? "gold" : "white",
        };
      }
      if (next.wrecked && !prev.wrecked) {
        return {
          id: `wreck-mine-${next.round}`,
          icon: "flame",
          text: t("hud.news.wrecked"),
          tone: "red",
        };
      }
      if (next.lastWreck && next.lastWreck !== prev.lastWreck) {
        return {
          id: `wreck-out-${next.round}-${next.lastWreck}`,
          icon: "skull",
          text: t("hud.news.wreckOut", { name: next.lastWreck }),
          tone: "white",
        };
      }
      if (next.timeLeft === 0 && (prev.timeLeft ?? 0) > 0) {
        return {
          id: `wreck-closing-${next.round}`,
          icon: "shrink",
          text: t("hud.news.closing"),
          tone: "red",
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
          text: t("hud.news.meteor"),
          tone: "red",
        };
      }
      if (!next.out && next.left < prev.left && next.left <= 3) {
        return {
          id: `survival-left-${next.left}`,
          icon: "users",
          text: t("hud.news.left", { n: next.left }),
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
          text: t("hud.news.boom", { name: next.exploded }),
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
            text: t("hud.news.bombMine"),
            tone: "red",
          };
        }
        if (had?.isPlayer) {
          return {
            id: `bomb-passed-${has.name}`,
            icon: "zap",
            text: t("hud.news.bombPassed", { name: has.name }),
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
          text: next.byPotion
            ? t("hud.news.infectedPotion")
            : t("hud.news.infected"),
          short: t("hud.news.infected"),
          tone: "green",
        };
      }
      if (next.potion && !prev.potion) {
        return {
          id: "virus-potion",
          icon: "flask-conical",
          text: t("hud.news.potion"),
          short: t("hud.news.potionShort"),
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
          text: t(
            next.healthy > 1
              ? "hud.news.healthyLeft.many"
              : "hud.news.healthyLeft.one",
            { n: next.healthy }
          ),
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
              text: t("hud.news.youScore", { score }),
              tone: "gold",
              big: { eyebrow: t("hud.news.zoneTaken"), value: "+1" },
            }
          : {
              id: `zone-${by.name}-${points}`,
              icon: "plus",
              text: t("hud.news.scores", { name: by.name, score }),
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
          text: t("hud.news.bluesCapture", { blues, reds }),
          tone: "blue",
        };
      }
      if (reds > prev.scores[1]) {
        return {
          id: `flag-reds-${reds}`,
          icon: "trophy",
          text: t("hud.news.redsCapture", { blues, reds }),
          tone: "red",
        };
      }
      if (next.carrying && !prev.carrying) {
        return {
          id: "flag-mine",
          icon: "flag",
          text: t("hud.news.flagMine"),
          tone: "gold",
        };
      }
      if (next.stolen && !prev.stolen) {
        return {
          id: "flag-stolen",
          icon: "siren",
          text: t("hud.news.flagStolen"),
          tone: "red",
        };
      }
      if (prev.dropped && !next.dropped && !next.stolen) {
        return {
          id: "flag-home",
          icon: "undo-2",
          text: t("hud.news.flagHome"),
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
          text: t("hud.news.bluesLead", { n: blues }),
          short: t("hud.news.bluesLeadShort"),
          tone: "blue",
        };
      }
      if (reds > blues && wasReds <= wasBlues && wasBlues + wasReds > 0) {
        return {
          id: `paint-reds-${reds}`,
          icon: "siren",
          text: t("hud.news.redsLead", { n: reds }),
          short: t("hud.news.redsLeadShort"),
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
  timeLeft: string | null,
  t: HudTr = hudFr
): Announcement | null {
  switch (state.game) {
    case "destruction":
      if (state.wrecked || state.phase !== "fight") {
        return null;
      }
      if (state.outside) {
        return {
          id: "wreck-outside",
          icon: "shrink",
          text: t("hud.news.leaving"),
          short: t("hud.news.leavingShort"),
          tone: "red",
        };
      }
      return state.heat > 0
        ? {
            id: "wreck-heat",
            icon: "flame",
            text: t("hud.news.heating"),
            short: t("hud.news.heatingShort"),
            tone: "red",
          }
        : null;
    case "survival":
      return state.outside && !state.out
        ? {
            id: "survival-outside",
            icon: "shrink",
            text: t("hud.news.outside"),
            short: t("hud.news.outsideShort"),
            tone: "red",
          }
        : null;
    case "virus":
      return state.infected
        ? {
            id: "virus-infected",
            icon: "biohazard",
            text: t("hud.news.infected"),
            tone: "green",
          }
        : {
            id: "virus-healthy",
            icon: "shield",
            text: timeLeft
              ? t("hud.news.healthyHold", { time: timeLeft })
              : t("hud.news.healthy"),
            tone: "white",
          };
    case "zone":
      return state.open
        ? {
            id: "zone-open",
            icon: "zap",
            text: t("hud.news.zoneOpen"),
            tone: "cyan",
          }
        : null;
    case "paint":
      if (state.ground === "own") {
        return {
          id: "paint-own",
          icon: "paint-roller",
          text: t("hud.news.ownPaint"),
          short: t("hud.news.ownPaintShort"),
          tone: "paint",
        };
      }
      return state.ground === "rival"
        ? {
            id: "paint-rival",
            icon: "paint-roller",
            text: t("hud.news.rivalPaint"),
            short: t("hud.news.rivalPaintShort"),
            tone: "red",
          }
        : null;
    case "flag":
      if (state.blocked) {
        // (its own flag away: no capture until it is back home)
        return {
          id: "flag-blocked",
          icon: "flag",
          text: t("hud.news.flagBlocked"),
          short: t("hud.news.flagBlockedShort"),
          tone: "red",
        };
      }
      return state.carrying
        ? {
            id: "flag-carrying",
            icon: "flag",
            text: t("hud.news.flagCarrying"),
            short: t("hud.news.flagCarryingShort"),
            tone: "gold",
          }
        : null;
    default:
      return null;
  }
}
