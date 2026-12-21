import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from "@angular/core";
import { RouterLink } from "@angular/router";
import { SettingsService } from "../../shared/services/settings.service";
import type { HubProfileId } from "../../engine/hub/hub-profile";
import {
  CATEGORIES,
  CategoryId,
  ModelEntry,
  buildInventory,
  matchesSearch,
  matchingVariant,
  variantLabel,
} from "./model-inventory";
import {
  DisplayOptions,
  HOURS,
  PROFILE_NAMES,
  optionsFromSettings,
  outlinesOn,
  profileOf,
  settingsChange,
} from "./display-options";
import { ISLAND_BIOMES } from "./models-index";
import { PropTriangles, propTriangles } from "./model-stats";
import type { ModelViewer, ViewInfo, ViewItem } from "./model-viewer";

/** Les triangles comptés par tâche (la page reste fluide pendant le calcul) */
const COUNT_BATCH = 4;

/**
 * Page cachée /debug/models (un outil de travail, liée nulle part) : les modèles du
 * jeu rangés par catégories, cherchés par nom, montrés dans le rendu de l'île
 * (model-viewer.ts) avec les options d'affichage du joueur (display-options.ts),
 * basculées ici sans les enregistrer, sauf « Appliquer à mes réglages ».
 */
@Component({
  selector: "app-debug-models",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  templateUrl: "./debug-models.component.html",
  styleUrl: "./debug-models.component.scss",
})
export class DebugModelsComponent implements OnDestroy {
  private readonly settingsService = inject(SettingsService);
  private readonly canvas =
    viewChild.required<ElementRef<HTMLCanvasElement>>("view");

  readonly categories = CATEGORIES;
  readonly hours = HOURS;
  readonly biomes = ISLAND_BIOMES;
  readonly profiles = Object.entries(PROFILE_NAMES) as [HubProfileId, string][];
  readonly inventory = buildInventory();

  readonly search = signal("");
  readonly category = signal<CategoryId>("decors");
  readonly selected = signal<ModelEntry | null>(null);
  readonly options = signal<DisplayOptions>(
    optionsFromSettings(this.settingsService.value)
  );
  readonly triangles = signal<Record<string, PropTriangles>>({});
  readonly info = signal<ViewInfo | null>(null);
  readonly status = signal("Démarrage du rendu…");
  readonly backend = signal("");
  readonly applied = signal(false);
  readonly panelOpen = signal(true);

  /** Combien de modèles par catégorie */
  readonly counts = computed(() => {
    const counts: Partial<Record<CategoryId, number>> = {};
    for (const entry of this.inventory) {
      counts[entry.category] = (counts[entry.category] ?? 0) + 1;
    }
    return counts;
  });

  /** Les modèles listés : la catégorie, ou tous ceux qui répondent à la recherche */
  readonly listed = computed(() => {
    const search = this.search().trim();
    const category = this.category();
    return this.inventory.filter((entry) =>
      search ? matchesSearch(entry, search) : entry.category === category
    );
  });

  /** ...rangés par groupe (et par catégorie pendant une recherche) */
  readonly groups = computed(() => {
    const searching = !!this.search().trim();
    const groups: { name: string; entries: ModelEntry[] }[] = [];
    for (const entry of this.listed()) {
      const name = searching
        ? `${CATEGORIES.find((c) => c.id === entry.category)?.name} · ${entry.group}`
        : entry.group;
      const last = groups.at(-1);
      if (last?.name === name) {
        last.entries.push(entry);
      } else {
        groups.push({ name, entries: [entry] });
      }
    }
    return groups;
  });

  /** Les contours tracés en ce moment (le réglage, le profil) */
  readonly outlinesNow = computed(() =>
    outlinesOn(this.options(), this.settingsService.settings())
  );

  /** Le profil léger (modèles lointains faits des siens : AUTO_FAR) */
  readonly lighter = computed(
    () => profileOf(this.options(), this.settingsService.settings()).lighterFar
  );

  private viewer = signal<ModelViewer | null>(null);
  private counting: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;

  constructor() {
    this.selected.set(this.inventory[0] ?? null);
    afterNextRender(() => void this.start());

    // (les options : des uniformes, sans rien reconstruire)
    effect(() => {
      const options = this.options();
      const settings = this.settingsService.settings();
      untracked(() => this.viewer()?.setOptions(options, settings));
    });

    // (ce qui est montré : reconstruit, les matériaux préparés en une fois)
    effect(() => {
      const viewer = this.viewer();
      const items = this.viewItems();
      this.lighter();
      if (viewer) {
        untracked(() => void this.showItems(viewer, items));
      }
    });

    // (les triangles des décors listés, comptés peu à peu)
    effect(() => {
      const entries = this.listed();
      const lighter = this.lighter();
      untracked(() => this.countTriangles(entries, lighter));
    });
  }

  /** Ce que la vue montre : le modèle, ses variantes, ou son groupe */
  /** Ce qui change les modèles montrés (le reste des options : des uniformes) */
  private readonly viewChoice = computed(
    () => {
      const { variant, far, grid, allVariants } = this.options();
      return { variant, far, grid, allVariants };
    },
    {
      equal: (a, b) =>
        a.variant === b.variant &&
        a.far === b.far &&
        a.grid === b.grid &&
        a.allVariants === b.allVariants,
    }
  );

