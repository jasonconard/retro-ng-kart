import { Pipe, PipeTransform } from "@angular/core";

/** Formats a time in ms as m:ss.cc */
@Pipe({ name: "lapTime" })
export class LapTimePipe implements PipeTransform {
  transform(ms: number): string {
    const centiseconds = Math.floor(ms / 10);
    const minutes = Math.floor(centiseconds / 6000);
    const seconds = Math.floor(centiseconds / 100) % 60;
    const cc = centiseconds % 100;
    return (
      minutes +
      ":" +
      String(seconds).padStart(2, "0") +
      "." +
      String(cc).padStart(2, "0")
    );
  }
}
