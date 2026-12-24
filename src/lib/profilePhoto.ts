import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';

function dataUrlToFile(dataUrl: string, name = 'profile.jpg'): File {
  const [header, base64] = dataUrl.split(',');
  const mime = /data:([^;]+)/.exec(header)?.[1] ?? 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return new File([bytes], name, { type: mime });
}

export async function pickProfilePhoto(source: 'gallery' | 'camera'): Promise<File | null> {
  if (Capacitor.getPlatform() === 'web') return null;
  try {
    const photo = await Camera.getPhoto({
      quality: 80,
      allowEditing: false,
      resultType: CameraResultType.DataUrl,
      source: source === 'camera' ? CameraSource.Camera : CameraSource.Photos,
    });
    if (!photo.dataUrl) return null;
    return dataUrlToFile(photo.dataUrl, `profile.${photo.format ?? 'jpg'}`);
  } catch {
    return null;
  }
}
