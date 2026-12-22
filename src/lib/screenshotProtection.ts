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

export async function getScreenshotsAllowed(): Promise<boolean> {
  if (!screenshotSettingsAvailable()) return false;
  const result = await NativeScreenshot.isAllowed();
  return result.allowed === true;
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
