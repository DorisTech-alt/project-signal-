import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType } from '@capacitor/camera';

export type PickedProfilePhoto =
  | { status: 'picked'; file: File }
  | { status: 'cancelled' }
  | { status: 'denied' }
  | { status: 'unavailable' }
  | { status: 'unreadable' };

// Error codes rejected by the Camera plugin (see CameraErrorCode).
const CANCELLED_CODES = new Set([
  'OS-PLUG-CAMR-0006', // TakePhotoCancelled
  'OS-PLUG-CAMR-0013', // EditPhotoCancelled
  'OS-PLUG-CAMR-0020', // ChooseMediaCancelled
]);
const DENIED_CODES = new Set([
  'OS-PLUG-CAMR-0003', // CameraPermissionDenied
  'OS-PLUG-CAMR-0005', // GalleryPermissionDenied
]);
const NO_CAMERA_CODE = 'OS-PLUG-CAMR-0007'; // NoCameraAvailable

function rejectionCode(error: unknown): string {
  if (error && typeof error === 'object') {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  return '';
}

async function fileFromPhotoUrl(url: string): Promise<File | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const blob = await response.blob();
    if (!blob.size) return null;
    const type = blob.type.startsWith('image/') ? blob.type : 'image/jpeg';
    return new File([blob], 'profile.jpg', { type });
  } catch {
    return null;
  }
}

/**
 * Opens the native camera or the Android Photo Picker and reads the selected
 * image back as a File. The result status lets the caller show honest copy for
 * cancellations, denials and devices without a camera instead of a raw error.
 */
export async function pickProfilePhoto(source: 'gallery' | 'camera'): Promise<PickedProfilePhoto> {
  if (Capacitor.getPlatform() === 'web') return { status: 'cancelled' };
  const shared = {
    quality: 85,
    allowEditing: false,
    correctOrientation: true,
    targetWidth: 1600,
    targetHeight: 1600,
    saveToGallery: false,
    resultType: CameraResultType.Uri,
  };
  try {
    const photo = source === 'camera'
      ? await Camera.takePhoto(shared)
      : (await Camera.chooseFromGallery(shared)).results[0];
    if (!photo) return { status: 'cancelled' };
    const url = photo.webPath ?? (photo.uri ? Capacitor.convertFileSrc(photo.uri) : '');
    if (!url) return { status: 'cancelled' };
    const file = await fileFromPhotoUrl(url);
    return file ? { status: 'picked', file } : { status: 'unreadable' };
  } catch (error) {
    const code = rejectionCode(error);
    if (CANCELLED_CODES.has(code)) return { status: 'cancelled' };
    if (DENIED_CODES.has(code)) return { status: 'denied' };
    if (code === NO_CAMERA_CODE) return { status: 'unavailable' };
    return { status: 'unreadable' };
  }
}
