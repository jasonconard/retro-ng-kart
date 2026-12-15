import { Routes } from "@angular/router";

/**
 * Roam Riders: the title, the garage (first launch), the island. The races and the
 * arenas launched from the island that have their own screen: /course, /arene/combat
 * (back to the island after).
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
    path: "arene/combat",
    loadComponent: () =>
      import("./pages/arena/arena-page.component").then(
        (m) => m.ArenaPageComponent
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
    path: "parametres",
    loadComponent: () =>
      import("./pages/settings/settings.component").then(
        (m) => m.SettingsComponent
      ),
  },
  { path: "**", redirectTo: "" },
];
