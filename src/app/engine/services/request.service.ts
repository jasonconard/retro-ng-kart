import { Injectable, inject } from "@angular/core";
import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { Observable, throwError } from "rxjs";
import { catchError } from "rxjs/operators";

@Injectable({
  providedIn: "root",
})
export class RequestService {
  private http = inject(HttpClient);

  getJson<T>(url: string): Observable<T> {
    return this.http
      .get<T>(url)
      .pipe(catchError((err: HttpErrorResponse) => this.handleError(err)));
  }

  private handleError(error: HttpErrorResponse): Observable<never> {
    let txt = "LIB_ERROR_REQUEST_ERROR";
    if (error.error instanceof ErrorEvent) {
      // A client-side or network error occurred. Handle it accordingly.
      console.error("An error occurred:", error.error.message);
      txt = "Error:" + error.error.message;
    } else if (typeof error.error === "string") {
      txt = error.error;
    } else if (error.statusText) {
      txt = error.status === 0 ? "LIB_ERR_NO_NETWORK" : error.statusText;
    }

    return throwError(() => txt);
  }
}
