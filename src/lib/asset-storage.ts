import { del as blobDel, get as blobGet, put as blobPut } from "@vercel/blob";
import { createHash, randomUUID } from "node:crypto";
import { readFile, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

const localHost = "fcfund-assets.invalid";

function objectKey(ref: string) {
  const key = ref.startsWith("https://") ? decodeURIComponent(new URL(ref).pathname.slice(1)) : ref;
  if (!/^[a-zA-Z0-9_/-]+(?:\.[a-zA-Z0-9]+)?$/.test(key) || !key.split("/").every(Boolean))
    throw new Error("Invalid asset key");
  return key;
}

function pathFor(root: string, key: string) {
  return join(root, createHash("sha256").update(key).digest("hex"));
}

export async function put(ref: string, data: File | Buffer, options: Parameters<typeof blobPut>[2]) {
  const root = process.env.FCFUND_STORAGE_DIR;
  if (!root) return blobPut(ref, data, options);
  const key = objectKey(options.addRandomSuffix ? ref + "-" + randomUUID() : ref);
  const bytes = Buffer.isBuffer(data) ? data : Buffer.from(await data.arrayBuffer());
  const contentType = options.contentType ?? (Buffer.isBuffer(data) ? "" : data.type);
  if (!/^image\/(png|jpeg|webp|gif|avif)$/i.test(contentType) || bytes.length > 20 * 1024 * 1024)
    throw new Error("Invalid asset");
  const dst = pathFor(root, key);
  const tmp = dst + "." + randomUUID();
  try {
    await writeFile(tmp, Buffer.concat([Buffer.from(contentType + "\n"), bytes]), { flag: "wx", mode: 0o600 });
    await rename(tmp, dst);
  } catch (error) {
    await unlink(tmp).catch(() => undefined);
    throw error;
  }
  return { url: `https://${localHost}/${key}`, pathname: key };
}

export async function get(ref: string, options: Parameters<typeof blobGet>[1]) {
  const root = process.env.FCFUND_STORAGE_DIR;
  if (!root) return blobGet(ref, options);
  let packed: Buffer;
  try {
    packed = await readFile(pathFor(root, objectKey(ref)));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  const split = packed.indexOf(10);
  const contentType = packed.subarray(0, split).toString();
  if (split < 0 || !/^image\/(png|jpeg|webp|gif|avif)$/i.test(contentType)) throw new Error("Invalid stored asset");
  const bytes = packed.subarray(split + 1);
  const blob = { contentType, size: bytes.length, etag: '"' + createHash("sha256").update(bytes).digest("hex") + '"' };
  if (options?.ifNoneMatch === blob.etag) return { statusCode: 304 as const, blob };
  const stream = new Response(new Uint8Array(bytes)).body!;
  return { statusCode: 200 as const, blob, stream };
}

export async function del(ref: string) {
  const root = process.env.FCFUND_STORAGE_DIR;
  if (!root) return blobDel(ref);
  await unlink(pathFor(root, objectKey(ref))).catch(error => {
    if (error.code !== "ENOENT") throw error;
  });
}
