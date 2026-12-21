import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { messagingAction } from '../services/messagingApi';
let binding: Promise<void> | null = null;
let optedIn = false, generation = 0;
const deviceId = () => {
  try {
    let id = localStorage.getItem('signal:device-id');
    if (!id) { id = crypto.randomUUID(); localStorage.setItem('signal:device-id', id); }
    return id;
  } catch { throw new Error('Device storage is unavailable. Enable app storage before registering notifications.'); }
};
function clearPreference() { try { localStorage.removeItem('signal:push-enabled'); } catch { /* Native and server cleanup must still run. */ } }
export const isAndroidDevice = () => Capacitor.getPlatform() === 'android';
export async function enableDeviceNotifications({ requestPermission = true } = {}) {
  if (!isAndroidDevice()) throw new Error('Device notifications are available in the Android app.');
  const stamp = ++generation;
  const status = await messagingAction<{ configured: boolean }>({ action: 'push_status' });
  if (stamp !== generation) return;
  if (!status.configured) throw new Error('Device push is awaiting Firebase configuration. Your in-app inbox is available.');
  if (!binding) binding = (async () => {
    await PushNotifications.addListener('registration', token => {
      if (!optedIn) return;
      const registration = generation;
      let id: string;
      try { id = deviceId(); } catch { window.dispatchEvent(new Event('signal:push-failed')); return; }
      void messagingAction({ action: 'register_device', id, token: token.value }).then(async () => {
        if (!optedIn) { await messagingAction({ action: 'disable_device', id }).catch(() => {}); return; }
        if (registration !== generation) return;
        try { localStorage.setItem('signal:push-enabled', 'on'); } catch { /* Consent remains in memory. */ }
        window.dispatchEvent(new Event('signal:push-ready'));
      }).catch(() => { if (optedIn && registration === generation) { clearPreference(); window.dispatchEvent(new Event('signal:push-failed')); } });
    });
    await PushNotifications.addListener('registrationError', () => { if (optedIn) { clearPreference(); window.dispatchEvent(new Event('signal:push-failed')); } });
    await PushNotifications.addListener('pushNotificationReceived', () => window.dispatchEvent(new Event('signal:inbox-update')));
    await PushNotifications.addListener('pushNotificationActionPerformed', () => window.dispatchEvent(new Event('signal:open-notifications')));
  })().catch(error => { binding = null; throw error; });
  await binding;
  if (stamp !== generation) return;
  await PushNotifications.createChannel({ id: 'signal_updates', name: 'Account updates', description: 'Private messages and administrator updates', importance: 3, visibility: 0, vibration: false });
  let permission = await PushNotifications.checkPermissions();
  if (stamp !== generation) return;
  if (requestPermission && (permission.receive === 'prompt' || permission.receive === 'prompt-with-rationale')) permission = await PushNotifications.requestPermissions();
  if (stamp !== generation) return;
  if (permission.receive !== 'granted') throw new Error('Notifications are blocked. Enable them in Android app settings.');
  deviceId(); optedIn = true; await PushNotifications.register();
}
export async function disableDeviceNotifications() {
  ++generation; optedIn = false; clearPreference();
  let id: string | null = null, failure: unknown;
  try { id = localStorage.getItem('signal:device-id'); } catch { /* Continue native cleanup if storage is unavailable. */ }
  try { if (id) await messagingAction({ action: 'disable_device', id }); } catch (error) { failure = error; }
  if (isAndroidDevice()) {
    try { await PushNotifications.unregister(); await PushNotifications.removeAllDeliveredNotifications(); } catch (error) { failure ??= error; }
  }
  if (failure) throw failure;
}
