import sharp from "sharp";
import { createHash } from "node:crypto";
import { get, put, del } from "./asset-storage";

const sizes = [96, 256] as const;
type Size = typeof sizes[number];

// Original keys are immutable and randomized on every upload.
function variant(ref: string, size: Size) {
  return "avatar-thumbs/v1/" + createHash("sha256").update(ref).digest("hex") + "-" + size + ".webp";
}

export async function prepareAvatar(ref: string, data?: Buffer) {
  if (!process.env.FCFUND_STORAGE_DIR) return;
  for (const size of sizes) {
    const key = variant(ref, size);
    if (await get(key, { access: "private" })) continue;
    if (!data) {
      const original = await get(ref, { access: "private" });
      if (!original || original.statusCode !== 200) throw new Error("Missing avatar");
      data = Buffer.from(await new Response(original.stream).arrayBuffer());
    }
    const image = await sharp(data, { limitInputPixels: 40_000_000 })
      .rotate().resize(size, size, { fit: "cover", withoutEnlargement: true })
      .webp({ quality: 80 }).toBuffer();
    await put(key, image, { access: "private", contentType: "image/webp", addRandomSuffix: false });
  }
}

export async function uploadAvatar(key: string, file: File) {
  const original = await put(key, file, { access: "private", addRandomSuffix: true });
  if (process.env.FCFUND_STORAGE_DIR) {
    try {
      await prepareAvatar(original.url, Buffer.from(await file.arrayBuffer()));
    } catch {
      await deleteAvatar(original.url);
      throw new Error("Không tạo được ảnh đại diện thu nhỏ.");
    }
  }
  return original;
}

export async function deleteAvatar(ref: string) {
  const keys = process.env.FCFUND_STORAGE_DIR ? [ref, ...sizes.map(size => variant(ref, size))] : [ref];
  await Promise.allSettled(keys.map(key => del(key)));
}

// The route must validate membership or public access before calling this helper.
export async function getAvatar(request: Request, ref: string, options: Parameters<typeof get>[1]) {
  const size = new URL(request.url).searchParams.get("size");
  if (process.env.FCFUND_STORAGE_DIR && (size === "96" || size === "256")) {
    const thumb = await get(variant(ref, size === "96" ? 96 : 256), options).catch(() => null);
    if (thumb) return thumb;
  }
  return get(ref, options);
}
