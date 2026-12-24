import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';

export type LocationCoordinates = { latitude: number; longitude: number };

export async function currentLocationPermission(): Promise<'granted' | 'denied' | 'prompt'> {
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
      const position = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 10000 });
      return { latitude: position.coords.latitude, longitude: position.coords.longitude };
    } catch { return null; }
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation) return null;
  return new Promise(resolve => {
    navigator.geolocation.getCurrentPosition(
      position => resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 10000 },
    );
  });
}

export async function requestLocationCoordinates(): Promise<LocationCoordinates | null> {
  if (Capacitor.getPlatform() !== 'web') {
    try {
      const status = await Geolocation.requestPermissions();
      if (status.location !== 'granted') return null;
      const position = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 10000 });
      return { latitude: position.coords.latitude, longitude: position.coords.longitude };
    } catch { return null; }
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation) return null;
  return new Promise(resolve => {
    navigator.geolocation.getCurrentPosition(
      position => resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 10000 },
    );
  });
}
