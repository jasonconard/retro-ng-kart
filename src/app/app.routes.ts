import { Routes } from "@angular/router";
import { GameMode } from "./engine/models/rules";

/**
 * Race, sandbox, arena: /pilote/:mode → /garage/:mode → /circuit/:mode.
 * Cups: /pilote/cup → /garage/cup → /coupes → /coupes/:cup (the 4 races).
 * Challenges: /defis → /defis/:world → /defis/:world/:challenge/pilote →
 * /defis/:world/:challenge (the race).
 */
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
    path: "garage/:mode",
    loadComponent: () =>
      import("./pages/garage/garage.component").then((m) => m.GarageComponent),
  },
  {
    path: "circuit/:mode",
    loadComponent: () =>
      import("./pages/place-choice/place-choice.component").then(
        (m) => m.PlaceChoiceComponent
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
      import("./pages/race/race-page.component").then(
        (m) => m.RacePageComponent
      ),
  },
  {
    path: "coupes",
    loadComponent: () =>
      import("./pages/cups/cups.component").then((m) => m.CupsComponent),
  },
  {
    path: "coupes/:cup",
    loadComponent: () =>
      import("./pages/cup-run/cup-run.component").then(
        (m) => m.CupRunComponent
      ),
  },
  {
    path: "defis",
    loadComponent: () =>
      import("./pages/worlds/worlds.component").then((m) => m.WorldsComponent),
  },
  {
    path: "defis/:world",
    loadComponent: () =>
      import("./pages/challenges/challenges.component").then(
        (m) => m.ChallengesComponent
      ),
  },
  {
    path: "defis/:world/:challenge/pilote",
    loadComponent: () =>
      import("./pages/driver-choice/driver-choice.component").then(
        (m) => m.DriverChoiceComponent
      ),
    data: { mode: GameMode.challenge },
  },
  {
    path: "defis/:world/:challenge",
    loadComponent: () =>
      import("./pages/challenge-run/challenge-run.component").then(
        (m) => m.ChallengeRunComponent
      ),
  },
  {
    path: "arene/combat",
    loadComponent: () =>
      import("./pages/coming-soon/coming-soon.component").then(
        (m) => m.ComingSoonComponent
      ),
    data: { mode: GameMode.arena },
  },
  { path: "**", redirectTo: "" },
];
