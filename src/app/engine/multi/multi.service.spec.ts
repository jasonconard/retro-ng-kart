import { TestBed } from "@angular/core/testing";
import { HOST_SILENT, RECONNECT_WINDOW } from "./multi-config";
import { RaceSettings } from "./multi-protocol";
import { MultiService } from "./multi.service";
import { MemoryNetwork } from "./testing/memory-transport";
import type { MemoryEndpoint } from "./testing/memory-transport";
import { DEEP_GATES, DEEP_ORIGIN } from "../hub/deep/deep-layout";
import { KartBuffer } from "./kart-buffer";
import { afterPartyEnd } from "../hub/race/hub-online-arena";
import { SettingsService } from "../../shared/services/settings.service";
import { AudioService } from "../services/audio.service";

/** The time of the sessions (ms) */
let time = 0;

/** A race's settings, an arena's game's (the Bombe) */
const RACE: RaceSettings = { cc: 150, laps: 3, items: true, ai: true };
const BOMB: RaceSettings = {
  cc: 150,
  laps: 1,
  items: true,
  ai: true,
  arena: { game: "bomb", hearts: 3, duration: 0, crazy: false },
};

/**
 * The online party as the app runs it (MultiService), a host and a guest on the
 * fake network: what they are told, and how, when the game together is an arena's
 * (« la partie d'arène », not « la course »), when the host goes away in the
 * middle of it (its wait, then its end, back to the island).
 */
