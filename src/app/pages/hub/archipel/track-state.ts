import type { ArchipelService } from "../../../engine/hub/archipel/archipel.service";
import { lengthOf } from "../../../engine/hub/archipel/pieces";
import { freeEnds } from "../../../engine/hub/archipel/track";
import type { TextKey } from "../../../shared/i18n/i18n.service";
import { distanceText } from "../../../shared/speedometer/speedometer";

/** La longueur posée, boucle fermée ou non */
export function builtLength(archipel: ArchipelService): string {
  const pieces = archipel.pieces();
  return pieces.length === 0
    ? "–"
    : distanceText(
        archipel.length() ||
          pieces.reduce((sum, piece) => sum + lengthOf(piece), 0)
      );
}

/** Où en est la boucle : ce qu'elle attend, son icône */
export function trackState(archipel: ArchipelService): {
  text: TextKey;
  short: TextKey;
  icon: string;
} {
  if (archipel.pieces().length === 0) {
    return {
      text: "arch.state.empty",
      short: "arch.short.empty",
      icon: "plus",
    };
  }
  if (archipel.loop()) {
    return archipel.ready()
      ? {
          text: "arch.state.ready",
          short: "arch.short.ready",
          icon: "circle-check",
        }
      : {
          text: "arch.state.noStart",
          short: "arch.short.open",
          icon: "triangle-alert",
        };
  }
  if (archipel.linkPiece()) {
    return { text: "arch.state.one", short: "arch.short.one", icon: "unlink" };
  }
  const link = archipel.link();
  // (tout se touche, et pourtant on ne fait pas le tour)
  if (!link && freeEnds(archipel.pieces()).length === 0) {
    return { text: "arch.state.fork", short: "arch.short.open", icon: "split" };
  }
  return {
    text:
      link && "fault" in link
        ? (`arch.state.${link.fault}` as const)
        : "arch.state.open",
    short: "arch.short.open",
    icon: "unlink",
  };
}
