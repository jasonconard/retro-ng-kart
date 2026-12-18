import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { provideHttpClient } from "@angular/common/http";
import { provideHttpClientTesting } from "@angular/common/http/testing";
import { AppComponent } from "./app.component";
import { AudioService } from "./engine/services/audio.service";
import { SwUpdate } from "@angular/service-worker";

describe("AppComponent", () => {
  let component: AppComponent;
  let fixture: ComponentFixture<AppComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        // (no service worker in the tests)
        { provide: SwUpdate, useValue: { isEnabled: false } },
        // (no Web Audio in the tests)
        {
          provide: AudioService,
          useValue: {
            setVolumes: () => {},
            setSound: () => {},
            playSound: () => {},
            stopSound: () => {},
            synth: () => {},
            playFile: () => undefined,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AppComponent);
    component = fixture.componentInstance;
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });
});
