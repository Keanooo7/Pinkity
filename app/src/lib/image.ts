// Resize a photo to a longest side of 1024 px as JPEG (quality 0.8), and return base64 without the data: prefix.
// Keeps uploads well under the server's 4 MB limit and fast on venue Wi-Fi.
export async function toJpegBase64(file: Blob, maxSide = 1024, quality = 0.8): Promise<{ base64: string; dataUrl: string }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const dataUrl = canvas.toDataURL("image/jpeg", quality);
  return { base64: dataUrl.slice(dataUrl.indexOf(",") + 1), dataUrl };
}
