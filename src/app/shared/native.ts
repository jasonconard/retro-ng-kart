/** In the Android app (Capacitor sets this object before the game starts) */
export const isNativeApp = (): boolean =>
  (
    globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }
  ).Capacitor?.isNativePlatform?.() ?? false;

/** A text file handed to another app, the player's choice (SaveFilePlugin.java) */
export async function shareFile(name: string, text: string): Promise<void> {
  const { registerPlugin } = await import("@capacitor/core");
  await registerPlugin<{
    share(file: { name: string; text: string }): Promise<void>;
  }>("SaveFile").share({ name, text });
}
