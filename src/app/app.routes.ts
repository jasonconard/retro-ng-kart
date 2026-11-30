import { Routes } from "@angular/router";
import { GameMode } from "./engine/models/rules";

export const routes: Routes = [
  {
    path: "",
    loadComponent: () =>
      import("./pages/title/title.component").then((m) => m.TitleComponent),
  },
  {
    path: "pilote/:mode",
    loadComponent: () =>
      import("./pages/driver-choice/driver-choice.component").then(
        (m) => m.DriverChoiceComponent
      ),
  },
  {
    path: "sandbox",
    loadComponent: () =>
      import("./pages/sandbox/sandbox.component").then(
        (m) => m.SandboxComponent
      ),
  },
  {
    path: "course",
    loadComponent: () =>
      import("./pages/coming-soon/coming-soon.component").then(
        (m) => m.ComingSoonComponent
      ),
    data: { mode: GameMode.race },
  },
  {
    path: "defis",
    loadComponent: () =>
      import("./pages/coming-soon/coming-soon.component").then(
        (m) => m.ComingSoonComponent
      ),
    data: { mode: GameMode.challenge },
  },
  { path: "**", redirectTo: "" },
];
