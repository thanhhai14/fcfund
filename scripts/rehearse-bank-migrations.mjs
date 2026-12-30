// Run only on the local, pre-0028 rehearsal database. Nothing is committed.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

const { entries } = JSON.parse(readFileSync("drizzle/meta/_journal.json","utf8"));
assert.deepEqual(entries.map(e => e.tag + ".sql").sort(), readdirSync("drizzle").filter(f=>f.endsWith(".sql")).sort());
const scripts = entries.map(({idx,tag,when},i) => {
  assert.equal(idx,i);
  assert.ok(Number.isSafeInteger(when) && when > (entries[i-1]?.when ?? 0));
  assert.match(tag,/^\d{4}_[a-zA-Z0-9_]+$/);
  const body = readFileSync("drizzle/"+tag+".sql","utf8");
  if(i>=28) console.log(tag,createHash("sha256").update(body).digest("hex"));
  return body;
});
assert.equal(entries[31].tag, "0031_direct_receipts");
const snapshot = `select
  (select count(*) from fund_transactions) ledger_rows,
  (select count(*) from member_charges) charges,
  (select count(*) from members) members,
  (select count(*) from notification_events) notifications,
  (select sum(amount) from fund_transactions where deleted_at is null and direction='IN') income,
  (select sum(amount) from fund_transactions where deleted_at is null and direction='OUT') expense,
  (select sum(case when direction='IN' then amount else -amount end) from fund_transactions where deleted_at is null) balance,
  (select md5(string_agg(md5(t::text),',' order by id)) from fund_transactions t) ledger_digest,
  (select md5(string_agg(md5(t::text),',' order by id)) from member_charges t) charges_digest,
  (select md5(string_agg(md5(t::text),',' order by id)) from notification_events t) notices_digest,
  (select md5(string_agg(md5(t::text),',' order by id)) from (select id,member_id,transaction_id,status,amount,transaction_date,source,reason from acb_email_imports) t) imports_digest,
  (select md5(string_agg(m.id::text || ':' || (
    coalesce((select sum(amount) from fund_transactions p where p.member_id=m.id and p.club_id=m.club_id and p.kind='MEMBER_PAYMENT' and p.deleted_at is null and p.transaction_date<=current_date),0)
    -coalesce((select sum(total_amount) from member_charges c where c.member_id=m.id and c.club_id=m.club_id and c.deleted_at is null and c.charge_date<=current_date
      and (not c.report_next_month_snapshot or c.charge_date<date_trunc('month',current_date))),0)
  )::text,',' order by m.id)) from members m) balances_digest`;
const fixture = `
with c as (insert into clubs(name,bank_code,bank_bin,bank_account_number)
 values ('phase5_ok','ACB','970416','001234'),('phase5_wrong','ACB','970416','001235'),
        ('phase5_other','VPB','970432','001234') returning id,name)
insert into acb_email_settings(club_id,account_pattern,mode,ios_activated_at,email_enabled,mailbox)
select id,'00 1234','LIVE','2026-01-01T00:00:00Z',true,'' from c;
insert into acb_email_imports(club_id,message_id,source,mailbox,received_at,status,reason)
select id, name, 'ACB_IOS','ios',now(),case when name='phase5_ok' then 'REVIEW_REQUIRED' else 'REVIEW_CANCELLED' end,'fixture' from clubs where name in ('phase5_ok','phase5_wrong','phase5_other');`;
const db = (name,input)=>execFileSync("docker",["exec","-i","fcfund-ui-uat-db-1","sh","-c",
  'psql -XAtq -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d '+name],{input,encoding:"utf8"}).trim();
const setup = "SET TIME ZONE 'Asia/Ho_Chi_Minh';";
const base= "fcfund_rehearsal";
const before = db(base,setup+snapshot+";");
const trial = db(base,`begin;
set local lock_timeout='2s';
${setup}
${fixture}
create temp table pre as ${snapshot};
${scripts.slice(28, 32).join("\n")}
create temp table post as ${snapshot};
select (select row_to_json(pre)::text from pre)=(select row_to_json(post)::text from post);
select count(*) from acb_email_settings s join clubs c on c.id=s.club_id
 where not email_enabled and receipt_channel='NOTIFICATION' and (
   (c.name='phase5_ok' and s.legacy_ios_enabled and s.mode='LIVE' and ios_activated_at='2026-01-01T00:00:00Z')
   or (c.name in ('phase5_wrong','phase5_other') and not s.legacy_ios_enabled and s.mode='OFF' and ios_activated_at is null));
rollback;`);
assert.equal(trial,"t\n3");
assert.equal(db(base,setup+snapshot+";"),before);
const current = db("fcfund_bank_phase4",setup+snapshot+";");
const summary = row => row.split("|").slice(0,4);
console.log("rows: ledger, charges, members, notifications",summary(before),summary(current));
assert.deepEqual(current.split("|").slice(0,10),before.split("|").slice(0,10));
assert.equal(current.split("|")[11],before.split("|")[11]);
console.log("PASS: migration simulation, legacy settings, rollback, UAT totals, ledger, charges, notices, per-member balances");
