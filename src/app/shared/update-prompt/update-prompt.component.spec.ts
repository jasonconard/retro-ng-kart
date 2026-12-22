import { TestBed } from "@angular/core/testing";
import { Router, provideRouter } from "@angular/router";
import { Component } from "@angular/core";
import { SwUpdate, VersionEvent } from "@angular/service-worker";
import { Subject } from "rxjs";
import { UpdatePromptComponent } from "./update-prompt.component";
import { AppUpdateService } from "../services/app-update.service";
import { SettingsService } from "../services/settings.service";
import { AudioService } from "../../engine/services/audio.service";
import packageJson from "../../../../package.json";
import ngswConfig from "../../../../ngsw-config.json";

@Component({ template: "" })
class EmptyComponent {}

describe("UpdatePromptComponent", () => {
  it("keeps the service worker's version in step with package.json", () => {
    expect(ngswConfig.appData.version).toBe(packageJson.version);
  });

  it("offers the downloaded version on a menu, and waits during a race", async () => {
    const versionUpdates = new Subject<VersionEvent>();
    await TestBed.configureTestingModule({
      imports: [UpdatePromptComponent],
      providers: [
        provideRouter([
          { path: "", component: EmptyComponent },
          { path: "course", component: EmptyComponent },
          { path: "parametres", component: EmptyComponent },
        ]),
        // (the texts' language read in the settings: their sounds not played here)
        { provide: AudioService, useValue: { setVolumes: () => undefined } },
        {
          provide: SwUpdate,
          useValue: {
            isEnabled: true,
            versionUpdates,
            unrecoverable: new Subject(),
            checkForUpdate: () => Promise.resolve(false),
          },
        },
      ],
    }).compileComponents();
    TestBed.inject(SettingsService).update({ language: "fr" });
    const router = TestBed.inject(Router);
    await router.navigateByUrl("/course");
    const fixture = TestBed.createComponent(UpdatePromptComponent);
    await fixture.whenStable();
    const dialog = () =>
      fixture.nativeElement.querySelector(".update-dialog") as HTMLElement;

    versionUpdates.next({
      type: "VERSION_READY",
      currentVersion: { hash: "a" },
      latestVersion: { hash: "b", appData: { version: "9.9.9" } },
    });
    fixture.detectChanges();
    expect(dialog()).toBeNull();

    // (the title screen shows it in Press Start's place)
    await router.navigateByUrl("/");
    await fixture.whenStable();
    expect(dialog()).toBeNull();

    await router.navigateByUrl("/parametres");
    await fixture.whenStable();
    expect(dialog().textContent).toContain("9.9.9");

    (
      fixture.nativeElement.querySelector(".later") as HTMLButtonElement
    ).click();
    await fixture.whenStable();
    expect(dialog()).toBeNull();
    // (still ready: offered again on the title screen and in the settings)
    const update = TestBed.inject(AppUpdateService);
    expect(update.state()).toBe("ready");
    expect(update.putOff()).toBe(true);
  });
});
