import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { signal } from "@angular/core";
import { TitleComponent } from "./title.component";
import { MenuStateService } from "../../menu/menu-state.service";
import { Driver } from "../../engine/models/driver";
import {
  AppUpdateService,
  UpdateState,
} from "../../shared/services/app-update.service";

describe("TitleComponent", () => {
  it("shows the six modes, each leading to its first menu", async () => {
    const driver = new Driver({
      id: "test",
      name: "Test",
      sprite: { url: "sprite.png", mat: null },
      mainColor: "#fff",
    });
    await TestBed.configureTestingModule({
      imports: [TitleComponent],
      providers: [
        provideRouter([]),
        { provide: MenuStateService, useValue: { driver: signal(driver) } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(TitleComponent);
    await fixture.whenStable();
    const entries: HTMLAnchorElement[] = [
      ...fixture.nativeElement.querySelectorAll(".mode-card"),
    ];

    expect(
      entries.map((a) => a.querySelector(".mode-label").textContent)
    ).toEqual(["Course", "Coupe", "Sandbox", "Défi", "Arène", "Île"]);
    expect(entries.map((a) => a.getAttribute("href"))).toEqual([
      "/pilote/race",
      "/pilote/cup",
      "/pilote/sandbox",
      "/defis",
      "/arene/mode",
      "/pilote/hub",
    ]);
    // (no update: nothing shown)
    expect(fixture.nativeElement.querySelector(".title-update")).toBeNull();
  });

  it("shows a new version's download, then its restart once put off", async () => {
    const update = {
      state: signal<UpdateState>("downloading"),
      putOff: signal(false),
      restart: vi.fn(),
    };
    await TestBed.configureTestingModule({
      imports: [TitleComponent],
      providers: [
        provideRouter([]),
        { provide: MenuStateService, useValue: { driver: signal(driver()) } },
        { provide: AppUpdateService, useValue: update },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(TitleComponent);
    await fixture.whenStable();
    const chip = () =>
      fixture.nativeElement.querySelector(".title-update") as HTMLElement;

    expect(chip().textContent).toContain(
      "Nouvelle version en cours de téléchargement"
    );
    expect(chip().querySelector(".update-bar")).not.toBeNull();

    // Ready: the offer on the screen (the update prompt), nothing here
    update.state.set("ready");
    await fixture.whenStable();
    expect(chip()).toBeNull();

    // "Plus tard": the restart here
    update.putOff.set(true);
    await fixture.whenStable();
    expect(chip().textContent).toContain("Nouvelle version prête");
    chip().click();
    expect(update.restart).toHaveBeenCalled();
  });
});

function driver() {
  return new Driver({
    id: "test",
    name: "Test",
    sprite: { url: "sprite.png", mat: null },
    mainColor: "#fff",
  });
}
