import type { prepareDebtSlip } from "@/app/(app)/notifications/actions";
import { formatMoney, initials } from "./format";

type Slip = NonNullable<Awaited<ReturnType<typeof prepareDebtSlip>>["slip"]>;

async function image(src: string | null) {
  if (!src) return null;
  const img = new Image();
  img.src = src;
  try { await img.decode(); return img; } catch { return null; }
}

export async function renderDebtSlip(slip: Slip, qr: string | null, avatarVersion: number | null) {
  const [logo, avatar, code] = await Promise.all([
    image(slip.logo), image(avatarVersion ? "/api/member-assets/" + slip.memberId + "/avatar?size=256&v=" + avatarVersion : null),
    image(qr),
  ]);
  if (!slip.demo && (!code || !code.naturalWidth || code.naturalWidth !== code.naturalHeight))
    throw new Error("Ảnh QR không hợp lệ.");
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 960;
  const ctx = canvas.getContext("2d")!;
  // Retain the original design coordinates without allocating a full-size canvas.
  ctx.scale(canvas.width / 1080, canvas.height / 1440);
  const navy = "#092945", pink = "#bf2859", slate = "#496178";
  function text(value: string, x: number, y: number, size: number, color: string, max: number,
    align: CanvasTextAlign = "center", weight = 700) {
    ctx.font = weight + " " + size + "px Arial, sans-serif";
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillText(value, x, y, max);
  }
  function badge(img: HTMLImageElement | null, label: string, x: number, y: number, radius: number, cover: boolean) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.clip();
    if (img) {
      const factor = radius * 2 / (cover ? Math.min : Math.max)(img.naturalWidth, img.naturalHeight);
      const w = img.naturalWidth * factor, h = img.naturalHeight * factor;
      ctx.drawImage(img, x-w/2, y-h/2, w, h);
    } else text(initials(label), x, y, 38, navy, radius * 1.6);
    ctx.restore();
  }

  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, 1080, 1440);
  ctx.fillStyle = navy;
  ctx.fillRect(0, 0, 1080, 178);
  ctx.fillStyle = pink;
  ctx.fillRect(0, 178, 1080, 9);
  badge(logo, slip.clubName, 119, 89, 58, false);
  text(slip.clubName, 204, 68, 44, "white", 810, "left");
  text("PHIẾU ĐÓNG QUỸ", 204, 123, 29, "#e2edf7", 810, "left");
  badge(avatar, slip.memberName, 540, 269, 66, true);
  text(slip.memberName, 540, 373, 45, navy, 970);
  text(formatMoney(slip.amount), 540, 451, 72, pink, 990);

  if (code && !slip.demo) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(code, 300, 528, 480, 480);
  } else {
    ctx.fillStyle = "#fff0f5";
    ctx.fillRect(300, 528, 480, 480);
    text("UAT · MÔ PHỎNG", 540, 736, 40, pink, 430);
    text("KHÔNG CHUYỂN TIỀN", 540, 798, 34, navy, 430);
  }
  text(slip.bank + "  ·  " + slip.account, 540, 1070, 42, navy, 960);
  text(slip.holder, 540, 1127, 34, slate, 960);
  ctx.fillStyle = "#eef4f8";
  ctx.fillRect(52, 1177, 976, 135);
  text("NỘI DUNG CHUYỂN KHOẢN", 540, 1216, 26, slate, 920);
  text(slip.transferContent, 540, 1270, 38, navy, 920);
  text("Vui lòng giữ nguyên nội dung chuyển khoản", 540, 1350, 28, pink, 960);
  const date = new Intl.DateTimeFormat("vi-VN", { dateStyle:"short", timeStyle:"short", timeZone:"Asia/Ho_Chi_Minh" }).format(new Date());
  text("FCFund   ·   Tạo lúc " + date, 540, 1402, 25, slate, 960, "center", 400);
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error("Không tạo được ảnh.");
  return new File([blob], "FCFund-" + (slip.demo ? "UAT" : slip.transferContent.split(" ")[1]) + ".png", { type: "image/png" });
}
