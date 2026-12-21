import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { get as readBlob } from "@vercel/blob";
import { hash } from "bcryptjs";
import postgres from "postgres";
import { put } from "../src/lib/asset-storage";

const tables = [
  "clubs", "members", "users", "permissions", "role_permissions", "user_permission_overrides",
  "member_profiles", "member_default_seeds", "avatars", "charge_types", "member_charge_assignments",
  "matches", "match_participants", "match_rsvps", "match_team_versions", "match_teams",
  "match_team_members", "member_match_stats", "member_charges", "fund_categories", "fund_transactions",
  "tournaments", "tournament_links",
] as const;

async function exportAssets(output: string, refs: string[]) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Error("Need a token for the source Blob store");
  const media = join(output, "assets");
  await mkdir(media, { mode: 0o700, recursive: true });
  process.env.FCFUND_STORAGE_DIR = media;
  for (const ref of refs) {
    const url = ref.startsWith("https://") ? new URL(ref) : null;
    if (url && !url.hostname.endsWith(".blob.vercel-storage.com")) throw new Error("Non-Blob asset in source");
    if (!url && !/^tournament-banners\/[a-f0-9-]{36}\.webp$/.test(ref)) throw new Error("Unexpected banner reference");
    const key = url ? decodeURIComponent(url.pathname.slice(1)) : ref;
    const asset = await readBlob(ref, { access: !url || url.hostname.endsWith(".private.blob.vercel-storage.com") ? "private" : "public" });
    if (asset?.statusCode !== 200) throw new Error("Cannot read referenced Blob asset");
    const bytes = Buffer.from(await new Response(asset.stream).arrayBuffer());
    await put(key, bytes, { access: "private", contentType: asset.blob.contentType, addRandomSuffix: false });
  }
  const files = (await readdir(media)).sort();
  if (files.length !== refs.length) throw new Error("Unexpected asset count or duplicate storage key");
  const manifest = await Promise.all(files.map(async file => createHash("sha256")
    .update(await readFile(join(media, file))).digest("hex") + "  " + file));
  await writeFile(join(output, "assets.sha256"), manifest.join("\n") + "\n", { flag: "wx" });
  return files.length;
}

