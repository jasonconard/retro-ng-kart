import type { TextKey } from "../../shared/i18n/i18n.service";

/**
 * The quick emotes of an online party (no chat): a small fixed set, the system's
 * emoji, sent to everybody, shown a moment over the sender's kart. Their order is
 * the keys' (1 to 6) and the wheel's, clockwise from the top.
 */

export interface Emote {
  id: string;
  icon: string;
  /** Its name's key (« Salut », « GG »…, in the game's language) */
  text: TextKey;
}

export const EMOTES: readonly Emote[] = [
  { id: "hi", icon: "👋", text: "online.emote.hi" },
  { id: "gg", icon: "👍", text: "online.emote.gg" },
  { id: "lol", icon: "😂", text: "online.emote.lol" },
  { id: "wow", icon: "😮", text: "online.emote.wow" },
  { id: "fire", icon: "🔥", text: "online.emote.fire" },
  { id: "race", icon: "🏁", text: "online.emote.race" },
];

export const EMOTE_IDS: ReadonlySet<string> = new Set(EMOTES.map((e) => e.id));

export function emoteOf(id: string): Emote | undefined {
  return EMOTES.find((emote) => emote.id === id);
}

/** An emote shown over a kart this long (ms) */
export const EMOTE_TIME = 2600;
/** A player's emotes at most this often (ms): the button waits, the host drops */
export const EMOTE_COOLDOWN = 1500;
/** ...the host's own check, a little looser (the network's jitter) */
export const EMOTE_COOLDOWN_HOST = 1000;
