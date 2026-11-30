import { Injectable, inject } from "@angular/core";
import { Observable } from "rxjs";
import { map, switchMap, tap } from "rxjs/operators";
import { GameData } from "../models/gameData";
import { RequestService } from "./request.service";
import { DriverService } from "./driver.service";
import { CircuitService } from "./circuit.service";

@Injectable({
  providedIn: "root",
})
export class InitService {
  private requestService = inject(RequestService);
  private circuitService = inject(CircuitService);
  private driverService = inject(DriverService);

  /** Loads the drivers and the first circuit (run before the app starts). */
  initData(): Observable<void> {
    return this.requestService
      .getJson<GameData>("assets/json/gamedata.json")
      .pipe(
        tap((data) => {
          this.driverService.loadDrivers(data.drivers);
          this.circuitService.circuits = data.circuits;
        }),
        switchMap((data) =>
          this.circuitService.loadCircuitData(data.circuits[0].link)
        ),
        tap((circuit) => {
          this.circuitService.currentCircuit = circuit;
        }),
        map(() => undefined)
      );
  }
}
