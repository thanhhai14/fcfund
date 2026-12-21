import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, copyFileSync, chmodSync, constants, renameSync } from "node:fs";
import { parseEnv } from "node:util";
import { createInterface } from "node:readline/promises";
import { hash } from "bcryptjs";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

const mode = process.argv[2];
const settings = ".env.fcfund-test";
const read = path => parseEnv(readFileSync(path, "utf8"));
const secret = () => randomBytes(24).toString("hex");
const adminPhone = "0900000000";
const tables = [
  "clubs", "members", "users", "permissions", "role_permissions", "user_permission_overrides",
  "member_profiles", "member_default_seeds", "charge_types", "member_charge_assignments",
  "matches", "match_participants", "match_rsvps", "match_team_versions", "match_teams",
  "match_team_members", "member_match_stats", "member_charges", "fund_categories", "fund_transactions",
  "tournaments",
];

function configure(url, auth, password) {
  const target = ".env.local";
  if (existsSync(target)) {
    if (read(target).DATABASE_URL === url && read(target).FCFUND_LOCAL_TEST === "1") return;
    const backup = ".env.before-fcfund-test-" + Date.now();
    copyFileSync(target, backup, constants.COPYFILE_EXCL);
    chmodSync(backup, 0o600);
    console.log("Đã sao lưu cấu hình cũ:", backup);
  }
  const tmp = ".env.fcfund-new-" + secret();
  writeFileSync(tmp, [
    "FCFUND_LOCAL_TEST=1", "DATABASE_URL="+url, "AUTH_SECRET="+auth,
    "APP_URL=http://localhost:3000", "ZALO_LOGIN_ENABLED=false",
    "BLOB_READ_WRITE_TOKEN=", "VAPID_PRIVATE_KEY=", "NEXT_PUBLIC_VAPID_PUBLIC_KEY=",
    "ACB_IOS_API_KEY=", "ACB_IOS_CLUB_ID=", "TRANSACTIONS_EXPORT_API_KEY=", "CRON_SECRET=",
    "LOCAL_ADMIN_PHONE="+adminPhone, "LOCAL_ADMIN_PASSWORD="+password, ""
  ].join("\n"), {flag:"wx",mode:0o600});
  renameSync(tmp,target);
}

async function confirmRefresh() {
  if (!process.stdin.isTTY) throw new Error("Hãy chạy tương tác để xác nhận.");
  const rl = createInterface({input:process.stdin,output:process.stdout});
  try {
    const answer = await rl.question("Thay toàn bộ dữ liệu test (kể cả giải local) bằng bản sao PRD? Nhập fcfund_test: ");
    return answer.trim() === "fcfund_test";
  } finally { rl.close(); }
}

