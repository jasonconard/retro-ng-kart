import { Injectable, inject } from "@angular/core";
import { I18nService } from "../../../shared/i18n/i18n.service";
import { ChallengeService } from "../challenges/challenge.service";
import { HubService } from "../hub.service";
import { NoticeService } from "../notices/notice.service";
import type { DeepNews } from "./hub-deep";
import { ROUND_MEDALS } from "./deep-race";

/** Les pièces d'une page du carnet des profondeurs, et de la dernière */
export const PAGE_COINS = 20;
export const ALL_PAGES_COINS = 500;

/** Ce qui arrive au grand fond, raconté : les cartes, les succès, les pièces */
@Injectable({ providedIn: "root" })
export class DeepNewsService {
  private readonly hub = inject(HubService);
  private readonly notices = inject(NoticeService);
  private readonly challenges = inject(ChallengeService);
  private readonly i18n = inject(I18nService);

  /** À l'écoute du fond (la page du hub, à son ouverture) */
  listen() {
    this.hub.onDeepNews = (news) => this.tell(news);
  }

  tell(news: DeepNews) {
    const t = this.i18n;
    switch (news.kind) {
      case "locked": {
        this.card("hint", t.t("hud.deep.locked"), t.t("hud.deep.lockedHint"));
        break;
      }
      case "zone": {
        this.card(
          "place",
          t.t("hud.deep.zone"),
          t.language() === "en" ? news.zone.nameEn : news.zone.name
        );
        break;
      }
      case "chest": {
        this.challenges.award(t.t("hud.deep.chest"), news.coins);
        break;
      }
      case "page": {
        this.challenges.earn(PAGE_COINS);
        this.card(
          "place",
          t.t("hud.deep.page", { n: news.found, total: news.total }),
          news.page.name
        );
        if (news.found === news.total) {
          this.challenges.award(t.t("hud.deep.allPages"), ALL_PAGES_COINS);
        }
        break;
      }
      case "round-end": {
        const time = news.time.toFixed(2);
        const medal = ROUND_MEDALS.find((one) => one.id === news.medal);
        if (medal && news.better) {
          this.challenges.award(
            t.t(`hud.deep.round.${medal.id}`, { time }),
            medal.coins
          );
        } else {
          this.card(
            "hint",
            t.t(news.record ? "hud.deep.round.record" : "hud.deep.round.done"),
            `${time} s`
          );
        }
        break;
      }
      case "round": {
        if (news.event === "lost") {
          this.card("hint", t.t("hud.deep.round"), t.t("hud.deep.round.lost"));
        }
        break;
      }
      default: {
        break;
      }
    }
  }

  private card(kind: "hint" | "place", eyebrow: string, name: string) {
    this.notices.push({ kind, eyebrow, name, waiting: name });
  }
}
