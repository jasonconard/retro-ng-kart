import { TestBed } from "@angular/core/testing";
import { AudioService } from "../../engine/services/audio.service";
import { MusicPlayerService } from "../../engine/music/library/music-player.service";
import { SettingsService } from "../../shared/services/settings.service";
import { MusicBoardComponent, clockOf } from "./music-board.component";
import { MusicPillComponent } from "./music-pill.component";

const SILENT = {
  setSound: () => undefined,
  setVolumes: () => undefined,
  playSound: () => undefined,
  stopSound: () => undefined,
  musicOutput: () => null,
  wholeMusic: () => new Promise(() => undefined),
  resume: () => Promise.resolve(true),
};

describe("l'écran Musiques", () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: SILENT }],
    });
    TestBed.inject(SettingsService).update({ language: "fr" });
  });
  afterEach(() => TestBed.inject(MusicPlayerService).playing.set(false));

  async function board() {
    const player = TestBed.inject(MusicPlayerService);
    player.library.heardZone("ville");
    player.library.heardZone("sakura");
    const fixture = TestBed.createComponent(MusicBoardComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const key = (name: string) =>
      fixture.componentInstance.onKey(
        new KeyboardEvent("keydown", { key: name })
      );
    return { player, fixture, root, key };
  }

  it("montre les morceaux du joueur, et l'indice des autres", async () => {
    const { root, player } = await board();
    expect(root.querySelector("h2")!.textContent).toContain(
      `3 morceaux sur ${player.library.total}`
    );
    expect(root.querySelectorAll(".track")).toHaveLength(player.library.total);
    expect(root.querySelectorAll("button.listen")).toHaveLength(3);
    const locked = root.querySelector(".track.locked")!;
    expect(locked.textContent).toContain("Morceau à entendre");
    expect(locked.textContent).toContain("Roule dans la campagne");
    expect(locked.textContent).not.toContain("Chemin creux");
  });

  it("un air de balade a ses versions, un autre morceau sa barre", async () => {
    const { root, fixture, player } = await board();
    root.querySelector<HTMLElement>("[data-track=filature] .listen")!.click();
    await fixture.whenStable();
    expect(player.current()?.id).toBe("filature");
    expect(player.playing()).toBe(true);
    expect(root.querySelector(".versions")).not.toBeNull();
    expect(root.querySelector(".progress")).toBeNull();
    root
      .querySelector<HTMLElement>("[data-track=lap-of-leisure] .listen")!
      .click();
    await fixture.whenStable();
    expect(root.querySelector(".versions")).toBeNull();
    expect(root.querySelector(".progress")).not.toBeNull();
  });

  it("les favoris, leur vue vide, les touches", async () => {
    const { root, fixture, player, key } = await board();
    root.querySelectorAll<HTMLElement>(".scope")[1].click();
    await fixture.whenStable();
    expect(root.querySelector(".none")).not.toBeNull();
    // (F : le morceau du lecteur ; C : lecture, pause)
    expect(key("f")).toBe(true);
    await fixture.whenStable();
    expect(root.querySelectorAll(".track")).toHaveLength(1);
    key("c");
    expect(player.playing()).toBe(true);
    key("c");
    expect(player.playing()).toBe(false);
  });

  it("Échap ferme le lecteur ouvert en grand, puis rend la main", async () => {
    const { fixture, key } = await board();
    fixture.componentInstance.opened.set(true);
    expect(key("Escape")).toBe(true);
    expect(fixture.componentInstance.opened()).toBe(false);
    expect(key("Escape")).toBe(false);
  });

  it("l'annonce en roulant : un morceau nouveau, l'un après l'autre", async () => {
    vi.useFakeTimers();
    const { library } = TestBed.inject(MusicPlayerService);
    library.heardZone("ville");
    library.heardZone("sakura");
    const fixture = TestBed.createComponent(MusicPillComponent);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
    const text = () => (fixture.nativeElement as HTMLElement).textContent;
    expect(text()).toContain("Filature douce");
    vi.advanceTimersByTime(4600);
    TestBed.tick();
    expect(fixture.componentInstance.shown()?.track.title).toBe("Pétales");
    vi.useRealTimers();
  });

  it("écrit les minutes", () => {
    expect(clockOf(65.4)).toBe("1:05");
  });
});
