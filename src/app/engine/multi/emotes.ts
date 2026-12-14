/**
 * The quick emotes of an online party (no chat): a small fixed set, the system's
 * emoji, sent to everybody, shown a moment over the sender's kart. Their order is
 * the keys' (1 to 6) and the wheel's, clockwise from the top.
 */

export interface Emote {
  id: string;
  icon: string;
  label: string;
}

export const EMOTES: readonly Emote[] = [
  { id: "hi", icon: "👋", label: "Salut" },
  { id: "gg", icon: "👍", label: "GG" },
  { id: "lol", icon: "😂", label: "Mdr" },
  { id: "wow", icon: "😮", label: "Waouh" },
  { id: "fire", icon: "🔥", label: "En feu" },
  { id: "race", icon: "🏁", label: "Course ?" },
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
