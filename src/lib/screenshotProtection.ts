import { Capacitor, registerPlugin } from '@capacitor/core';

type ScreenshotResult = { allowed: boolean };

interface NativeScreenshotPlugin {
  isAllowed(): Promise<ScreenshotResult>;
  setAllowed(options: { allowed: boolean }): Promise<ScreenshotResult>;
  setProtectedForRoute(options: { routeName: string | null }): Promise<{ protected: boolean }>;
}

const NativeScreenshot = registerPlugin<NativeScreenshotPlugin>('Screenshot');

export function screenshotSettingsAvailable(): boolean {
  return typeof Capacitor.getPlatform === 'function'
    && Capacitor.getPlatform() === 'android'
    && typeof Capacitor.isPluginAvailable === 'function'
    && Capacitor.isPluginAvailable('Screenshot');
}

// Screenshots are allowed unless the user blocks them. Off Android there is no
// native capture block to apply, so the honest answer is "allowed" rather than
// pretending a protection that cannot exist on this platform.
export async function getScreenshotsAllowed(): Promise<boolean> {
  if (!screenshotSettingsAvailable()) return true;
  const result = await NativeScreenshot.isAllowed();
  return result.allowed !== false;
}

export async function setScreenshotsAllowed(allowed: boolean): Promise<boolean> {
  if (!screenshotSettingsAvailable()) throw new Error('Unavailable');
  const result = await NativeScreenshot.setAllowed({ allowed });
  return result.allowed === allowed;
}

export async function setProtectedForRoute(routeName: string | null): Promise<void> {
  if (!screenshotSettingsAvailable()) return;
  await NativeScreenshot.setProtectedForRoute({ routeName });
}
