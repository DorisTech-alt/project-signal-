import { Capacitor } from '@capacitor/core';
export const isAndroidDevice = () => Capacitor.getPlatform() === 'android';