async function main() {
  process.umask(0o077);
  const output = process.argv[2];
  const mode = process.argv[3];
  if (!output || !isAbsolute(output)) throw new Error("Need absolute export directory");
  if (mode === "--assets-only") {
    const refs: unknown = JSON.parse(await readFile(join(output, "asset-refs.json"), "utf8"));
    if (!Array.isArray(refs) || !refs.every(ref => typeof ref === "string")) throw new Error("Invalid asset manifest");
    console.log(JSON.stringify({ assets: await exportAssets(output, refs) }));
    return;
  }
  if (mode && mode !== "--db-only") throw new Error("Unknown export mode");
  const db = process.env.DATABASE_URL;
  if (!output || !isAbsolute(output) || !db || (!mode && !process.env.BLOB_READ_WRITE_TOKEN))
    throw new Error("Need an absolute new export directory and source credentials");
  const source = new URL(db);
  if (!["postgres:", "postgresql:"].includes(source.protocol) || ["localhost", "127.0.0.1", "[::1]"].includes(source.hostname))
    throw new Error("Expected remote PostgreSQL source");
  const media = join(output, "assets");
  await mkdir(output, { mode: 0o700 });
  await mkdir(media, { mode: 0o700 });
  const password = randomBytes(16).toString("hex");
  const passwordHash = await hash(password, 12);
  const dbPass = randomBytes(24).toString("hex");
  const authSecret = randomBytes(32).toString("hex");
  const masks: Record<string, Record<string, string>> = {
    clubs: { bank_account_number: "null", bank_account_holder: "null", bank_bin: "null", bank_name: "null", bank_code: "null" },
    members: { phone: "'080' || lpad(row_number() over(order by id)::text,7,'0')", note: "null" },
    users: { phone_normalized: "'09' || lpad((row_number() over(order by (role='ADMIN' and is_active) desc,id)-1)::text,8,'0')",
      password_hash: "'disabled'", last_login_at: "null" },
    fund_transactions: { note: "null" },
  };
  const sql = postgres(db, { max: 1, prepare: false, connect_timeout: 10 });
  const statements: string[] = [];
  const counts: Record<string, number> = {};
  let refs: string[] = [];
  try {
    await sql.begin("isolation level repeatable read read only", async tx => {
      const [snapshot] = await tx`select pg_export_snapshot() snapshot`;
      const schema = execFileSync("pg_dump", [
        "--schema-only", "--schema=public", "--no-owner", "--no-privileges", "--lock-wait-timeout=5s",
        "--snapshot=" + snapshot.snapshot,
      ], {
        env: {
          NODE_ENV: process.env.NODE_ENV ?? "production", PATH: process.env.PATH,
          PGHOST: source.hostname, PGPORT: source.port || "5432",
          PGDATABASE: decodeURIComponent(source.pathname.slice(1)),
          PGUSER: decodeURIComponent(source.username), PGPASSWORD: decodeURIComponent(source.password),
          PGSSLMODE: "require", PGCONNECT_TIMEOUT: "10", PGOPTIONS: "-c default_transaction_read_only=on",
        },
        encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
      });
      // A freshly initialized PostgreSQL database already contains public.
      statements.push(schema.replace(/^CREATE SCHEMA (?:"public"|public);$/m, "CREATE SCHEMA IF NOT EXISTS public;"));
      const columns = await tx`select table_name,column_name from information_schema.columns where table_schema='public' order by ordinal_position`;
      for (const table of tables) {
        const keys = columns.filter(c => c.table_name === table).map(c => c.column_name as string);
        if (!keys.length || keys.some(k => !/^[a-z][a-z0-9_]*$/.test(k))) throw new Error("Unexpected table schema: " + table);
        const fields = keys.map(key => (masks[table]?.[key] ?? '"' + key + '"') + ' AS "' + key + '"').join(",");
        let count = 0;
        for await (const rows of tx.unsafe('select row_to_json(r)::text as item from (select ' + fields + ' from public."' + table + '") r').cursor(250)) {
          const json = "[" + rows.map(r => r.item).join(",") + "]";
          const chunks = Buffer.from(json, "utf8").toString("base64").match(/.{1,1000}/g)!;
          const encoded = chunks.map(chunk => "'" + chunk + "'").join(" ||\n");
          statements.push(`insert into public."${table}" select * from json_populate_recordset(null::public."${table}", convert_from(decode(\n${encoded}, 'base64'), 'UTF8')::json);`);
          count += rows.length;
        }
        counts[table] = count;
      }
      const assets = await tx<{ ref: string }[]>`
        select blob_url ref from avatars
        union select logo_url from clubs where logo_url is not null
        union select qr_url from clubs where qr_url is not null
        union select 'tournament-banners/' || (state->'banner'->>'key') || '.webp' from tournaments where state->'banner'->>'key' is not null`;
      refs = assets.map(a => a.ref);
    });
  } finally {
    await sql.end();
  }
  statements.push(`do $$ begin
    if (select count(*) from public.users where phone_normalized='0900000000' and role='ADMIN' and is_active) <> 1 then
      raise exception 'No rehearsal administrator';
    end if;
  end $$;`,
  `update public.users set password_hash='${passwordHash}' where phone_normalized='0900000000';`);
  await writeFile(join(output, "restore.sql"), ["\\set ON_ERROR_STOP on", ...statements].join("\n"), { flag: "wx" });
  await writeFile(join(output, "compose.env"), `FCFUND_IMAGE=fcfund:vm103-rehearsal\nFCFUND_DB_PASSWORD=${dbPass}\nFCFUND_AUTH_SECRET=${authSecret}\n`, { flag: "wx" });
  await writeFile(join(output, "login.env"), `REHEARSAL_PHONE=0900000000\nREHEARSAL_PASSWORD=${password}\n`, { flag: "wx" });
  await writeFile(join(output, "asset-refs.json"), JSON.stringify(refs), { flag: "wx" });
  if (mode === "--db-only") {
    console.log(JSON.stringify({ counts, assetsCopied: 0, assetsPending: refs.length }));
    return;
  }
  console.log(JSON.stringify({ counts, assets: await exportAssets(output, refs) }));
}

main().catch(error => {
  console.error("Rehearsal export failed:", error.code ?? error.name, error.cmd ? "pg_dump did not complete" : String(error.message).replace(/https?:\/\/\S+/g, "[URL]"));
  process.exitCode = 1;
});
