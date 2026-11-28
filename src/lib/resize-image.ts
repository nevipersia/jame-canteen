/**
 * Shrinks a phone photo before upload (max side `maxSize` px) so menu
 * pages stay fast on mobile data. Returns WebP, or JPEG where WebP
 * encoding isn't supported.
 */
export async function resizeImage(
  file: File,
  maxSize = 1000,
): Promise<{ blob: Blob; ext: "webp" | "jpg"; type: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const toBlob = (type: string) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));

  const webp = await toBlob("image/webp");
  if (webp && webp.type === "image/webp") return { blob: webp, ext: "webp", type: "image/webp" };
  const jpg = await toBlob("image/jpeg");
  if (!jpg) throw new Error("Couldn't process the photo");
  return { blob: jpg, ext: "jpg", type: "image/jpeg" };
}