  readonly viewItems = computed((): ViewItem[] => {
    const entry = this.selected();
    const { variant, far, grid, allVariants } = this.viewChoice();
    if (!entry) {
      return [];
    }
    if (grid) {
      return this.inventory
        .filter(
          (other) =>
            other.category === entry.category && other.group === entry.group
        )
        .map((other) => ({
          entry: other,
          variant: other === entry ? variant : other.variants[0],
          far,
        }));
    }
    if (allVariants && entry.variants.length > 1) {
      return entry.variants.map((v) => ({ entry, variant: v, far }));
    }
    return [{ entry, variant, far }];
  });

  ngOnDestroy() {
    this.destroyed = true;
    if (this.counting) {
      clearTimeout(this.counting);
    }
    this.viewer()?.dispose();
    this.viewer.set(null);
  }

  select(entry: ModelEntry) {
    this.selected.set(entry);
    // (found by a variant's name: that variant)
    this.setOption(
      "variant",
      matchingVariant(entry, this.search()) ?? entry.variants[0] ?? 0
    );
  }

  readonly variantLabel = variantLabel;

  setOption<K extends keyof DisplayOptions>(key: K, value: DisplayOptions[K]) {
    this.options.update((options) => ({ ...options, [key]: value }));
    this.applied.set(false);
  }

  onSearch(event: Event) {
    this.search.set((event.target as HTMLInputElement).value);
  }

  onHour(event: Event) {
    this.setOption("hour", Number((event.target as HTMLInputElement).value));
  }

  onBiome(event: Event) {
    const value = (event.target as HTMLSelectElement).value;
    this.setOption("biome", value || null);
  }

  onVariant(event: Event) {
    this.setOption(
      "variant",
      Number((event.target as HTMLSelectElement).value)
    );
  }

  /** Les options d'affichage reprises des réglages du joueur */
  resetFromSettings() {
    const options = this.options();
    this.options.set({
      ...options,
      ...optionsFromSettings(this.settingsService.value),
      variant: options.variant,
      grid: options.grid,
      allVariants: options.allVariants,
    });
  }

  /** Le style, ses contours et le profil écrits dans les réglages du joueur */
  applyToSettings() {
    this.settingsService.update(
      settingsChange(this.options(), this.settingsService.value)
    );
    this.applied.set(true);
  }

  reframe() {
    this.viewer()?.reframe();
  }

  hourLabel(hour: number): string {
    const h = Math.floor(hour);
    const m = Math.round((hour - h) * 60);
    return `${h} h ${m.toString().padStart(2, "0")}`;
  }

  trianglesOf(entry: ModelEntry): string {
    const counted = this.triangles()[entry.key];
    if (entry.kind !== "prop") {
      return "";
    }
    return counted ? counted.near.toLocaleString("fr") : "…";
  }

  private async start() {
    try {
      const { ModelViewer } = await import("./model-viewer");
      const viewer = await ModelViewer.create(
        this.canvas().nativeElement,
        this.options(),
        this.settingsService.value
      );
      if (this.destroyed) {
        viewer.dispose();
        return;
      }
      this.backend.set(viewer.backend === "webgpu" ? "WebGPU" : "WebGL 2");
      this.viewer.set(viewer);
    } catch (error) {
      console.error(error);
      this.status.set(`Le rendu n'a pas pu démarrer : ${String(error)}`);
    }
  }

  private async showItems(viewer: ModelViewer, items: ViewItem[]) {
    if (items.length === 0) {
      return;
    }
    for (const { entry } of items) {
      viewer.setEntryBiome(entry);
    }
    this.status.set(
      `Préparation de ${items.length} modèle${items.length > 1 ? "s" : ""}…`
    );
    const info = await viewer.show(items);
    if (info && !this.destroyed) {
      this.info.set(info);
      this.status.set("");
    }
  }

  /** Les triangles des décors listés, quelques-uns par tâche */
  private countTriangles(entries: ModelEntry[], lighter: boolean) {
    if (this.counting) {
      clearTimeout(this.counting);
    }
    if (lighter !== this.countedLighter) {
      this.countedLighter = lighter;
      this.triangles.set({});
    }
    const missing = entries.filter(
      (entry) => entry.kind === "prop" && !this.triangles()[entry.key]
    );
    const step = () => {
      const batch = missing.splice(0, COUNT_BATCH);
      if (batch.length === 0 || this.destroyed) {
        this.counting = null;
        return;
      }
      const counted: Record<string, PropTriangles> = {};
      for (const entry of batch) {
        try {
          counted[entry.key] = propTriangles(entry.key, lighter);
        } catch {
          counted[entry.key] = { near: 0, far: null };
        }
      }
      this.triangles.update((all) => ({ ...all, ...counted }));
      this.counting = setTimeout(step, 0);
    };
    this.counting = setTimeout(step, 0);
  }

  private countedLighter = false;
}
