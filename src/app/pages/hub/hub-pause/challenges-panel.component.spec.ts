import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { ChallengesPanelComponent } from "./challenges-panel.component";
import { PreludeService } from "../../../engine/hub/prelude/prelude.service";
import { LESSON_CHALLENGES } from "../../../engine/hub/prelude/prelude-catalog";
import { AudioService } from "../../../engine/services/audio.service";
import { I18nService } from "../../../shared/i18n/i18n.service";
import { SettingsService } from "../../../shared/services/settings.service";

describe("ChallengesPanelComponent", () => {
  const active = signal(true);
  let element: HTMLElement;
  let panel: ChallengesPanelComponent;

  beforeEach(async () => {
    active.set(true);
    TestBed.configureTestingModule({
      providers: [
        { provide: PreludeService, useValue: { active } },
        // (no Web Audio in the tests)
        {
          provide: AudioService,
          useValue: {
            setVolumes: () => {},
            setSound: () => {},
            playSound: () => {},
            stopSound: () => {},
            synth: () => {},
            playFile: () => undefined,
          },
        },
      ],
    });
    // (la langue des tests : l'anglais — un autre fichier de tests du même processus peut
    // avoir laissé « fr » dans le localStorage partagé, selon l'ordre)
    localStorage.clear();
    TestBed.inject(SettingsService).update({ language: "en" });
    TestBed.inject(I18nService).setLanguage("en");
    const fixture = TestBed.createComponent(ChallengesPanelComponent);
    element = fixture.nativeElement;
    panel = fixture.componentInstance;
    await fixture.whenStable();
  });

  it("pendant le prélude : ses leçons seules, la grande île et l'école verrouillées", () => {
    expect(panel.list()).toEqual(LESSON_CHALLENGES);
    // (la langue des tests : l'anglais)
    expect(element.querySelector(".prelude-lock")?.textContent).toContain(
      "After the prelude"
    );
    const locked =
      element.querySelectorAll<HTMLButtonElement>(".region.locked");
    // (les zones du carnet et l'école, toutes désactivées)
    expect(locked.length).toBeGreaterThan(10);
    expect([...locked].every((b) => b.disabled)).toBe(true);
    panel.selectRegion("ecole");
    expect(panel.region()).toBe("all");
    expect(panel.relay()).toBeNull();
    expect(element.textContent).not.toContain("Zone relay");
  });

  it("le prélude fini : les défis de la grande île et l'école", () => {
    active.set(false);
    TestBed.tick();
    expect(element.querySelector(".prelude-lock")).toBeNull();
    expect(element.querySelectorAll(".region.locked")).toHaveLength(0);
    expect(panel.list().length).toBeGreaterThan(LESSON_CHALLENGES.length);
    panel.selectRegion("ecole");
    expect(panel.list().every((c) => c.kind === "exam")).toBe(true);
  });
});