// Only copy application data, never executable SQL, credentials or production endpoints.
async function clone(local, password) {
  const source = read(".env.production.local").DATABASE_URL;
  if (!source || ["127.0.0.1","localhost","[::1]"].includes(new URL(source).hostname))
    throw new Error("Nguồn PRD không hợp lệ.");
  const prod = postgres(source,{max:1, prepare:false,connect_timeout:12});
  const localHash = await hash(password,12);
  const masks = {
    clubs: {logo_url:"null",qr_url:"null",bank_account_number:"null",bank_account_holder:"null",bank_bin:"null",bank_name:"null",bank_code:"null"},
    members: {phone:"'080' || lpad(row_number() over(order by id)::text,7,'0')",note:"null"},
    users: {
      phone_normalized:"'09' || lpad((row_number() over(order by (role='ADMIN' and is_active) desc,id)-1)::text,8,'0')",
      password_hash:"'disabled'"
    },
    matches: {public_lineup_enabled:"false",public_lineup_token:"null",public_lineup_published_at:"null"},
    fund_transactions:{note:"null"},
  };
  try {
    await prod.begin("isolation level repeatable read read only", async src=>{
      const [ro] = await src.unsafe("show transaction_read_only");
      if(ro.transaction_read_only!=="on") throw new Error("PRD không ở chế độ chỉ đọc.");
      const columns = await src`select table_name,column_name from information_schema.columns where table_schema='public' order by ordinal_position`;
      await local.begin(async dst=>{
        const [db]=await dst`select current_database() as name,current_user as account`;
        if(db.name!=="fcfund_test"||db.account!=="fcfund_local") throw new Error("Sai DB đích.");
        await dst.unsafe("SET LOCAL lock_timeout='5s'");
        await dst.unsafe("TRUNCATE public.clubs, public.monthly_job_runs CASCADE");
        for(const name of tables){
          const keys=columns.filter(c=>c.table_name===name).map(c=>c.column_name);
          if(!keys.length && name==="tournaments") continue;
          if(!keys.length || keys.some(k=>!/^[a-z][a-z0-9_]*$/.test(k)))throw new Error("Sai schema nguồn: "+name);
          const fields=keys.map(key=>(masks[name]?.[key]??'"'+key+'"')+' AS "'+key+'"').join(",");
          const query='select row_to_json(r)::text as item from (select '+fields+' from public."'+name+'") r';
          const suffix=name==="permissions"?" ON CONFLICT (key) DO NOTHING":
            name==="role_permissions"?" ON CONFLICT (role,permission_key) DO UPDATE SET allowed=excluded.allowed":"";
          const sql='insert into public."'+name+'" select * from json_populate_recordset(null::public."'+name+'", $1::json)'+suffix;
          let total=0;
          for await(const rows of src.unsafe(query).cursor(250)){
            await dst.unsafe(sql,["["+rows.map(r=>r.item).join(",")+"]"]);
            total+=rows.length;
          }
          console.log(name,total);
        }
        const admins=await dst`update users set password_hash=${localHash} where role='ADMIN' and is_active and phone_normalized=${adminPhone} returning id`;
        if(admins.length!==1)throw new Error("Không có Admin hoạt động để đăng nhập local.");
        const [counts]=await dst`select (select count(*) from members where status='ACTIVE') active,(select count(*) from member_default_seeds) seeds,(select count(*) from matches) matches,(select count(*) from tournaments) tournaments`;
        console.log("Đối chiếu local:",counts);
      });
    });
  } finally { await prod.end(); }
}

async function main(){
  if(!["start","refresh"].includes(mode))throw new Error("Chọn start hoặc refresh.");
  process.umask(0o077);
  if(!existsSync(settings))writeFileSync(settings,[
    "FCFUND_LOCAL_PASSWORD="+secret(),"LOCAL_AUTH="+secret(),"LOCAL_LOGIN="+secret().slice(0,16),""
  ].join("\n"),{flag:"wx",mode:0o600});
  const {FCFUND_LOCAL_PASSWORD:dbPass,LOCAL_AUTH:auth,LOCAL_LOGIN:password}=read(settings);
  if(![dbPass,auth,password].every(s=>/^[0-9a-f]{16,48}$/.test(s??"")))throw new Error("Thiếu cấu hình thử nghiệm.");
  const url="postgres://fcfund_local:"+dbPass+"@127.0.0.1:5433/fcfund_test";
  execFileSync("docker",["compose","-p","fcfund-local","--env-file",settings,"-f","compose.local.yaml","up","-d","--wait","db"],
    {stdio:"inherit",env:{...process.env,FCFUND_LOCAL_PASSWORD:dbPass}});
  const local=postgres(url,{max:1,connect_timeout:8,ssl:false,onnotice:()=>{}});
  try {
    await migrate(drizzle(local),{migrationsFolder:"drizzle"});
    if(mode==="refresh"){
      if(!await confirmRefresh()){console.log("Đã hủy. Không thay dữ liệu.");return;}
      await clone(local,password);
    }
    configure(url,auth,password);
    console.log("PostgreSQL local: 127.0.0.1:5433/fcfund_test. Thông tin đăng nhập: .env.local");
  }finally{await local.end();}
}
main().catch(e=>{
  console.error("Không hoàn thành:",e.code??"local-db",String(e.message).split("\n")[0].replace(/postgres(?:ql)?:\/\/[^ ]+/g,"[ẩn]"));
  process.exitCode=1;
});
