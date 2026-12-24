import type { CapacitorConfig } from "@capacitor/cli";

/** The Android app: the same game, served from the APK in a web view */
const config: CapacitorConfig = {
  appId: "com.conardjason.roamriders",
  appName: "Roam Riders",
  webDir: "dist/retro-ng-kart",
  backgroundColor: "#08121d",
};

export default config;
