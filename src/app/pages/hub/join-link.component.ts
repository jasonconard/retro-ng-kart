import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  input,
} from "@angular/core";
import { Router } from "@angular/router";
import { MultiService } from "../../engine/multi/multi.service";
import { codeFromText } from "../../engine/multi/multi-code";

/**
 * A party's link (…/#/rejoindre/CODE, its QR code scanned by a phone's camera): the
 * code kept, then the island, which opens « Rejoindre une partie » with it (the
 * pseudo asked for first if there is none). A wrong code: the island as usual.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-join-link",
  template: "",
})
export class JoinLinkComponent implements OnInit {
  private readonly multi = inject(MultiService);
  private readonly router = inject(Router);
  readonly code = input("");

  ngOnInit() {
    const code = codeFromText(this.code() ?? "");
    if (code) {
      this.multi.pendingCode.set(code);
    }
    void this.router.navigate(["/hub"], { replaceUrl: true });
  }
}
