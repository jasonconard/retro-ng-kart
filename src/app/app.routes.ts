import { Routes } from "@angular/router";

/**
 * Roam Riders: the title, the garage (first launch), the island. The races launched
 * from the island that have their own screen: /course (back to the island after); the
 * arenas' games are all played on the island itself.
 */
export const routes: Routes = [
  {
    path: "",
    loadComponent: () =>
      import("./pages/title/title.component").then((m) => m.TitleComponent),
  },
  {
    // The garage (Roam Riders): the first launch, the island's garage building
    path: "atelier",
    loadComponent: () =>
      import("./pages/workshop/workshop.component").then(
        (m) => m.WorkshopComponent
      ),
  },
  {
    path: "course",
    loadComponent: () =>
      import("./pages/race/race-page.component").then(
        (m) => m.RacePageComponent
      ),
  },
  {
    path: "hub",
    loadComponent: () =>
      import("./pages/hub/hub-page.component").then((m) => m.HubPageComponent),
  },
  {
    // A party's link (its QR code): the island, joining the party
    path: "rejoindre/:code",
    loadComponent: () =>
      import("./pages/hub/join-link.component").then(
        (m) => m.JoinLinkComponent
      ),
  },
  {
    // Le test de performances : au premier lancement, et depuis les paramètres
    path: "performances",
    loadComponent: () =>
      import("./pages/bench/bench.component").then((m) => m.BenchComponent),
  },
  {
    path: "parametres",
    loadComponent: () =>
      import("./pages/settings/settings.component").then(
        (m) => m.SettingsComponent
      ),
  },
  {
    // Page cachée, liée nulle part : les modèles du jeu (un outil de travail)
    path: "debug/models",
    loadComponent: () =>
      import("./pages/debug-models/debug-models.component").then(
        (m) => m.DebugModelsComponent
      ),
  },
  {
    // Page cachée : la musique de l'île, écoutée et réglée (un outil de travail)
    path: "debug/musique",
    loadComponent: () =>
      import("./pages/debug-music/debug-music.component").then(
        (m) => m.DebugMusicComponent
      ),
  },
  { path: "**", redirectTo: "" },
];
