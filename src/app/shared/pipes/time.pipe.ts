import { Pipe, PipeTransform } from "@angular/core";

/** Formats a time in seconds as m:ss */
@Pipe({ name: "time" })
export class TimePipe implements PipeTransform {
  transform(time: number): string {
    const seconds = time % 60;
    const minutes = Math.floor(time / 60);
    return minutes + ":" + String(seconds).padStart(2, "0");
  }
}
