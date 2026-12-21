import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { get as readBlob } from "@vercel/blob";
import postgres from "postgres";
import { put } from "../src/lib/asset-storage";

const image = "fcfund:vm103-production-preview";
const schemas = ["public", "drizzle"];

async function main() {
  process.umask(0o077);
  const output = process.argv[2];
  const sourceUrl = process.env.DATABASE_URL;
  if (!output || !isAbsolute(output) || !sourceUrl || !process.env.BLOB_READ_WRITE_TOKEN)
    throw new Error("Expected new absolute output directory and production read credentials");
  const source = new URL(sourceUrl);
  if (!["postgres:", "postgresql:"].includes(source.protocol) || ["localhost", "127.0.0.1", "[::1]"].includes(source.hostname))
    throw new Error("Expected remote PostgreSQL source");
  const media = join(output, "assets");
  await mkdir(output, { mode: 0o700 });
  await mkdir(media, { mode: 0o700 });
  const sql = postgres(sourceUrl, { max: 1, prepare: false, connect_timeout: 10 });
  const data = await (async () => {
    try {
      return await sql.begin("isolation level repeatable read read only", async tx => {
        const [snap] = await tx`select pg_export_snapshot() as snapshot, transaction_timestamp() as taken_at,
          current_setting('transaction_read_only') as readonly,
          current_setting('server_version_num')::int/10000 as major`;
        if (snap.readonly !== "on" || snap.major !== 17) throw new Error("Expected a PostgreSQL 17 read-only snapshot");
        await tx`set local timezone='UTC'`;
        await tx`set local datestyle='ISO, MDY'`;
        const tables = await tx<{ table_schema: string; table_name: string }[]>`
          select table_schema, table_name from information_schema.tables
          where table_schema in ('public','drizzle') and table_type='BASE TABLE' order by table_schema,table_name`;
        if (!schemas.every(schema => tables.some(table => table.table_schema === schema))
          || !tables.some(table => table.table_name === "fund_transactions")
          || !tables.some(table => table.table_name === "acb_email_imports"))
          throw new Error("Source doesn't contain all expected application schemas");
        const verifyQuery = tables.map(({ table_schema: schema, table_name: table }) => {
          if (!schemas.includes(schema) || !/^[a-z_][a-z_0-9]*$/.test(table)) throw new Error("Unexpected table name");
          return `select '${schema}.${table}' as tbl, count(*)::text as rows,
            encode(sha256(convert_to(coalesce(string_agg(h, '' order by h collate "C"), ''), 'UTF8')), 'hex') as sha
            from (select encode(sha256(convert_to(to_jsonb(t)::text, 'UTF8')), 'hex') as h from "${schema}"."${table}" t) hashes`;
        }).join("\nunion all\n");
        const verify = "select tbl,rows,sha from (" + verifyQuery + ') audit order by tbl collate "C"';
        const fingerprints = await tx.unsafe<{ tbl: string; rows: string; sha: string }[]>(verify);
        const assets = await tx<{ ref: string }[]>`
          select blob_url ref from avatars
          union select logo_url from clubs where logo_url is not null
          union select qr_url from clubs where qr_url is not null
          union select 'tournament-banners/' || (state->'banner'->>'key') || '.webp'
            from tournaments where state->'banner'->>'key' is not null`;
        execFileSync("pg_dump", [
          "--format=custom", "--schema=public", "--schema=drizzle", "--no-owner", "--no-privileges",
          "--lock-wait-timeout=5s", "--snapshot=" + snap.snapshot, "--file=" + join(output, "database.dump"),
        ], {
          env: {
            NODE_ENV: "production", PATH: process.env.PATH, PGHOST: source.hostname, PGPORT: source.port || "5432",
            PGDATABASE: decodeURIComponent(source.pathname.slice(1)), PGUSER: decodeURIComponent(source.username),
            PGPASSWORD: decodeURIComponent(source.password), PGSSLMODE: "require", PGCONNECT_TIMEOUT: "10",
            PGOPTIONS: "-c default_transaction_read_only=on",
          },
          stdio: ["ignore", "ignore", "pipe"], timeout: 90_000,
        });
        return { takenAt: snap.taken_at, fingerprints, verify, assets };
      });
    } finally { await sql.end(); }
  })();
  process.env.FCFUND_STORAGE_DIR = media;
  for (const { ref } of data.assets) {
    const url = ref.startsWith("https://") ? new URL(ref) : null;
    if (url && !url.hostname.endsWith(".blob.vercel-storage.com")) throw new Error("Unexpected asset origin");
    if (!url && !/^tournament-banners\/[a-f0-9-]{36}\.webp$/.test(ref)) throw new Error("Unexpected banner key");
    const key = url ? decodeURIComponent(url.pathname.slice(1)) : ref;
    const asset = await readBlob(ref, { access: !url || url.hostname.endsWith(".private.blob.vercel-storage.com") ? "private" : "public" });
    if (asset?.statusCode !== 200) throw new Error("Cannot read asset referenced by production");
    const bytes = Buffer.from(await new Response(asset.stream).arrayBuffer());
    await put(key, bytes, { access: "private", contentType: asset.blob.contentType, addRandomSuffix: false });
  }
  const files = (await readdir(media)).sort();
  if (files.length !== data.assets.length) throw new Error("Unexpected asset count or duplicate key");
  const checksums = await Promise.all(files.map(async file => createHash("sha256")
    .update(await readFile(join(media, file))).digest("hex") + "  " + file));
  await writeFile(join(output, "assets.sha256"), checksums.join("\n") + "\n", { flag: "wx" });
  await writeFile(join(output, "verify.sql"), "SET TIME ZONE 'UTC';\nSET datestyle='ISO, MDY';\n" + data.verify + ";\n", { flag: "wx" });
  await writeFile(join(output, "expected.txt"), data.fingerprints.map(row => [row.tbl, row.rows, row.sha].join("|")).join("\n") + "\n", { flag: "wx" });
  await writeFile(join(output, "snapshot.json"), JSON.stringify({ takenAt: data.takenAt, tables: data.fingerprints.length, assets: files.length }), { flag: "wx" });
  const secret = () => randomBytes(32).toString("hex");
  await writeFile(join(output, "compose.env"), `FCFUND_IMAGE=${image}\nFCFUND_DB_PASSWORD=${secret()}\nFCFUND_APP_PASSWORD=${secret()}\nFCFUND_AUTH_SECRET=${secret()}\n`, { flag: "wx" });
  console.log(JSON.stringify({ takenAt: data.takenAt, tables: data.fingerprints.length, assets: files.length,
    counts: Object.fromEntries(data.fingerprints.filter(row => /\.(members|matches|fund_transactions|acb_email_imports|tournaments|__drizzle_migrations)$/.test(row.tbl)).map(row => [row.tbl, Number(row.rows)])) }));
}

main().catch(error => {
  console.error("Production snapshot failed:", error.code ?? error.name, error.cmd ? "pg_dump failed" : String(error.message).replace(/https?:\/\/\S+/g, "[URL]"));
  process.exitCode = 1;
});
