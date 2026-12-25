import { TestBed } from "@angular/core/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HubService } from "../hub.service";
import { recordRace, loadRecords } from "../race/race-rewards";
import {
  ARCHIPEL_BACKUP_KEY,
  ARCHIPEL_FORMAT,
  ARCHIPEL_STORAGE_KEY,
  newPlot,
  writeArchipel,
} from "./archipel-save";
import { ArchipelService } from "./archipel.service";
import { Piece, endOf, startOf } from "./pieces";
import { forked, ring } from "./testing/tracks";

const over = (x: number, y: number) => () => ({ x, y });

describe("la construction d'une île", () => {
  let archipel: {
    base: { x: number; y: number; h: number };
    course: unknown;
    setTrack: ReturnType<typeof vi.fn>;
    hold: ReturnType<typeof vi.fn>;
    choose: ReturnType<typeof vi.fn>;
    prepareRace: ReturnType<typeof vi.fn>;
    ends: ReturnType<typeof vi.fn>;
    holdShape: ReturnType<typeof vi.fn>;
    chooseShape: ReturnType<typeof vi.fn>;
    brushAt: ReturnType<typeof vi.fn>;
    showLevels: ReturnType<typeof vi.fn>;
    holdDecor: ReturnType<typeof vi.fn>;
    chooseDecor: ReturnType<typeof vi.fn>;
  };
  let hub: {
    archipel: typeof archipel;
    onArchipel: (() => void) | null;
    startBuilding: ReturnType<typeof vi.fn>;
    stopBuilding: ReturnType<typeof vi.fn>;
    tryTrack: ReturnType<typeof vi.fn>;
    setPlotLand: ReturnType<typeof vi.fn>;
    setPlotDecor: ReturnType<typeof vi.fn>;
  };

  const make = (): ArchipelService => {
    TestBed.resetTestingModule();
    archipel = {
      base: { x: 0, y: 0, h: 12 },
      course: null,
      setTrack: vi.fn(),
      hold: vi.fn(),
      choose: vi.fn(),
      prepareRace: vi.fn(() => false),
      ends: vi.fn(),
      holdShape: vi.fn(),
      chooseShape: vi.fn(),
      brushAt: vi.fn(),
      showLevels: vi.fn(),
      holdDecor: vi.fn(),
      chooseDecor: vi.fn(),
    };
    hub = {
      archipel,
      onArchipel: null,
      startBuilding: vi.fn(async () => true),
      stopBuilding: vi.fn(),
      tryTrack: vi.fn(),
      setPlotLand: vi.fn(),
      setPlotDecor: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: HubService, useValue: hub }],
    });
    return TestBed.inject(ArchipelService);
  };

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it("pose des pièces bout à bout, annule et refait", async () => {
    const service = make();
    expect(await service.open()).toBe(true);
    service.use(over(0, 0));
    expect(service.pieces()).toHaveLength(1);
    const [first] = service.pieces();
    service.take("turn");
    service.use(over(first.x, first.y - 300));
    expect(service.pieces()).toHaveLength(2);
    expect(service.pieces()[1]).toMatchObject({
      kind: "turn",
      x: first.x,
      y: first.y - 256,
      dir: 180,
    });
    service.undo();
    expect(service.pieces()).toHaveLength(1);
    expect(service.canRedo()).toBe(true);
    service.redo();
    expect(service.pieces()).toHaveLength(2);
    expect(archipel.setTrack).toHaveBeenLastCalledWith(
      service.pieces(),
      "wood"
    );
  });

  it("refuse une pose impossible et dit pourquoi", async () => {
    const service = make();
    await service.open();
    service.use(over(0, 950));
    expect(service.pieces()).toHaveLength(0);
    expect(service.fault()).toBe("sea");
    expect(archipel.hold).toHaveBeenLastCalledWith(expect.anything(), "bad");
    service.point(null);
    expect(service.held()).toBeNull();
    expect(service.place()).toBe(false);
  });

  it("choisit, change, copie et efface une pièce", async () => {
    localStorage.setItem(
      ARCHIPEL_STORAGE_KEY,
      writeArchipel({ ...newPlot("A"), pieces: ring() })
    );
    const service = make();
    await service.open();
    expect(service.loop()?.parts).toHaveLength(6);
    service.setTool("pick");
    service.use(over(-256, 0));
    expect(service.chosen()?.id).toBe(1);
    service.raise(1);
    expect(service.chosen()?.level).toBe(1);
    expect(service.loop()).toBeNull();
    service.undo();
    expect(service.loop()).not.toBeNull();
    service.setTool("copy");
    service.use(over(0, 384));
    expect(service.tool()).toBe("place");
    expect(service.kind()).toBe("turn");
    service.setTool("erase");
    service.use(over(-256, 0));
    expect(service.pieces()).toHaveLength(5);
    // (le jeu propose la pièce qui manque)
    expect(service.link()).toMatchObject({ piece: { kind: "straight" } });
    expect(service.placeLink()).toBe(true);
    expect(service.loop()).not.toBeNull();
    expect(service.link()).toBeNull();
  });

  it("tourne une fourche posée en quatre temps, sur la même place", async () => {
    const service = make();
    await service.open();
    service.take("fork");
    service.use(over(0, 0));
    const [fork] = service.pieces();
    service.setTool("pick");
    service.use(over(fork.x, fork.y));
    const seen = new Set<string>();
    // (ses deux bouts, dans un ordre ou dans l'autre)
    const straight = (piece: Piece) =>
      [startOf(piece), endOf(piece)].map(
        ({ x, y }) => `${Math.round(x)},${Math.round(y)}`
      );
    const place = straight(fork);
    for (let k = 0; k < 4; k++) {
      const [piece] = service.pieces();
      expect(piece.kind).toBe("fork");
      expect(place).toEqual(expect.arrayContaining(straight(piece)));
      seen.add(`${piece.side} ${Math.round(piece.dir)}`);
      service.turn();
    }
    expect(seen.size).toBe(4);
    const [again] = service.pieces();
    expect([again.side, again.dir]).toEqual([fork.side, fork.dir]);
  });

  it("la boucle fermée, propose encore le raccord d'un raccourci", async () => {
    localStorage.setItem(
      ARCHIPEL_STORAGE_KEY,
      writeArchipel({
        ...newPlot("Île"),
        pieces: forked().filter(({ id }) => id !== 30),
      })
    );
    const service = make();
    await service.open();
    expect(service.loop().shorts).toHaveLength(0);
    expect(service.linkPiece()).not.toBeNull();
    expect(service.placeLink()).toBe(true);
    expect(service.loop().shorts).toHaveLength(1);
    expect(service.linkPiece()).toBeNull();
  });

  it("propose le raccord, posé d'un clic dans le trou", async () => {
    localStorage.setItem(
      ARCHIPEL_STORAGE_KEY,
      writeArchipel({ ...newPlot("A"), pieces: ring().slice(1) })
    );
    const service = make();
    await service.open();
    const link = service.linkPiece();
    expect(link?.kind).toBe("straight");
    expect(archipel.hold).toHaveBeenLastCalledWith(link, "link");
    service.point(over(-250, 10));
    expect(service.held()).toBe(link);
    service.use(over(-250, 10));
    expect(service.loop()?.parts).toHaveLength(6);
  });

  it("choisit la pièce touchée, le vide rend l'outil Poser", async () => {
    const service = make();
    await service.open();
    service.use(over(0, 0), true);
    const [first] = service.pieces();
    // (sur la pièce, loin de ses bouts : rien à poser, elle à choisir)
    service.point(over(first.x, first.y - 90));
    expect(service.held()).toBeNull();
    service.point(over(first.x, first.y - 220));
    expect(service.held()).not.toBeNull();
    service.use(over(first.x, first.y - 128), true);
    expect(service.pieces()).toHaveLength(1);
    expect(service.chosen()).toBe(first);
    expect(service.tool()).toBe("pick");
    service.use(over(600, 600), true);
    expect(service.pieces()).toHaveLength(1);
    expect(service.chosen()).toBeNull();
    expect(service.tool()).toBe("place");
  });

  it("garde l'île d'une visite à l'autre, et la pose dès que le jeu est prêt", async () => {
    const service = make();
    await service.open();
    service.use(over(0, 0));
    service.rename("  Île   aux Copains ");
    service.setStyle("neon");
    service.setRace({ laps: 5 });
    const again = make();
    expect(again.name()).toBe("Île aux Copains");
    expect(again.style()).toBe("neon");
    expect(again.laps()).toBe(5);
    expect(again.pieces()).toEqual(service.pieces());
    again.attach();
    hub.onArchipel?.();
    expect(archipel.setTrack).toHaveBeenLastCalledWith(again.pieces(), "neon");
  });

  it("met de côté un enregistrement illisible avant de le remplacer", async () => {
    localStorage.setItem(ARCHIPEL_STORAGE_KEY, '{"format":9,"plots":[]}');
    const service = make();
    await service.open();
    expect(localStorage.getItem(ARCHIPEL_STORAGE_KEY)).toContain('"format":9');
    expect(localStorage.getItem(ARCHIPEL_BACKUP_KEY)).toBeNull();
    service.use(over(0, 0));
    expect(localStorage.getItem(ARCHIPEL_BACKUP_KEY)).toContain('"format":9');
    expect(localStorage.getItem(ARCHIPEL_STORAGE_KEY)).toContain(
      `"format":${ARCHIPEL_FORMAT}`
    );
  });

  it("oublie les temps d'une piste changée, pas ceux d'un nouveau nom", async () => {
    const service = make();
    await service.open();
    service.use(over(0, 0));
    recordRace("archipel-1", 60_000, 20_000);
    recordRace("tina", 50_000, 15_000);
    service.rename("Autre nom");
    expect(loadRecords()["archipel-1"]).toBeDefined();
    service.undo();
    expect(loadRecords()["archipel-1"]).toBeUndefined();
    expect(loadRecords()["tina"]).toBeDefined();
  });

  it("essaie la piste même ouverte, jamais une île sans piste", async () => {
    const service = make();
    await service.open();
    expect(service.tryTrack()).toBe(false);
    expect(service.building()).toBe(true);
    service.use(over(0, 0));
    expect(service.tryTrack()).toBe(true);
    expect(service.building()).toBe(false);
    const [first] = service.pieces();
    expect(hub.tryTrack).toHaveBeenCalledWith(
      expect.objectContaining({ x: first.x, y: first.y - 64, dir: 180 })
    );
    expect(service.prepareRace()).toBeNull();
  });

  it("sème des arbres, relus ; la piste les écarte, annuler les ramène", async () => {
    const service = make();
    await service.open();
    service.setTab("decor");
    service.decor.setTool("sow");
    service.use(over(0, 0));
    service.decor.setTool("place");
    service.use(over(400, 400));
    const planted = service.decor.decor();
    expect(planted.length).toBeGreaterThan(4);
    expect(hub.setPlotDecor).toHaveBeenLastCalledWith(planted, null);
    expect(make().decor.decor()).toHaveLength(planted.length);

    const again = make();
    await again.open();
    again.setTab("track");
    again.use(over(0, 0));
    expect(again.pieces()).toHaveLength(1);
    const left = again.decor.decor();
    expect(left.length).toBeLessThan(planted.length);
    expect(left.some(({ x, y }) => x === 400 && y === 400)).toBe(true);
    again.undo();
    expect(again.pieces()).toHaveLength(0);
    expect(again.decor.decor()).toHaveLength(planted.length);
  });

  it("un décor posé ne refait pas le terrain", async () => {
    const service = make();
    service.attach();
    await service.open();
    service.setTab("decor");
    const [before] = hub.setPlotLand.mock.lastCall;
    service.use(over(0, 0));
    expect(service.decor.decor()).toHaveLength(1);
    expect(hub.setPlotLand.mock.lastCall[0]).toBe(before);
  });

  it("un lac traîné par-dessus une maison ne la prend que s'il s'arrête dessus", async () => {
    const service = make();
    service.attach();
    await service.open();
    service.setTab("decor");
    service.decor.take("house");
    service.use(over(300, 0));
    expect(service.decor.decor()).toHaveLength(1);
    service.setTab("relief");
    service.land.take("lake");
    service.use(over(-300, 0));
    expect(service.land.shapes()).toHaveLength(1);
    service.land.setReliefTool("pick");
    expect(service.grab(over(-300, 0))).toBe(true);
    service.pull(over(300, 0));
    service.pull(over(-250, 300));
    service.release();
    expect(service.land.shapes()[0].x).toBe(-250);
    expect(service.decor.decor()).toHaveLength(1);

    service.grab(over(-250, 300));
    service.pull(over(300, 0));
    service.release();
    expect(service.decor.decor()).toHaveLength(0);
    service.undo();
    expect(service.decor.decor()).toHaveLength(1);
  });
});
