import { TestBed } from "@angular/core/testing";
import { provideRouter, Router } from "@angular/router";
import { signal } from "@angular/core";
import { TitleComponent } from "./title.component";
import { MenuStateService } from "../../menu/menu-state.service";
import {
  AppUpdateService,
  UpdateState,
} from "../../shared/services/app-update.service";
import { SettingsService } from "../../shared/services/settings.service";
import { GameMode } from "../../engine/models/rules";
import { AudioService } from "../../engine/services/audio.service";

describe("TitleComponent", () => {
  afterEach(() => vi.useRealTimers());

  async function create(known: boolean, update?: object) {
    const state = { known: signal(known), mode: signal(GameMode.race) };
    await TestBed.configureTestingModule({
      imports: [TitleComponent],
      providers: [
        provideRouter([]),
        { provide: MenuStateService, useValue: state },
        { provide: AudioService, useValue: { setVolumes: vi.fn() } },
        ...(update ? [{ provide: AppUpdateService, useValue: update }] : []),
      ],
    }).compileComponents();
    TestBed.inject(SettingsService).update({ language: "fr" });
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, "navigate").mockResolvedValue(true);
    const fixture = TestBed.createComponent(TitleComponent);
    await fixture.whenStable();
    return { fixture, navigate, state };
  }

  it("shows Press Start; the first time it leads to the garage", async () => {
    const { fixture, navigate } = await create(false);
    const start = fixture.nativeElement.querySelector(".press-start");
    expect(start.textContent).toContain("Press Start");
    expect(fixture.nativeElement.querySelector(".title-update")).toBeNull();

    vi.useFakeTimers();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
    vi.runAllTimers();
    expect(navigate).toHaveBeenCalledWith(["/performances"]);
  });

  it("takes a known player straight to the island", async () => {
    const { fixture, navigate, state } = await create(true);
    vi.useFakeTimers();
    fixture.nativeElement.querySelector(".title-screen").click();
    vi.runAllTimers();
    expect(navigate).toHaveBeenCalledWith(["/hub"]);
    expect(state.mode()).toBe(GameMode.hub);
  });

  it("puts a new version in Press Start's place until it is installed", async () => {
    const update = {
      state: signal<UpdateState>("downloading"),
      next: signal("0.2.0"),
      putOff: signal(false),
      progress: signal<number | null>(null),
      restart: vi.fn(),
    };
    const { fixture, navigate } = await create(false, update);
    const card = () =>
      fixture.nativeElement.querySelector(".title-update") as HTMLElement;

    expect(card().textContent).toContain("Mise à jour en cours");
    expect(card().textContent).toContain("0.2.0");
    // (the download measured: the bar and its percentage)
    expect(card().querySelector(".update-percent")).toBeNull();
    update.progress.set(0.42);
    await fixture.whenStable();
    expect(card().querySelector(".update-bar.measured")).not.toBeNull();
    expect(card().textContent).toContain("42 %");
    expect(fixture.nativeElement.querySelector(".press-start")).toBeNull();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
    await new Promise((done) => setTimeout(done, 350));
    expect(navigate).not.toHaveBeenCalled();

    update.state.set("ready");
    await fixture.whenStable();
    expect(card().textContent).toContain("Nouvelle version prête");
    card().querySelector<HTMLButtonElement>(".update-install")!.click();
    expect(update.restart).toHaveBeenCalled();
  });

  it("speaks English when chosen", async () => {
    const { fixture } = await create(false);
    TestBed.inject(SettingsService).update({ language: "en" });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain("Tap the screen");
  });
});
