import { Component, input, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { SettingsComponent } from "./settings.component";
import { SECTIONS } from "./settings-rows";
import {
  AppUpdateService,
  UpdateState,
} from "../../shared/services/app-update.service";
import { AudioService } from "../../engine/services/audio.service";
import { MenuMusicService } from "../../shared/services/menu-music.service";
import { SettingsService } from "../../shared/services/settings.service";
import { SaveService } from "../../shared/services/save.service";
import { MusicBoardComponent } from "../music/music-board.component";
import {
  HubPauseComponent,
  PAUSE_TABS,
} from "../hub/hub-pause/hub-pause.component";
import { OptionsPanelComponent } from "../hub/hub-pause/options-panel.component";
import { IconComponent } from "../../menu/ui/icon.component";
import {
  KeyCapComponent,
  PadButtonComponent,
} from "../../shared/pad-key/pad-key.component";
import { RELEASE_NOTES } from "../../shared/release-notes";
import { TranslatePipe } from "../../shared/i18n/i18n.service";

/*
 * The game in English: the Paramètres page's frame (header, sections, footer, Données,
 * Commandes) and the island's pause (its tabs, its keys' bar) have no French left.
 */

/** French seen in English before (the frame, the hints, the keys) */
const FRENCH = [
  "Paramètres",
  "Terminé",
  "Valeurs par défaut",
  "rubriques",
  "Rubriques",
  "Appliqué tout de suite",
  "Ta progression vit",
  "Le clavier sur ordinateur",
  "étoiles",
  "victoires",
  "pièces débloquées",
  "Sauvegarde",
  "Exporter",
  "Importer",
  "Réinitialiser",
  "Une confirmation",
  "À propos",
  "Générée avec Suno",
  "À jour",
  "Rechercher une mise à jour",
  "Personnaliser",
  "En écoute",
  "Écouter",
  "Tester les effets",
  "Un dérapage",
  "volume général",
  "Clavier",
  "Manette",
  "Aucune manette",
  "Avancer",
  "Freiner",
  "Sauter, déraper",
  "Utiliser l'objet",
  "Poser derrière",
  "Regarder derrière",
  "Carte de l'île",
  "Échap",
  "Espace",
  "Rubrique",
  "Retour",
  "Choisir",
  "Régler",
  "Couper le son",
  "Changer",
  "Onglets",
  "Reprendre",
  "Voyage rapide",
  "Centrer sur moi",
  "Suivre ce défi",
  "Région",
  "Ouvrir",
  "Lieux / animaux",
  "Aléatoire",
  "Tourner",
  "Retour au titre",
];

function frenchIn(text: string): string[] {
  return FRENCH.filter((word) => text.includes(word));
}

/** The release notes, written in French only: not the frame's */
function withoutNotes(text: string): string {
  return RELEASE_NOTES.flatMap(({ notes }) => notes).reduce(
    (rest, note) => rest.replaceAll(note, ""),
    text
  );
}

// The pause's tabs' own screens left out: their stand-ins
@Component({ selector: "app-hub-map", template: "" })
class MapStub {}
@Component({ selector: "app-map-side", template: "" })
class MapSideStub {}
@Component({ selector: "app-hub-progression", template: "" })
class ProgressionStub {}
@Component({ selector: "app-garage-board", template: "" })
class GarageStub {
  readonly inPause = input(false);
}
@Component({ selector: "app-hub-multi", template: "" })
class MultiStub {
  readonly embedded = input(false);
  readonly joinCode = input<string | null>(null);
}

const update = {
  enabled: true,
  current: "1.0.0",
  state: signal<UpdateState>("idle"),
  next: signal<string | null>(null),
  checking: signal(false),
  putOff: signal(false),
  checkNow: vi.fn(() => Promise.resolve(false)),
  restart: vi.fn(),
};

describe("The game in English", () => {
  beforeEach(() => localStorage.clear());

  it("the Paramètres page: every section, its frame and its keys in English", async () => {
    await TestBed.configureTestingModule({
      imports: [SettingsComponent],
      providers: [
        provideRouter([]),
        { provide: AppUpdateService, useValue: update },
        {
          provide: AudioService,
          useValue: {
            setSound: () => undefined,
            setVolumes: vi.fn(),
            stopSound: vi.fn(),
          },
        },
        {
          provide: MenuMusicService,
          useValue: { pause: vi.fn(), replace: vi.fn(), open: () => false },
        },
      ],
    }).compileComponents();
    TestBed.inject(SettingsService).update({ language: "en" });
    const fixture = TestBed.createComponent(SettingsComponent);
    const page = fixture.componentInstance;
    const element = fixture.nativeElement as HTMLElement;
    for (const section of SECTIONS) {
      page.selectSection(section.id);
      // (the detailed settings shown too)
      page.expanded.set(true);
      await fixture.whenStable();
      const text = withoutNotes(element.textContent ?? "");
      expect(frenchIn(text), section.id).toEqual([]);
      const labels = [...element.querySelectorAll("[aria-label], [title]")]
        .map(
          (e) => `${e.getAttribute("aria-label")} ${e.getAttribute("title")}`
        )
        .join(" ");
      expect(frenchIn(labels), section.id).toEqual([]);
    }
    page.selectSection("controls");
    await fixture.whenStable();
    expect(element.textContent).toContain("Keyboard");
    expect(element.textContent).toContain("Drop behind");
    expect(element.textContent).toContain("Esc");
    expect(element.textContent).toContain("Settings");
    expect(element.textContent).toContain("Done");
  });

  it("the island's pause: the keys' bar of every tab in English", async () => {
    await TestBed.configureTestingModule({
      imports: [HubPauseComponent],
      providers: [
        {
          provide: AudioService,
          useValue: {
            setSound: () => undefined,
            setVolumes: vi.fn(),
            stopSound: vi.fn(),
          },
        },
        {
          provide: SaveService,
          useValue: {
            exportSave: vi.fn(),
            importSave: vi.fn(),
            reset: vi.fn(),
          },
        },
      ],
    })
      .overrideComponent(HubPauseComponent, {
        set: {
          imports: [
            IconComponent,
            KeyCapComponent,
            PadButtonComponent,
            TranslatePipe,
            OptionsPanelComponent,
            MapStub,
            MapSideStub,
            ProgressionStub,
            GarageStub,
            MultiStub,
            MusicBoardComponent,
          ],
        },
      })
      .compileComponents();
    TestBed.inject(SettingsService).update({ language: "en" });
    const fixture = TestBed.createComponent(HubPauseComponent);
    const pause = fixture.componentInstance;
    const element = fixture.nativeElement as HTMLElement;
    for (const tab of PAUSE_TABS) {
      pause.tab.set(tab.id);
      await fixture.whenStable();
      const keys = element.querySelector(".keys")?.textContent ?? "";
      const bar = element.querySelector(".bar")?.textContent ?? "";
      expect(frenchIn(keys + " " + bar), tab.id).toEqual([]);
    }
    pause.tab.set("options");
    await fixture.whenStable();
    const keys = element.querySelector(".keys")?.textContent ?? "";
    expect(keys).toContain("Change");
    expect(keys).toContain("Tabs");
    expect(keys).toContain("Resume");
    expect(element.getAttribute("aria-label")).toBe("Pause");
  });
});
