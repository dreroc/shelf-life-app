import { Capacitor } from "@capacitor/core";
import { Camera, CameraResultType, CameraSource } from "@capacitor/camera";

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

export async function captureNativePhoto(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return null;
  const photo = await Camera.getPhoto({
    quality: 86,
    width: 1280,
    resultType: CameraResultType.DataUrl,
    source: CameraSource.Prompt,
    correctOrientation: true,
    promptLabelHeader: "Cabinet photo",
    promptLabelPhoto: "Choose from library",
    promptLabelPicture: "Take photo",
  });
  return photo.dataUrl ?? null;
}
