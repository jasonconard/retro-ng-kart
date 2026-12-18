import type { Notice } from "./notice.service";

const DISCOVERY = "assets/sfx/discovery/";

/**
 * A notice's sound as its card shows (recorded with ElevenLabs, tools/sfx): a place
 * found, a stamp or an animal written down in the notebook, a success unlocked. A
 * boss's own fight tells it already: none
 */
export function noticeSound(
  notice: Pick<Notice, "kind" | "eyebrow">
): { url: string; volume: number } | null {
  switch (notice.kind) {
    case "success":
      return { url: DISCOVERY + "unlock.mp3", volume: 0.6 };
    case "place":
      return notice.eyebrow === "Lieu découvert"
        ? { url: DISCOVERY + "place.mp3", volume: 0.6 }
        : { url: DISCOVERY + "notebook.mp3", volume: 0.55 };
    case "species":
      return { url: DISCOVERY + "notebook.mp3", volume: 0.55 };
    default:
      return null;
  }
}
