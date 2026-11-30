import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { TitleComponent } from "./title.component";

describe("TitleComponent", () => {
  it("shows the three modes, the race and sandbox leading to the driver choice", async () => {
    await TestBed.configureTestingModule({
      imports: [TitleComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(TitleComponent);
    await fixture.whenStable();
    const entries: HTMLAnchorElement[] = [
      ...fixture.nativeElement.querySelectorAll(".menu-entry"),
    ];

    expect(
      entries.map((a) => a.querySelector(".menu-label").textContent)
    ).toEqual(["Course", "Défis", "Sandbox"]);
    expect(entries[0].getAttribute("href")).toBe("/pilote/race");
    expect(entries[2].getAttribute("href")).toBe("/pilote/sandbox");
  });
});
