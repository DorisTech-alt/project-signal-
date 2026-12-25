import { Capacitor, registerPlugin } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';

export type LocationCoordinates = { latitude: number; longitude: number };
export type LocationPermissionState = 'granted' | 'denied' | 'prompt';
export type LocationAccessResult =
  | { status: 'granted'; coordinates: LocationCoordinates }
  | { status: 'denied' }
  | { status: 'error' };

type AppState = { isActive: boolean };
type AppPlugin = {
  addListener(
    eventName: 'appStateChange',
    listener: (state: AppState) => void,
  ): Promise<{ remove: () => Promise<void> | void }>;
};

const LOCATION_TIMEOUT_MS = 10000;

export async function currentLocationPermission(): Promise<LocationPermissionState> {
  if (Capacitor.getPlatform() !== 'web') {
    try {
      const status = await Geolocation.checkPermissions();
      if (status.location === 'granted') return 'granted';
      if (status.location === 'denied') return 'denied';
    } catch { /* Fall through to browser location state. */ }
  }
  if (typeof navigator === 'undefined' || !('permissions' in navigator)) return 'prompt';
  try {
    const status = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
    return status.state === 'granted' ? 'granted' : status.state === 'denied' ? 'denied' : 'prompt';
  } catch { return 'prompt'; }
}

export async function readLocationCoordinates(): Promise<LocationCoordinates | null> {
  if (await currentLocationPermission() !== 'granted') return null;
  if (Capacitor.getPlatform() !== 'web') {
    try {
      const position = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: LOCATION_TIMEOUT_MS });
      return { latitude: position.coords.latitude, longitude: position.coords.longitude };
    } catch { return null; }
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation) return null;
  return new Promise(resolve => {
    navigator.geolocation.getCurrentPosition(
      position => resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: LOCATION_TIMEOUT_MS },
    );
  });
}

export async function requestLocationAccess(): Promise<LocationAccessResult> {
  if (Capacitor.getPlatform() !== 'web') {
    try {
      let status = await Geolocation.checkPermissions();
      if (status.location === 'denied') return { status: 'denied' };
      if (status.location !== 'granted') status = await Geolocation.requestPermissions();
      if (status.location !== 'granted') return { status: 'denied' };
      const position = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: LOCATION_TIMEOUT_MS });
      return { status: 'granted', coordinates: { latitude: position.coords.latitude, longitude: position.coords.longitude } };
    } catch { return { status: 'error' }; }
  }
  if (await currentLocationPermission() === 'denied') return { status: 'denied' };
  if (typeof navigator === 'undefined' || !navigator.geolocation) return { status: 'error' };
  return new Promise(resolve => {
    navigator.geolocation.getCurrentPosition(
      position => resolve({ status: 'granted', coordinates: { latitude: position.coords.latitude, longitude: position.coords.longitude } }),
      error => resolve({ status: error.code === error.PERMISSION_DENIED ? 'denied' : 'error' }),
      { enableHighAccuracy: false, timeout: LOCATION_TIMEOUT_MS },
    );
  });
}

export function onAppResume(callback: () => void): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return () => {};
  const onVisibility = () => { if (!document.hidden) callback(); };
  const onFocus = () => callback();
  const onPageShow = () => callback();
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('focus', onFocus);
  window.addEventListener('pageshow', onPageShow);

  let disposed = false;
  let nativeHandle: { remove: () => Promise<void> | void } | null = null;
  try {
    if (Capacitor.isPluginAvailable('App')) {
      const App = registerPlugin<AppPlugin>('App');
      void App.addListener('appStateChange', state => { if (state?.isActive) callback(); })
        .then(handle => {
          if (disposed) void handle?.remove?.();
          else nativeHandle = handle;
        })
        .catch(() => {});
    }
  } catch { /* Browser visibility and focus listeners still cover resume. */ }

  return () => {
    disposed = true;
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('focus', onFocus);
    window.removeEventListener('pageshow', onPageShow);
    try { void nativeHandle?.remove?.(); } catch { /* Native teardown can fail after activity exit. */ }
    nativeHandle = null;
  };
}
