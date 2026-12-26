import { ComponentFixture, TestBed } from "@angular/core/testing";
import { AudioService } from "../../../engine/services/audio.service";
import type { CustomCup } from "../../../engine/hub/cup/custom-cup";
import { CupComposerComponent } from "./cup-composer.component";

const AUDIO = { setVolumes: () => undefined, playFile: () => undefined };
const provideAudio = () =>
  TestBed.configureTestingModule({
    providers: [{ provide: AudioService, useValue: AUDIO }],
  });

describe("CupComposerComponent", () => {
  let fixture: ComponentFixture<CupComposerComponent>;
  let element: HTMLElement;
  let page: CupComposerComponent;

  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem(
      "retro-ng-kart.settings.v1",
      JSON.stringify({ language: "fr" })
    );
    provideAudio();
    fixture = TestBed.createComponent(CupComposerComponent);
    element = fixture.nativeElement;
    page = fixture.componentInstance;
    document.body.append(element);
    await fixture.whenStable();
  });
  afterEach(() => element.remove());

  const track = (k: number) =>
    element.querySelectorAll<HTMLButtonElement>(".track")[k];
  const names = () =>
    [...element.querySelectorAll(".race b")].map((b) => b.textContent);
  const key = async (name: string, init: KeyboardEventInit = {}) => {
    page.onKey(new KeyboardEvent("keydown", { key: name, ...init }));
    await fixture.whenStable();
  };

  it("ajoute, retire, déplace, puis court la coupe enregistrée", async () => {
    let cup: CustomCup | null = null;
    page.launched.subscribe((one) => (cup = one));
    page.go();
    expect(cup).toBeNull();
    for (const k of [0, 1, 1]) {
      track(k).click();
    }
    await fixture.whenStable();
    expect(names()).toEqual(["Retro City", "Neon Harbour", "Neon Harbour"]);
    expect(track(0).querySelector(".times")?.textContent).toBe("✓");
    expect(track(1).querySelector(".times")?.textContent).toBe("× 2");
    // (prise en main avec C, deux fois à droite, puis lâchée et retirée)
    element.querySelector<HTMLElement>(".race")!.focus();
    await key("c");
    await key("ArrowDown");
    await key("ArrowDown");
    expect(names()[2]).toBe("Retro City");
    await key("Escape");
    expect(page.held()).toBe(false);
    page.remove(0);
    await fixture.whenStable();
    expect(names()).toEqual(["Neon Harbour", "Retro City"]);
    element.querySelector<HTMLButtonElement>(".go")!.click();
    expect(cup).toMatchObject({ races: ["harbour", "city"] });
    expect(page.customs.dirty()).toBe(false);
  });

  it("règle la coupe, et ses pièces avec", async () => {
    track(0).click();
    track(2).click();
    await fixture.whenStable();
    expect(element.querySelector(".coins b")?.textContent).toContain("+150");
    const options = [
      ...element.querySelectorAll<HTMLButtonElement>(".settings button"),
    ];
    expect(options.map((one) => one.textContent?.trim())).toEqual(
      // prettier-ignore
      ["50", "100", "150", "200", "Courte", "Normale", "Longue", "1", "2", "3", "4", "5", "6", "7", "Île", "Jour", "Soir", "Nuit", "Île", "Sec", "Pluie", "Avec", "Sans"]
    );
    options[6].click();
    await fixture.whenStable();
    expect(page.cup()?.settings.length).toBe("long");
    expect(element.querySelector(".coins b")?.textContent).toContain("+225");
  });

  it("n'efface une coupe qu'au deuxième appui, et se referme avec Échap", async () => {
    const closed = vi.fn();
    page.closed.subscribe(closed);
    track(0).click();
    page.save();
    await fixture.whenStable();
    const erase = () => element.querySelector<HTMLButtonElement>(".erase")!;
    erase().click();
    await fixture.whenStable();
    expect(page.count()).toBe(1);
    expect(erase().textContent).toContain("Effacer ?");
    erase().click();
    await fixture.whenStable();
    expect(page.count()).toBe(0);
    await key("Escape");
    expect(closed).toHaveBeenCalledTimes(1);
  });
});
