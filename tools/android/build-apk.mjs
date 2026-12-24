// Builds the test APK with Android Studio's Java: dist/roam-riders.apk.
//   npm run apk           (then on the plugged phone: npm run apk:install)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const first = (...paths) => paths.find((p) => p && fs.existsSync(p));
const java = first(
  "/Applications/Android Studio.app/Contents/jbr/Contents/Home",
  process.env.JAVA_HOME,
);
const sdk = first(
  process.env.ANDROID_HOME,
  path.join(os.homedir(), "Library/Android/sdk"),
);
if (!java || !sdk) {
  console.error("Il faut Android Studio (Java 21 et le SDK Android).");
  process.exit(1);
}

execFileSync("./gradlew", ["assembleDebug", "--console=plain", "-q"], {
  cwd: "android",
  stdio: "inherit",
  env: { ...process.env, JAVA_HOME: java, ANDROID_HOME: sdk },
});
const apk = "dist/roam-riders.apk";
fs.copyFileSync("android/app/build/outputs/apk/debug/app-debug.apk", apk);
console.log(`${apk} : ${(fs.statSync(apk).size / 1e6).toFixed(1)} Mo`);
