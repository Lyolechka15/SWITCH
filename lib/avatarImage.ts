const inputLimit = 40 * 1024 * 1024;
export const avatarSize = 640;
export type Crop = { zoom: number; x: number; y: number };

export function cropSquare(width: number, height: number, crop: Crop) {
  const size = Math.min(width, height) / crop.zoom;
  return { size, x: (width - size) * crop.x / 100, y: (height - size) * crop.y / 100 };
}

async function decode(blob: Blob) {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error("Пустое изображение.");
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function prepareAvatar(file: File) {
  if (!file.size || file.size > inputLimit) throw new Error("Выберите непустую фотографию до 40 МБ.");
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const starts = (...signature: number[]) => signature.every((byte, index) => bytes[index] === byte);
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.slice(start, end));
  const mime = starts(255,216,255) ? "image/jpeg"
    : starts(137,80,78,71,13,10,26,10) ? "image/png"
    : ascii(0,4) === "RIFF" && ascii(8,12) === "WEBP" ? "image/webp" : null;

  try {
    if (mime) return await decode(file.slice(0, file.size, mime));
    if (ascii(4,8) === "ftyp") {
      const { isHeic, heicTo } = await import("heic-to/csp");
      if (await isHeic(file)) return await decode(await heicTo({ blob: file, type: "image/jpeg", quality: 0.94 }));
    }
  } catch {
    throw new Error("Не удалось открыть фотографию. Выберите другой файл.");
  }
  throw new Error("Выберите фотографию в формате JPG, JPEG, PNG, WebP, HEIC или HEIF.");
}

export function paintAvatar(canvas: HTMLCanvasElement, image: HTMLImageElement, crop: Crop) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Браузер не поддерживает обработку фотографий.");
  const { x, y, size } = cropSquare(image.naturalWidth, image.naturalHeight, crop);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, x, y, size, size, 0, 0, canvas.width, canvas.height);
}

export async function encodeAvatar(image: HTMLImageElement, crop: Crop) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = avatarSize;
  paintAvatar(canvas, image, crop);
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", 0.86));
  if (blob?.type === "image/webp") return new File([blob], "avatar.webp", { type: blob.type });
  const jpeg = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.86));
  if (jpeg?.type !== "image/jpeg") throw new Error("Не удалось подготовить фотографию.");
  return new File([jpeg], "avatar.jpg", { type: jpeg.type });
}
