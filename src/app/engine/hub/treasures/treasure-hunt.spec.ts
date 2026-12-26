import { TestBed } from "@angular/core/testing";
import { MUSEUM, PLINTHS } from "../museum/museum-layout";
import { CupWingService } from "../museum/cup-wing.service";
import { HubTreasures, type TreasuresHost } from "./hub-treasures";
import { TreasureHunt, clueNear } from "./treasure-hunt";
import { TreasureService } from "./treasure.service";
import { COLLECTION, TREASURES, treasureOf } from "./treasures";

const KEY = "retro-ng-kart.tresors.v1";

describe("la chasse aux trésors", () => {
  beforeEach(() => localStorage.removeItem(KEY));

  it("la cloche : fermée, ouverte par les lampions, refermée trop tard", () => {
    const hunt = new TreasureHunt(() => false);
    const one = treasureOf("cote")!;
    const at = ([x, y, z]: readonly number[]) =>
      hunt.tick({ x, y, h: z }, false)?.kind;
    const middle = [one.x, one.y, one.z];
    expect(at(middle)).toBe("near");
    expect(hunt.locked(one)).toBe(true);
    expect(at(one.lights!.at[1])).toBe("light");
    expect(at(one.lights!.at[1])).toBeUndefined();
    let kind: string | undefined;
    for (let k = 0; k < 60 * 30 && !kind; k++) {
      kind = at(middle);
    }
    expect(kind).toBe("lost");
    for (let k = 0; k < 90; k++) {
      at(middle);
    }
    expect(one.lights!.at.map(at)).toEqual(["light", "light", "open"]);
    expect(at(middle)).toBe("found");
  });

  it("le bocal n'existe qu'à la lanterne", () => {
    const hunt = new TreasureHunt(() => false);
    const { lights } = treasureOf("sud")!;
    const [x, y, z] = lights!.at[0];
    expect(hunt.tick({ x, y, h: z }, false)).toBeNull();
    expect(hunt.tick({ x, y, h: z }, true)?.kind).toBe("light");
  });

  it("un seul indice à la fois ; un habitant parle, sans carte", () => {
    for (const { id, clue } of TREASURES) {
      expect(clueNear({ x: clue.x + 30, y: clue.y, h: clue.z }, null)?.id).toBe(
        clue.kind === "habitant" ? undefined : id
      );
    }
  });

  it("la sauvegarde : gardée, relue, importée sans rien d'inconnu, effacée", () => {
    const save = TestBed.inject(TreasureService);
    expect(save.claim("gres")).toBe(true);
    expect(save.claim("gres")).toBe(false);
    expect(localStorage.getItem(KEY)).toContain("gres");
    TestBed.resetTestingModule();
    const again = TestBed.inject(TreasureService);
    expect(again.has("gres")).toBe(true);
    again.import(["nord", "inconnu", 3]);
    expect(again.count()).toBe(1);
    expect(again.has("nord")).toBe(true);
    again.import("abîmé");
    expect(again.count()).toBe(0);
    again.claim("nord");
    again.reset();
    expect(again.count()).toBe(0);
  });

  it("au musée : l'indice du socle, la fête une seule fois, rien pendant une course", () => {
    const save = TestBed.inject(TreasureService);
    const told: string[] = [];
    const host: TreasuresHost = {
      save,
      wing: TestBed.inject(CupWingService),
      lit: () => false,
      tell: (event) => told.push(event.kind),
      collected: (coins) => told.push(`fête ${coins}`),
    };
    const hub = new HubTreasures(host);
    const scene = { add: () => undefined };
    hub.show(scene as never, scene as never, 900);
    const { u, v } = PLINTHS[4];
    const kart = {
      x: MUSEUM.x + u * 0.8,
      y: MUSEUM.y + v * 0.8,
      h: MUSEUM.floor,
    };
    hub.tick(kart as never, true);
    expect(save.card()).toEqual({ treasure: TREASURES[4].id, museum: true });
    hub.tick(kart as never, false);
    expect(save.card()).toBeNull();
    save.import(TREASURES.map((one) => one.id));
    hub.tick(kart as never, false);
    expect(told).toEqual([]);
    hub.tick(kart as never, true);
    hub.tick(kart as never, true);
    expect(told).toEqual(["fête 1500"]);
    expect(save.has(COLLECTION)).toBe(true);
    expect(save.count()).toBe(13);
  });
});
