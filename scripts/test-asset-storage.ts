import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { del, get, put } from "../src/lib/asset-storage";

async function main() {
  const fixtureDir = await mkdtemp(join(tmpdir(), "fcfund-assets-test-"));
  process.env.FCFUND_STORAGE_DIR = fixtureDir;
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jB7UAAAAASUVORK5CYII=", "base64");
  const key = "clubs/test/logo-fixture.png";
  const remoteRef = "https://example.private.blob.vercel-storage.com/" + key;
  const readOptions = { access: "private" as const };
  const writeOptions = { ...readOptions, addRandomSuffix: false, contentType: "image/png" };
  try {
    const saved = await put(key, png, writeOptions);
    assert.equal(saved.pathname, key);
    const result = await get(remoteRef, readOptions);
    assert.equal(result?.statusCode, 200);
    assert.ok(result && result.statusCode === 200);
    assert.deepEqual(Buffer.from(await new Response(result.stream).arrayBuffer()), png);
    assert.equal(result.blob.contentType, "image/png");
    assert.equal((await get(saved.url, { ...readOptions, ifNoneMatch: result.blob.etag }))?.statusCode, 304);
    await assert.rejects(put("../outside", png, writeOptions), /Invalid asset key/);
    await del(saved.url);
    assert.equal(await get(remoteRef, readOptions), null);
    console.log("Local asset storage: write, legacy reference, checksum/ETag, invalid key and delete passed.");
  } finally {
    await rm(fixtureDir, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
