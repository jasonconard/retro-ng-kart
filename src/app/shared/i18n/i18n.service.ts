import {
  ChangeDetectorRef,
  Injectable,
  Pipe,
  PipeTransform,
  computed,
  effect,
  inject,
} from "@angular/core";
import { Language, SettingsService } from "../services/settings.service";
import { EN } from "./en";
import { FR, TextKey } from "./fr";

export type { TextKey } from "./fr";

const TEXTS: Record<Language, Record<TextKey, string>> = { fr: FR, en: EN };

/** "{n} lieux" with { n: 3 } → "3 lieux" */
export function fill(
  text: string,
  params?: Record<string, string | number>
): string {
  return params
    ? text.replace(/{(\w+)}/g, (all, name: string) =>
        name in params ? String(params[name]) : all
      )
    : text;
}

/**
 * The game's texts in the language chosen in the settings (French or English). The
 * screens of the Roam Riders interface read theirs here (t(), or the `t` pipe); the
 * html's lang follows.
 */
@Injectable({ providedIn: "root" })
export class I18nService {
  private readonly settings = inject(SettingsService);
  readonly language = computed(() => this.settings.settings().language);
  private readonly texts = computed(() => TEXTS[this.language()]);

  constructor() {
    effect(() => {
      if (typeof document !== "undefined") {
        document.documentElement.lang = this.language();
      }
    });
  }

  t(key: TextKey, params?: Record<string, string | number>): string {
    return fill(this.texts()[key] ?? FR[key] ?? key, params);
  }

  setLanguage(language: Language) {
    this.settings.update({ language });
  }
}

/** {{ "title.pressStart" | t }}: the text in the chosen language */
@Pipe({ name: "t", pure: false })
export class TranslatePipe implements PipeTransform {
  private readonly i18n = inject(I18nService);
  // (the view checked again when the language changes, OnPush included)
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly watch = effect(() => {
    this.i18n.language();
    this.cdr.markForCheck();
  });

  transform(key: TextKey, params?: Record<string, string | number>): string {
    return this.i18n.t(key, params);
  }
}