describe("MultiService (on a fake network)", () => {
  let network: MemoryNetwork;
  let host: MultiService;
  let guest: MultiService;

  /** Lets the endpoints open and the messages go, a few rounds */
  async function settle() {
    for (let k = 0; k < 6; k++) {
      await Promise.resolve();
      network.flush();
    }
  }

  /** Time goes by, the parties' timers ticking (every 250 ms) */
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
    // (the garage's look: none loaded in the tests)
    vi.spyOn(multi, "look").mockReturnValue({
      driver: "loki",
      vehicle: "kart",
      gadget: "none",
      tyres: "standard",
    });
    return multi;
  }

  /** The host's own endpoint, on the fake network (to cut its links) */
  function hostEndpoint(): MemoryEndpoint {
    const session = (host as unknown as { host: object }).host;
    return (session as { endpoint: MemoryEndpoint }).endpoint;
  }

  const lastToast = (multi: MultiService) => multi.toasts().at(-1)?.text;

  beforeEach(async () => {
    vi.useFakeTimers();
    // (the messages checked in French; no sound in the tests)
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: { setVolumes: vi.fn() } }],
    });
    TestBed.inject(SettingsService).update({ language: "fr" });
    time = 1000;
    network = new MemoryNetwork();
    host = service("Hote");
    guest = service("Invite");
    expect(await host.create()).toBe(true);
    const joining = guest.join(host.code());
    await settle();
    expect(await joining).toBe(true);
    await settle();
  });

  afterEach(() => {
    host.quit();
    guest.quit();
    network.flush();
    vi.useRealTimers();
  });

  /** The host invites to a game, the guest says yes (and the game starts) */
  async function together(settings: RaceSettings, start = true) {
    expect(
      host.openLobby("ring", "L'Anneau", settings, 8, (count) =>
        Array.from({ length: count }, (_, i) => ({
          name: `IA ${i}`,
          look: { driver: "loki", vehicle: "", gadget: "", tyres: "" },
        }))
      )
    ).toBe(true);
    await settle();
    expect(guest.invitation()?.offer.settings.arena).toEqual(settings.arena);
    guest.answer(true);
    await settle();
    if (start) {
      host.startNow();
      await settle();
      expect(guest.raceSetup()?.settings.arena).toEqual(settings.arena);
    }
  }

  it("un joueur au grand fond : sur la carte des autres, à la mer de son passage", () => {
    const { u, v, sea } = DEEP_GATES[2];
    const buffer = new KartBuffer();
    const state = [0, DEEP_ORIGIN.x + u, DEEP_ORIGIN.y + v, -200, 90, 0, 0, 0];
    buffer.push(state as unknown as Parameters<KartBuffer["push"]>[0], 0);
    const { id } = host.others()[0];
    (host as unknown as { buffers: Map<string, KartBuffer> }).buffers.set(
      id,
      buffer
    );
    expect(host.spots(200)).toEqual([
      expect.objectContaining({ id, ...sea, rotation: 90 }),
    ]);
  });

  describe("an arena's game says « la partie d'arène »", () => {
    it("its invitation called off", async () => {
      await together(BOMB, false);
      host.cancelLobby();
      await settle();
      expect(lastToast(guest)).toBe("Hote a annulé la partie d'arène");
    });

    it("a race's still « la course »", async () => {
      await together(RACE, false);
      host.cancelLobby();
      await settle();
      expect(lastToast(guest)).toBe("Hote a annulé la course");
    });

    it("its end by the host", async () => {
      await together(BOMB);
      expect(guest.arenaTogether()).toBe(true);
      host.leaveRace();
      await settle();
      expect(lastToast(guest)).toBe(
        "Hote a clos la partie d'arène · retour sur l'île"
      );
      expect(guest.raceSetup()).toBeNull();
      expect(guest.arenaTogether()).toBe(false);
    });

    it("a race's end by the host: « la course »", async () => {
      await together(RACE);
      expect(guest.arenaTogether()).toBe(false);
      host.leaveRace();
      await settle();
      expect(lastToast(guest)).toBe("Hote a clos la course · retour sur l'île");
    });

    it("shows a player in an arena's game « en arène » to the others", async () => {
      guest.setPresence("arena");
      await settle();
      expect(host.others()[0].presence).toBe("arena");
      // (in a game: not invited to another)
      expect(host.openLobby("ring", "L'Anneau", BOMB, 8, () => [])).toBe(false);
    });
  });

  describe("a guest proposes an arena's game", () => {
    it("the host sees which game where; declined, the guest is told", async () => {
      guest.propose("ring", "Bombe · L'Anneau", "bomb");
      expect(lastToast(guest)).toBe(
        "Proposition envoyée à Hote : Bombe · L'Anneau"
      );
      await settle();
      expect(host.proposal()).toMatchObject({
        name: "Invite",
        course: "ring",
        game: "bomb",
      });
      host.declineProposal();
      await settle();
      expect(host.proposal()).toBeNull();
      expect(lastToast(guest)).toBe("Hote ne peut pas maintenant");
    });

    it("taken: the host's arena game invites the guest as usual", async () => {
      guest.propose("ring", "Peinture · L'Anneau", "paint");
      await settle();
      const proposal = host.takeProposal();
      expect(proposal?.game).toBe("paint");
      expect(host.proposal()).toBeNull();
      // (the host's arena menu, then its lobby: the usual start)
      await together({
        ...BOMB,
        arena: { game: "paint", hearts: 3, duration: 120_000, crazy: false },
      });
      expect(guest.raceSetup()?.course).toBe("ring");
    });

    it("a race's proposal has no game", async () => {
      guest.propose("valhalla", "Valhalla");
      await settle();
      expect(host.proposal()?.course).toBe("valhalla");
      expect(host.proposal()?.game).toBeUndefined();
    });

    it("the host busy (a game offered): declined at once", async () => {
      await together(BOMB, false);
      guest.propose("ring", "Zone · L'Anneau", "zone");
      await settle();
      expect(host.proposal()).toBeNull();
      expect(lastToast(guest)).toBe("Hote ne peut pas maintenant");
    });
  });

  describe("the host gone in the middle of an arena's game", () => {
    it("closes its party: the guest's game over, back to the island", async () => {
      await together(BOMB);
      host.quit();
      await settle();
      expect(guest.active()).toBe(false);
      expect(guest.lastEnd()).toBe("host-closed");
      expect(guest.raceSetup()).toBeNull();
      expect(lastToast(guest)).toBe(
        "Hote a fermé la partie · fin de la partie d'arène, retour sur l'île"
      );
    });

    it("lost: awaited ~30 s (its banner), then the guest's game over", async () => {
      await together(BOMB);
      hostEndpoint().cutAll();
      network.down = true;
      await advance(HOST_SILENT + 500);
      // (awaited: the game still on meanwhile)
      expect(guest.reconnectUntil()).not.toBeNull();
      expect(guest.raceSetup()).not.toBeNull();
      expect(guest.arenaTogether()).toBe(true);
      await advance(RECONNECT_WINDOW - 2000);
      expect(guest.active()).toBe(true);
      await advance(3000);
      expect(guest.active()).toBe(false);
      expect(guest.lastEnd()).toBe("host-lost");
      expect(guest.raceSetup()).toBeNull();
      expect(guest.toasts().map((toast) => toast.text)).toContain(
        "Partie terminée : Hote n'est pas revenu · fin de la partie d'arène, retour sur l'île"
      );
    });

    it("a race's guest still finishes it alone", async () => {
      await together(RACE);
      host.quit();
      await settle();
      expect(lastToast(guest)).toBe(
        "Hote a fermé la partie · tu continues en solo"
      );
    });
  });

  describe("les îles de l'hôte", () => {
    const got: string[] = [];
    beforeEach(() => {
      got.length = 0;
      guest.onIsle = ({ at, of, text }) => got.push(`${at}/${of} ${text}`);
    });

    it("arrivent à son invité, puis celle qui change", async () => {
      host.shareIsles(["a", "b"]);
      await advance(500);
      expect(got).toEqual(["0/2 a", "1/2 b"]);
      host.shareIsles(["a", "b2"]);
      await advance(1000);
      expect(got).toEqual(["0/2 a", "1/2 b", "1/2 b2"]);
    });

    it("sont toutes là avant le départ d'une course", async () => {
      const text = "x".repeat(100_000);
      await together(RACE, false);
      host.shareIsles([text]);
      guest.onIsle = (isle) => {
        expect(guest.raceSetup()).toBeNull();
        got.push(isle.text);
      };
      host.startNow();
      await settle();
      expect(guest.raceSetup()).not.toBeNull();
      expect(got).toEqual([text]);
    });

    it("repartent en entier après une coupure", async () => {
      host.shareIsles(["a", "b"]);
      await advance(500);
      got.length = 0;
      hostEndpoint().cutAll();
      await advance(HOST_SILENT + 8000);
      expect(guest.reconnectUntil()).toBeNull();
      expect(guest.active()).toBe(true);
      expect(got).toEqual(["0/2 a", "1/2 b"]);
    });

    it("ne restent pas d'une partie à l'autre", async () => {
      host.shareIsles(["a"]);
      await advance(500);
      host.quit();
      await settle();
      got.length = 0;
      expect(await host.create()).toBe(true);
      const joining = guest.join(host.code());
      await settle();
      expect(await joining).toBe(true);
      await advance(1000);
      expect(got).toEqual([]);
    });
  });

  it("the game after the party's end: a guest's arena game back to the island, else on", () => {
    expect(afterPartyEnd({ arena: true, host: false, over: false })).toBe(
      "island"
    );
    // (its scores shown already: kept)
    expect(afterPartyEnd({ arena: true, host: false, over: true })).toBe(
      "solo"
    );
    // (the host's: its AIs go on)
    expect(afterPartyEnd({ arena: true, host: true, over: false })).toBe(
      "solo"
    );
    expect(afterPartyEnd({ arena: false, host: false, over: false })).toBe(
      "solo"
    );
  });
});
