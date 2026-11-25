import type { SupabaseClient } from "@supabase/supabase-js";

export const avatarBucket = "profile-avatars";
export const avatarUrlSeconds = 60;
const maxSize = 5 * 1024 * 1024;
export async function avatarExtension(file: Blob) {
  if (file.size > maxSize) throw new Error("Фотография должна быть не больше 5 МБ.");
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const starts = (...signature: number[]) => signature.every((byte, index) => bytes[index] === byte);
  if (file.type === "image/jpeg" && starts(255, 216, 255)) return "jpg";
  if (file.type === "image/png" && starts(137, 80, 78, 71, 13, 10, 26, 10)) return "png";
  if (file.type === "image/webp" && starts(82, 73, 70, 70) && new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP") return "webp";
  throw new Error("Выберите фотографию в формате JPG, PNG или WebP.");
}

export function avatarRepository(client: SupabaseClient) {
  const bucket = client.storage.from(avatarBucket);
  return {
    async upload(id: string, file: File) {
      const extension = await avatarExtension(file);
      const path = `${id}/${crypto.randomUUID()}.${extension}`;
      const { error } = await bucket.upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw error;
      return path;
    },
    async remove(path: string) {
      const { error } = await bucket.remove([path]);
      if (error) throw error;
    },
    async signedUrl(path: string) {
      const { data, error } = await bucket.createSignedUrl(path, avatarUrlSeconds);
      if (error) throw error;
      return data.signedUrl;
    },
  };
}
