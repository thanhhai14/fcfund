import "server-only";
import { del, get, put } from "@/lib/asset-storage";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { RuleError, type Tournament } from "./tournament";

type Banner = NonNullable<Tournament["banner"]>;

function localTest() {
  if (process.env.FCFUND_LOCAL_TEST !== "1" || !process.env.DATABASE_URL) return false;
  const db = new URL(process.env.DATABASE_URL);
  return db.host === "127.0.0.1:5433" && db.pathname === "/fcfund_test";
}

function pathFor(key: string) {
  if (!/^[a-f0-9-]{36}$/.test(key)) throw new Error("Invalid banner key");
  return localTest() ? join(tmpdir(), "fcfund-test-banners", key + ".webp") : "tournament-banners/" + key + ".webp";
}

export async function uploadBanner(file: FormDataEntryValue | null, kind: "banner" | "logo" = "banner"): Promise<Banner> {
  const limit = kind === "logo" ? 512 : 1920;
  if (!(file instanceof File) || !file.size || file.size > 3 * 1024 * 1024)
    throw new RuleError(`Chọn ảnh ${kind} hợp lệ trước khi lưu.`);
  const key = randomUUID();
  const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 24_000_000 });
  const meta = await image.metadata().catch(() => null);
  if (!meta || !["jpeg", "png", "webp"].includes(meta.format) || (meta.pages ?? 1) > 1)
    throw new RuleError("Ảnh tải lên phải là ảnh tĩnh JPG, PNG hoặc WebP.");
  const result = await image.rotate().resize(limit, limit, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 92 }).toBuffer({ resolveWithObject: true }).catch(() => null);
  if (!result) throw new RuleError(`Không đọc được ảnh ${kind}.`);
  try {
    if (localTest()) {
      await mkdir(join(tmpdir(), "fcfund-test-banners"), { recursive: true, mode: 0o700 });
      await writeFile(pathFor(key), result.data, { flag: "wx", mode: 0o600 });
    } else {
      await put(pathFor(key), result.data, { access: "private", contentType: "image/webp", addRandomSuffix: false });
    }
  } catch {
    throw new RuleError(`Không thể tải ${kind} lên. Vui lòng thử lại.`);
  }
  return { key, width: result.info.width, height: result.info.height };
}

export async function removeBanner(banner?: Banner) {
  if (!banner) return;
  try {
    const path = pathFor(banner.key);
    if (localTest()) await unlink(path);
    else await del(path);
  } catch { console.warn("Không thể dọn banner cũ", banner.key); }
}

async function readBanner(banner: Banner) {
  const path = pathFor(banner.key);
  if (localTest()) return readFile(path);
  const blob = await get(path, { access: "private" });
  if (blob?.statusCode !== 200) throw new Error("Missing banner");
  return Buffer.from(await new Response(blob.stream).arrayBuffer());
}

export async function bannerResponse(banner?: Banner, mode: "full" | "thumb" | "social" = "full") {
  if (!banner) return new Response(null, { status: 404 });
  try {
    const data = await readBanner(banner);
    const output = mode === "social"
      ? await sharp(data).resize(1200, 630, { fit: "contain", background: "#082e4b" }).flatten({ background: "#082e4b" }).png().toBuffer()
      : mode === "thumb" ? await sharp(data).resize({ width: 720, withoutEnlargement: true }).webp().toBuffer() : data;
    return new Response(new Uint8Array(output), { headers: {
      "Content-Type": mode === "social" ? "image/png" : "image/webp",
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch { return new Response(null, { status: 502 }); }
}
