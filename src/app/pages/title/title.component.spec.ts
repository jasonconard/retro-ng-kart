import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { signal } from "@angular/core";
import { TitleComponent } from "./title.component";
import { MenuStateService } from "../../menu/menu-state.service";
import { Driver } from "../../engine/models/driver";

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
  });
});
