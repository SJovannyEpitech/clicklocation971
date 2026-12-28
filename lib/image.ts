/** Dimensions d'une image réduite pour tenir dans un carré de `max` pixels, sans jamais l'agrandir. */
export function fitWithin(width: number, height: number, max: number) {
  const ratio = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)) };
}

/** Vrai si au moins un pixel (RGBA) laisse voir à travers. */
export function hasTransparency(pixels: Uint8ClampedArray) {
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i] < 255) return true;
  return false;
}

/**
 * Réduit une photo de téléphone (plusieurs Mo) en image légère avant l'envoi : un JPEG, sauf pour une image
 * détourée quand `keepAlpha` est demandé. Lève une erreur si le fichier n'est pas une image lisible.
 */
export async function compress(file: File, max = 1600, { quality = 0.82, keepAlpha = false } = {}): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const { width, height } = fitWithin(bitmap.width, bitmap.height, max);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const transparent = keepAlpha && hasTransparency(context.getImageData(0, 0, width, height).data);
  if (!transparent) {
    // Le JPEG n'a pas de transparence : sans fond blanc, un PNG détouré ressort sur fond noir.
    // « destination-over » peint derrière l'image déjà dessinée.
    context.globalCompositeOperation = "destination-over";
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
  }
  // Un navigateur qui n'écrit pas le WebP (Safari) rend un PNG : le type réel est dans blob.type.
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, transparent ? "image/webp" : "image/jpeg", quality));
  if (!blob) throw new Error("Image illisible");
  return blob;
}
