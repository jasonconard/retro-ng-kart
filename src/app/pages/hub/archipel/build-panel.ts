import { ElementRef, Injector, afterNextRender, inject } from "@angular/core";
import type { Pose } from "../../../engine/hub/archipel/pieces";
import type { Aim } from "../../../engine/hub/archipel/track";

/** Une barre placée sur l'île, tant de px sous cet endroit (négatif : au-dessus) */
export type Pin = (
  bar: HTMLElement | undefined,
  at: Pose,
  below: number
) => void;

/**
 * Un onglet de la construction, commandé par l'écran (ArchipelBuildComponent), qui
 * tient les gestes, les touches et la manette. Il joue lui-même ses bruits.
 */
export abstract class BuildPanel {
  /** Un clic, un toucher : l'outil choisi, là */
  abstract use(aim: Aim, touch: boolean): void;
  /** Le n-ième outil (de 0 à 3) */
  abstract setTool(n: number): void;
  /** Le rang de l'outil en main */
  abstract toolAt(): number;
  /** Quelque chose est choisi sur l'île (à retoucher, à retirer) */
  abstract picked(): boolean;
  abstract turn(): void;
  /** Plus haut, plus bas ; un pinceau : plus grand, plus petit */
  abstract raise(by: 1 | -1): void;
  /** Plus grand, plus petit ; `held` : la touche reste enfoncée */
  abstract grow(by: 1 | -1, held?: boolean): void;
  abstract remove(): void;
  /** Ce qui se décline : la variante d'un décor, le style de la piste ; le suivant */
  vary(): void {
    // (rien d'autre à décliner)
  }
  /** La croix de la manette, de côté */
  side(way: 1 | -1): void {
    this.nextTile(way);
  }
  abstract nextTile(way: 1 | -1): void;
  abstract nextFamily(way: 1 | -1): void;
  /** Ce qui est choisi, rangé ; false : rien ne l'était */
  abstract unpick(): boolean;
  /** À chaque image : ses barres suivent l'île */
  abstract follow(pin: Pin): void;

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** La tuile en main amenée dans ce qu'on voit du tiroir */
  protected reveal() {
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector(".piece.on")
          ?.scrollIntoView?.({ block: "nearest", inline: "nearest" }),
      { injector: this.injector }
    );
  }

  /** La molette au-dessus du tiroir le fait défiler de côté */
  slide(event: WheelEvent) {
    const row = event.currentTarget as HTMLElement;
    if (event.deltaY && row.scrollWidth > row.clientWidth) {
      event.preventDefault();
      row.scrollLeft +=
        event.deltaMode === 1 ? event.deltaY * 30 : event.deltaY;
    }
  }
}

/** Celui d'après dans une liste, en boucle ; absent : le premier, ou le dernier */
export function after<T>(list: readonly T[], one: T, way: 1 | -1): T {
  const at = list.indexOf(one);
  const from = at < 0 && way < 0 ? 0 : at;
  return list[(from + way + list.length) % list.length];
}
