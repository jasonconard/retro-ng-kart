import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
} from "@angular/core";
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
    // Drivers and circuit loaded before the first page
    provideAppInitializer(() => firstValueFrom(inject(InitService).initData())),
  ],
};
