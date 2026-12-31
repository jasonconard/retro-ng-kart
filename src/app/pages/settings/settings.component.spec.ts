import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { signal } from "@angular/core";
import { SettingsComponent } from "./settings.component";
import {
  AppUpdateService,
  UpdateState,
} from "../../shared/services/app-update.service";
import { AudioService } from "../../engine/services/audio.service";
import { MenuMusicService } from "../../shared/services/menu-music.service";
import { SettingsService } from "../../shared/services/settings.service";

describe("SettingsComponent", () => {
  it("tells where the update stands, next to the release notes", async () => {
    const update = {
      enabled: true,
      current: "1.0.0",
      state: signal<UpdateState>("idle"),
      next: signal<string | null>(null),
      checking: signal(false),
      putOff: signal(false),
      checkNow: vi.fn(() => Promise.resolve(false)),
      restart: vi.fn(),
    };
    await TestBed.configureTestingModule({
      imports: [SettingsComponent],
      providers: [
        provideRouter([]),
        { provide: AppUpdateService, useValue: update },
        {
          provide: AudioService,
          useValue: {
            setSound: () => undefined,
            setVolumes: vi.fn(),
            stopSound: vi.fn(),
          },
        },
        {
          provide: MenuMusicService,
          useValue: { pause: vi.fn(), replace: vi.fn(), open: () => false },
        },
      ],
    }).compileComponents();
    // (the texts checked in French: the browser's language is the default)
    TestBed.inject(SettingsService).update({ language: "fr" });
    const fixture = TestBed.createComponent(SettingsComponent);
    fixture.componentInstance.selectSection("data");
    await fixture.whenStable();
    const line = () =>
      fixture.nativeElement.querySelector(".version-line") as HTMLElement;

    expect(line().textContent).toContain("À jour");
    (line().querySelector(".update-check") as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(update.checkNow).toHaveBeenCalled();
    expect(line().textContent).toContain("pas de nouvelle version");

    update.state.set("downloading");
    await fixture.whenStable();
    expect(line().textContent).toContain("Téléchargement…");
    expect(line().querySelector(".update-check")).toBeNull();

    update.state.set("ready");
    update.next.set("9.9.9");
    await fixture.whenStable();
    const restart = line().querySelector(".update-restart") as HTMLElement;
    expect(restart.textContent).toContain("Redémarrer pour passer à la v9.9.9");
    restart.click();
    expect(update.restart).toHaveBeenCalled();
  });
});
