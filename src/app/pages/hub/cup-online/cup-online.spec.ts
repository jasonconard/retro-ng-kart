import { ComponentFixture, TestBed } from "@angular/core/testing";
import { CUP_SETTINGS } from "../../../engine/hub/cup/custom-cup";
import { CupView } from "../../../engine/multi/multi-cup";
import type { MultiMessage } from "../../../engine/multi/multi-protocol";
import { MultiService } from "../../../engine/multi/multi.service";
import { AudioService } from "../../../engine/services/audio.service";
import { CupComposerComponent } from "../cup-composer/cup-composer.component";
import { CupCallComponent } from "./cup-call.component";
import { CupTableComponent } from "./cup-table.component";

const look = (driver: string) => ({
  driver,
  vehicle: "kart",
  gadget: "",
  tyres: "",
});
const player = (id: string, name: string, driver: string, me: boolean) => ({
  id,
  name,
  look: look(driver),
  host: id === "h",
  presence: "island",
  color: 0,
  me,
  ping: 20,
});
const line = (
  id: string,
  name: string,
  points: number,
  status: "ai" | "wait" | "ready" | "away"
) => ({ id, name, driver: "loki", points, gained: 5, status });

const VIEW: CupView = {
  phase: "compose",
  name: "Coupe du Radis Turbo",
  races: ["soup-forest", "harbour"],
  settings: { ...CUP_SETTINGS },
  ais: 4,
  members: ["h", "p2"],
  asks: {},
  done: 0,
  rows: [],
  left: 0,
};

