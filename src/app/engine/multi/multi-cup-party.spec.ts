import { TestBed } from "@angular/core/testing";
import { CUP_SETTINGS } from "../hub/cup/custom-cup";
import { SettingsService } from "../../shared/services/settings.service";
import { AudioService } from "../services/audio.service";
import { BOARD_WAIT, CupPlan } from "./multi-cup";
import { MultiService } from "./multi.service";
import { MemoryNetwork } from "./testing/memory-transport";

let time = 0;
const PLAN: CupPlan = {
  name: "Coupe du Radis",
  races: ["city", "gala", "riviera"],
  settings: { ...CUP_SETTINGS, hour: "night" },
  ais: 5,
};

/** La coupe en ligne comme l'app la fait vivre : un hôte et deux amis, faux réseau */
describe("CupParty (sur un faux réseau)", () => {
  let network: MemoryNetwork;
  let host: MultiService;
  let lou: MultiService;
  let max: MultiService;

  async function settle() {
    for (let k = 0; k < 6; k++) {
      await Promise.resolve();
      network.flush();
    }
  }
  async function advance(ms: number) {
    for (let gone = 0; gone < ms; gone += 250) {
      time += 250;
      vi.advanceTimersByTime(250);
      await settle();
    }
  }
  function service(name: string): MultiService {
    const multi = TestBed.runInInjectionContext(() => new MultiService());
    multi.transport = network.transport();
    multi.sessionOptions = { now: () => time, schedule: (run) => run() };
    multi.setName(name);
    vi.spyOn(multi, "look").mockReturnValue({
      driver: "loki",
      vehicle: "kart",
      gadget: "none",
      tyres: "standard",
    });
    return multi;
  }
  async function enter(multi: MultiService) {
    const joining = multi.join(host.code());
    await settle();
    expect(await joining).toBe(true);
    await settle();
  }
  const ais = (count: number) =>
    Array.from({ length: count }, (_, k) => ({
      name: `Ordi ${k + 1}`,
      look: { driver: "bolt", vehicle: "", gadget: "", tyres: "" },
    }));
  const lastToast = (multi: MultiService) => multi.toasts().at(-1)?.text;

  /** Le salon ouvert, les deux amis dedans */
  async function open() {
    expect(host.cup.start(PLAN, ais)).toBe(true);
    await settle();
    lou.cup.join();
    max.cup.join();
    await settle();
  }
  /** Une course : partie, chargée partout, arrivée dans cet ordre */
  async function race(order: string[]) {
    for (const multi of [host, lou, max]) {
      if (multi.raceSetup()) {
        multi.raceReady();
      }
    }
    await settle();
    host.cup.score(order);
    await settle();
  }

  beforeEach(async () => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: { setVolumes: vi.fn() } }],
    });
    TestBed.inject(SettingsService).update({ language: "fr" });
    time = 1000;
    network = new MemoryNetwork();
    host = service("Jay");
    lou = service("Lou");
    max = service("Max");
    expect(await host.create()).toBe(true);
    await enter(lou);
    await enter(max);
  });
  afterEach(() => {
    for (const multi of [host, lou, max]) {
      multi.quit();
    }
    network.flush();
    vi.useRealTimers();
  });

  it("invite, montre la coupe en direct, porte les propositions", async () => {
    host.cup.start(PLAN, ais);
    await settle();
    expect(lou.cup.invited()).toBe(true);
    expect(host.cup.launch()).toBe(false);
    max.cup.refuse();
    expect(max.cup.invited()).toBe(false);
    expect(max.cup.open()).toBe(true);
    lou.cup.join();
    await settle();
    expect(lou.cup.phase()).toBe("compose");
    expect(host.cup.view()?.members).toEqual(["h", lou.myId()]);
    lou.cup.ask("valhalla");
    await settle();
    expect(host.cup.view()?.asks).toEqual({ [lou.myId()]: "valhalla" });
    host.cup.compose({ ...PLAN, races: [...PLAN.races, "valhalla"] });
    host.cup.dismiss(lou.myId());
    await settle();
    expect(lou.cup.view()).toMatchObject({ asks: {}, ais: 5 });
    expect(lou.cup.view()?.races.at(-1)).toBe("valhalla");
    // (une course proposée pendant ce temps : pas maintenant)
    max.propose("ring", "L'Anneau");
    await settle();
    expect(host.proposal()).toBeNull();
    // (l'hôte range le salon)
    host.cup.leave();
    await settle();
    expect(lou.cup.view()).toBeNull();
    expect(lastToast(lou)).toBe("Jay a arrêté la coupe");
  });

  it("enchaîne les courses : tous prêts, ou vingt secondes", async () => {
    await open();
    expect(host.cup.launch()).toBe(true);
    await settle();
    const [one, two] = [lou.myId(), max.myId()];
    const first = lou.raceSetup();
    expect(first).toMatchObject({
      course: "city",
      settings: { cup: true, sky: { hour: 23 } },
    });
    expect(first?.grid).toHaveLength(8);
    await race([one, "h", two]);
    expect(lou.cup.phase()).toBe("board");
    expect(lou.cup.view()?.rows[0]).toMatchObject({ name: "Lou", points: 15 });
    for (const multi of [host, lou, max]) {
      multi.cup.ready();
    }
    await settle();
    await advance(250);
    expect(max.raceSetup()?.course).toBe("gala");
    await race([two, one, "h"]);
    await advance(BOARD_WAIT - 1000);
    expect(max.cup.phase()).toBe("board");
    await advance(1500);
    expect(max.raceSetup()?.course).toBe("riviera");
    await race(["h", one, two]);
    expect(max.cup.phase()).toBe("final");
    host.cup.again();
    await settle();
    expect(max.cup.phase()).toBe("compose");
    expect([host, lou, max].map((multi) => multi.raceSetup())).toEqual([
      null,
      null,
      null,
    ]);
  });

  it("un ami quitte puis revient : son kart l'attend avec ses points", async () => {
    await open();
    host.cup.launch();
    await settle();
    const two = max.myId();
    await race([two, "h", lou.myId()]);
    max.cup.leave();
    await settle();
    expect(max.raceSetup()).toBeNull();
    expect(max.cup.phase()).toBeNull();
    expect(max.cup.open()).toBe(true);
    expect(host.cup.quit(two)).toBe(true);
    expect(lou.cup.view()?.rows[0]).toMatchObject({
      name: "Max",
      status: "away",
    });
    host.cup.ready();
    lou.cup.ready();
    await settle();
    await advance(250);
    const slot = lou.raceSetup()?.grid.find(({ name }) => name === "Max");
    expect(slot?.ai).toBe(true);
    expect(max.raceSetup()).toBeNull();
    max.cup.join();
    await settle();
    expect(lastToast(max)).toBe("Tu entres à la prochaine course");
    await race(["h", slot!.id]);
    await advance(BOARD_WAIT + 500);
    expect(max.raceSetup()?.grid.find(({ id }) => id === max.myId())?.ai).toBe(
      false
    );
  });

  it("l'hôte arrête : le classement du moment reste à l'écran", async () => {
    await open();
    host.cup.launch();
    await settle();
    await race([lou.myId(), "h"]);
    host.cup.leave();
    await settle();
    expect(host.cup.view()).toBeNull();
    expect(lou.cup.phase()).toBe("stopped");
    expect(lou.raceSetup()).toBeNull();
    expect(lou.cup.view()?.rows[0].name).toBe("Lou");
    lou.cup.leave();
    expect(lou.cup.view()).toBeNull();
    // (une nouvelle coupe : invité comme la première fois)
    host.cup.start(PLAN, ais);
    await settle();
    expect(lou.cup.invited()).toBe(true);
    expect(max.cup.phase()).toBeNull();
  });

  it("l'hôte ferme sa partie en pleine course : pareil", async () => {
    await open();
    host.cup.launch();
    await settle();
    await race([lou.myId(), "h"]);
    host.quit();
    await settle();
    expect(lou.role()).toBe("none");
    expect(lou.cup.phase()).toBe("stopped");
    expect(lou.raceSetup()).toBeNull();
    lou.cup.leave();
    expect(lou.cup.view()).toBeNull();
  });
});
