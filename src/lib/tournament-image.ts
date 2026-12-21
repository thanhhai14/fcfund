import sharp from "sharp";
import { RuleError } from "./tournament";

export async function encodeTournamentImage(input: Buffer, kind: "banner" | "logo") {
  const limit = kind === "logo" ? 512 : 1920;
  const image = sharp(input, { limitInputPixels: 24_000_000 });
  const meta = await image.metadata().catch(() => null);
  if (!meta || !["jpeg", "png", "webp"].includes(meta.format) || (meta.pages ?? 1) > 1)
    throw new RuleError("Ảnh tải lên phải là ảnh tĩnh JPG, PNG hoặc WebP.");
  const result = await image.rotate().resize(limit, limit, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 92 }).toBuffer({ resolveWithObject: true }).catch(() => null);
  if (!result) throw new RuleError(`Không đọc được ảnh ${kind}.`);

  // Check the actual WebP before storage, including files resized on the client.
  if (kind === "logo" && result.info.channels === 4) {
    const alpha = await sharp(result.data).extractChannel("alpha").raw().toBuffer().catch(() => null);
    if (!alpha) throw new RuleError("Không kiểm tra được ảnh logo.");
    if (!alpha.some(value => value > 0))
      throw new RuleError("Logo hoàn toàn trong suốt. Chưa lưu thay đổi, vui lòng chọn ảnh khác.");
  }
  return result;
}