/** Les écrans de la coupe en ligne, chez un ami (« p1 ») ou chez l'hôte */
describe("Les écrans de la coupe en ligne", () => {
  let multi: MultiService;
  let fixture: ComponentFixture<unknown>;
  const element = () => fixture.nativeElement as HTMLElement;
  const text = (selector: string) =>
    element().querySelector(selector)?.textContent?.replace(/\s+/g, " ").trim();
  const button = (selector: string) =>
    element().querySelector<HTMLButtonElement>(selector)!;

  async function show(
    component: new (...args: never[]) => unknown,
    inputs: Record<string, unknown> = {}
  ) {
    fixture = TestBed.createComponent(component);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    document.body.append(element());
    await fixture.whenStable();
  }
  const told = (view: Partial<CupView>) =>
    multi.cup.received("h", { t: "cup", c: { ...VIEW, ...view } });

  /** Un ami dans la partie de Jay ; ce qu'il envoie */
  function guest() {
    const sent: MultiMessage[] = [];
    multi.role.set("guest");
    multi.hostName.set("Jay");
    multi.players.set([
      player("h", "Jay", "loki", false),
      player("p1", "Lou", "turbo-tina", true),
      player("p2", "Max", "punk-fox", false),
    ] as never);
    Object.assign(multi, {
      guest: {
        id: "p1",
        sendRace: (message: MultiMessage) => sent.push(message),
      },
    });
    return sent;
  }

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(
      "retro-ng-kart.settings.v1",
      JSON.stringify({ language: "fr" })
    );
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: { setVolumes: vi.fn(), playFile: vi.fn() },
        },
      ],
    });
    multi = TestBed.inject(MultiService);
    vi.spyOn(multi, "look").mockReturnValue(look("loki"));
  });
  afterEach(() => element().remove());

  it("l'invitation : ce qui se prépare, qui est là ; venir, ou rester", async () => {
    const sent = guest();
    told({});
    await show(CupCallComponent);
    expect(text(".eyebrow")).toBe("Jay prépare une coupe");
    expect(text(".line")).toContain("Max est déjà là");
    expect(element().querySelectorAll(".photos img")).toHaveLength(2);
    button(".no").click();
    expect(multi.cup.invited()).toBe(false);
    expect(multi.cup.open()).toBe(true);
    button(".yes").click();
    expect(sent).toEqual([{ t: "cup-do", a: "join" }]);
    expect(multi.cup.phase()).toBe("compose");
  });

  it("un ami : il regarde, propose un circuit, ne touche à rien d'autre", async () => {
    const sent = guest();
    told({ members: ["h", "p1", "p2"] });
    await show(CupComposerComponent, { online: true });
    const page = fixture.componentInstance as CupComposerComponent;
    const track = (name: string) =>
      [...element().querySelectorAll<HTMLButtonElement>(".track")].find((one) =>
        one.textContent?.includes(name)
      )!;
    expect(text(".title .wide")).toBe("Coupe en ligne · Jay choisit");
    expect(
      element().querySelector(".tool, .pencil, .remove, .cups")
    ).toBeNull();
    track("Valhalla").click();
    track("Cité engloutie").click();
    expect(sent).toEqual([{ t: "cup-do", a: "ask", course: "valhalla" }]);
    told({ members: ["h", "p1", "p2"], asks: { p1: "valhalla" } });
    await fixture.whenStable();
    expect(track("Valhalla").querySelector(".times")?.textContent).toBe(
      "Proposé"
    );
    expect(text(".party .asks small")).toBe("Tu proposes Valhalla");
    button(".party .dismiss").click();
    expect(sent.at(-1)).toEqual({ t: "cup-do", a: "unask" });
    const before = page.cup();
    element().querySelector<HTMLButtonElement>(".settings button")!.click();
    page.onKey(new KeyboardEvent("keydown", { key: "Delete" }));
    page.go();
    expect(page.cup()).toEqual(before);
  });

  it("l'hôte : prend une proposition, choisit les karts de l'ordinateur", async () => {
    multi.role.set("host");
    multi.code.set("K7Q2X9");
    multi.players.set([
      player("h", "Jay", "loki", true),
      player("p1", "Lou", "turbo-tina", false),
    ] as never);
    Object.assign(multi, {
      host: { sendRace: vi.fn(), sendIsles: vi.fn(), players: () => [] },
    });
    multi.cup.start({ ...VIEW, races: [], ais: 8 }, () => []);
    await show(CupComposerComponent, { online: true });
    const page = fixture.componentInstance as CupComposerComponent;
    const launched = vi.fn();
    page.launched.subscribe(launched);
    page.add("city");
    page.add("sunken-city");
    page.add("gala");
    await fixture.whenStable();
    expect(multi.cup.view()?.races).toEqual(["city", "gala"]);
    expect(text(".run .coins")).toBe("Il faut au moins un ami dans la coupe");
    page.go();
    expect(launched).not.toHaveBeenCalled();
    multi.cup.received("p1", { t: "cup-do", a: "join" });
    multi.cup.received("p1", { t: "cup-do", a: "ask", course: "valhalla" });
    await fixture.whenStable();
    expect(text(".party .asks small")).toBe("propose Valhalla");
    expect(text(".party .free")).toContain("K7Q-2X9");
    page.onKey(new KeyboardEvent("keydown", { key: "p" }));
    await fixture.whenStable();
    expect(multi.cup.view()).toMatchObject({
      races: ["city", "gala", "valhalla"],
      asks: {},
      ais: 6,
    });
    const ais = page.choices()[2].options;
    expect(ais.map((one) => one.text).join("")).toBe("0123456");
    ais[2].pick();
    await fixture.whenStable();
    expect(multi.cup.view()?.ais).toBe(2);
    button(".go").click();
    expect(launched).toHaveBeenCalledTimes(1);
  });

  it("le classement, le podium, l'hôte parti", async () => {
    vi.spyOn(performance, "now").mockReturnValue(10_000);
    const sent = guest();
    const rows = [
      line("p1", "Lou", 27, "wait"),
      line("h", "Jay", 25, "ready"),
      line("p2", "Max", 16, "away"),
      line("a1", "Loki", 9, "ai"),
    ];
    const members = ["h", "p1"];
    told({ phase: "board", done: 1, left: 14_000, members, rows });
    await show(CupTableComponent);
    const left = vi.fn();
    (fixture.componentInstance as CupTableComponent).left.subscribe(left);
    expect(text(".place")).toBe("1er/ 4");
    expect(text(".summary")).toBe("27 points · Jay est à 2 points");
    expect(text(".panel-info")).toBe("Tous prêts, ou dans 14 s");
    expect(text(".rows li:nth-child(3) .name")).toBe(
      "Max · l'ordinateur le remplace"
    );
    expect(text(".next b")).toBe("Neon Harbour · 3 tours");
    // (trop tôt : la touche des scores)
    button(".btn.gold").click();
    expect(sent).toEqual([]);
    vi.spyOn(performance, "now").mockReturnValue(11_000);
    button(".btn.gold").click();
    expect(sent).toEqual([{ t: "cup-do", a: "ready" }]);

    told({ phase: "final", done: 2, members, rows });
    await fixture.whenStable();
    expect(text(".title")).toBe("Gagnée !");
    expect(
      [...element().querySelectorAll(".podium.wide .number")].map(
        (one) => one.textContent
      )
    ).toEqual(["2", "1", "3"]);
    expect(element().querySelectorAll(".actions .btn")).toHaveLength(1);

    told({ phase: "stopped", done: 1, members, rows });
    await fixture.whenStable();
    expect(text(".sc-eyebrow")).toBe("Jay a quitté la partie");
    expect(text(".rows li:nth-child(2) .name")).toBe("Jay · parti");
    expect(text(".summary")).toBe("La coupe s'arrête après 1 course sur 2");
    button(".btn.gold").click();
    expect(left).toHaveBeenCalledTimes(1);
  });

  it("l'hôte ne quitte la coupe qu'au deuxième appui", async () => {
    vi.spyOn(performance, "now").mockReturnValue(10_000);
    multi.role.set("host");
    multi.players.set([
      player("h", "Jay", "loki", true),
      player("p1", "Lou", "turbo-tina", false),
    ] as never);
    Object.assign(multi, {
      host: { sendRace: vi.fn(), sendIsles: vi.fn(), players: () => [] },
    });
    multi.cup.start({ ...VIEW, ais: 0 }, () => []);
    multi.cup.received("p1", { t: "cup-do", a: "join" });
    expect(multi.cup.launch()).toBe(true);
    multi.cup.score(["h", "p1"]);
    await show(CupTableComponent);
    const left = vi.fn();
    (fixture.componentInstance as CupTableComponent).left.subscribe(left);
    vi.spyOn(performance, "now").mockReturnValue(11_000);
    const quit = button(".actions .btn:not(.gold)");
    quit.click();
    await fixture.whenStable();
    expect(left).not.toHaveBeenCalled();
    expect(quit.textContent).toContain("Appuie encore");
    quit.click();
    expect(left).toHaveBeenCalledTimes(1);
  });
});
