// Bundle with esbuild for the standalone container, keeping sharp external.
// Only reads avatar references; writes derived files in local asset storage.
import postgres from "postgres";
import { prepareAvatar } from "../src/lib/avatar-assets";

async function main() {
  if (!process.env.DATABASE_URL || !process.env.FCFUND_STORAGE_DIR) throw new Error("Local asset storage required.");
  const db = postgres(process.env.DATABASE_URL, { max: 1 });
  try {
    const rows = await db.begin("read only", tx => tx`select distinct blob_url from avatars`);
    const apply = process.argv.includes("--apply");
    let completed = 0, failed = 0;
    if (apply) for (const row of rows) {
      try { await prepareAvatar(row.blob_url); completed++; }
      catch { failed++; }
    }
    console.log({ apply, originals: rows.length, completed, failed });
    if (failed) process.exitCode = 1;
  } finally {
    await db.end();
  }
}
main().catch(() => { console.error("Avatar backfill failed"); process.exitCode = 1; });
