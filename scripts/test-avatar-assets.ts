import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { deleteAvatar, getAvatar, prepareAvatar, uploadAvatar } from "../src/lib/avatar-assets";
import { put } from "../src/lib/asset-storage";

async function run() {
  const dir = await mkdtemp(join(tmpdir(),"fcfund-avatar-test-"));
  process.env.FCFUND_STORAGE_DIR = dir;
  try {
    const bytes = await sharp({ create: { width: 800, height: 600, channels: 3, background: "#a27fde" } }).png().toBuffer();
    const file = new File([new Uint8Array(bytes)], "test.png", { type:"image/png" });
    const { url } = await uploadAvatar("test/avatar", file);
    const fetchSize = (ref: string, size: number) => getAvatar(new Request("http://localhost/avatar?size="+size), ref, {access:"private"});
    for (const size of [96,256,333]) {
      const res = await fetchSize(url, size);
      assert(res?.statusCode === 200);
      const meta = await sharp(Buffer.from(await new Response(res.stream).arrayBuffer())).metadata();
      assert.equal(meta.width, size === 333 ? 800 : size);
      assert.equal(meta.format, size === 333 ? "png" : "webp");
    }
    await deleteAvatar(url);
    assert.equal((await readdir(dir)).length, 0);
    const legacy = await put("test/old.png", file, { access:"private",addRandomSuffix:false });
    assert.equal((await fetchSize(legacy.url,96))?.blob.size, bytes.length);
    await prepareAvatar(legacy.url);
    await prepareAvatar(legacy.url);
    assert.equal((await readdir(dir)).length, 3);
    assert.equal((await fetchSize(legacy.url,96))?.blob.contentType, "image/webp");
    await deleteAvatar(legacy.url);
    console.log("Avatar upload, thumbnail dimensions, fallback, backfill and cleanup passed.");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
void run();
