import sharp from "sharp";

const MAX_BYTES = 256 * 1024;

// The server builds the URL; never expose remote SVG markup to the browser.
export async function fetchSlipQr(url: string): Promise<{ qr: string } | { error: string }> {
  try {
    const response = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000) });
    if (!response.ok) return { error: `VietQR không trả được ảnh (HTTP ${response.status}). Vui lòng thử lại.` };
    const mime = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (!response.body || mime !== "image/svg+xml") return { error: "VietQR trả về định dạng ảnh không hỗ trợ." };
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.byteLength;
      if (size > MAX_BYTES) return { error: "Ảnh VietQR vượt quá kích thước cho phép." };
      chunks.push(chunk);
    }
    try {
      const image = sharp(Buffer.concat(chunks), { limitInputPixels: 2048 * 2048 });
      const meta = await image.metadata();
      if (meta.format !== "svg" || meta.width !== meta.height) throw new Error();
      // Exactly the QR area in the 720 × 960 PNG. Keep high contrast on module edges.
      const png = await image.resize(320, 320).flatten({ background: "white" }).threshold(128).png().toBuffer();
      return { qr: "data:image/png;base64," + png.toString("base64") };
    } catch {
      return { error: "Không đọc được ảnh mã QR từ VietQR. Vui lòng tạo lại phiếu." };
    }
  } catch {
    return { error: "Không kết nối được VietQR. Vui lòng thử lại sau." };
  }
}
