import {
  ApplicationConfig,
  inject,
  isDevMode,
  provideAppInitializer,
} from "@angular/core";
import { provideServiceWorker } from "@angular/service-worker";
import { provideHttpClient } from "@angular/common/http";
import {
  provideRouter,
  withComponentInputBinding,
  withHashLocation,
  withViewTransitions,
} from "@angular/router";
import { firstValueFrom } from "rxjs";
import { routes } from "./app.routes";
import { InitService } from "./engine/services/init.service";
import { isNativeApp } from "./shared/native";
import { initPrelude } from "./engine/hub/prelude/prelude-catalog";

// Zoneless (Angular's default): change detection runs on signal changes and template
// events only, never because of the game loop's requestAnimationFrame or timers.
export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(
      routes,
      withHashLocation(),
      withComponentInputBinding(),
      // Screens slide in and out (styles: ::view-transition in styles/_menu-ui.scss)
      withViewTransitions({ skipInitialTransition: true })
    ),
    provideHttpClient(),
    // The prelude's save made before any other is written (a new player told from
    // one of before the prelude by the saves already there: prelude-catalog.ts)
    provideAppInitializer(() => initPrelude()),
    // Drivers and circuit loaded before the first page
    provideAppInitializer(() => firstValueFrom(inject(InitService).initData())),
    // Installable and playable offline (PWA): the service worker, built for
    // production only, registered once the app is idle (not in the Android app: its
    // files are in the APK)
    provideServiceWorker("ngsw-worker.js", {
      enabled: !isDevMode() && !isNativeApp(),
      registrationStrategy: "registerWhenStable:30000",
    }),
  ],
};
