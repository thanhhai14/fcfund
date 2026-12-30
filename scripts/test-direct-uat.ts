// Local phase 4 UAT only. Never use the operator's real key, members or ledger.
import { execFileSync } from "node:child_process";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import assert from "node:assert/strict";
import postgres from "postgres";

const inspect = (name: string) => JSON.parse(execFileSync("docker", ["inspect", name], {encoding:"utf8"}))[0];
const app = inspect("fcfund-ui-uat-bank-phase4");
const address = (container: typeof app) => container.NetworkSettings.Networks["fcfund-ui-uat_isolated"].IPAddress;
assert.ok(app.Config.Env.includes("FCFUND_REHEARSAL=1"));
const url = new URL(app.Config.Env.find((v:string) => v.startsWith("DATABASE_URL=")).slice(13));
assert.equal(url.hostname,"db");
assert.equal(url.pathname,"/fcfund_bank_phase4");
url.hostname = address(inspect("fcfund-ui-uat-db-1"));
const sql = postgres(url.toString(), {connect_timeout:5});
const id = randomUUID();
const hash = (key:string) => createHash("sha256").update(key).digest("hex");
const token = () => randomBytes(32).toString("hex");
const ios = token();
let key = "fcf_direct_" + token();
const endpoint = "/api/v1/bank/receipts";
const legacy = "/api/integrations/acb-ios";
const notification = {notification:"ACB: TK 00123456(VND) + 10,000 luc 10:00 01/01/2021. So du 300,000. GD: Dong quy"};
async function post(body: object, status=200, auth=key, path=endpoint) {
  const r = await fetch("http://"+address(app)+":3000"+path,{method:"POST",headers:{Authorization:"Bearer "+auth,"Content-Type":"application/json"},body:JSON.stringify(body)});
  assert.equal(r.status,status);
  return r.json();
}
async function run(){
  await sql`insert into clubs(id,name,bank_code,bank_bin,bank_account_number) values(${id},'TEST_DIRECT','VPB','970432','00123456')`;
  try {
    const [member] = await sql`insert into members(club_id,code,full_name,phone) values(${id},'demo','Demo','0000000000') returning payment_reference`;
    await sql`insert into acb_email_settings(club_id,mailbox,account_pattern,notification_key_hash,direct_key_hash,mode,receipt_channel) values(${id},'','00123456',${hash(ios)},${hash(key)},'SIMULATE','DIRECT')`;
    const data = {eventId:"test-1",bankCode:"VPB",accountNumber:"00123456",direction:"IN",currency:"VND",amount:200000,
      occurredAt:"2021-01-01T19:30:00Z",description:"FCF "+member.payment_reference};
    assert.equal((await post(data)).status,"SIMULATED");
    assert.equal((await post(data)).replayed,true);
    await post(notification,403,ios,legacy);
    await post(data,403,key,legacy);
    await post(data,401,"invalid");
    for (const bad of [{memberId:"fake"},{amount:0},{amount:-1},{amount:0.5},{currency:"USD"},{direction:"OUT"},{eventId:""},{occurredAt:"2021-01-01T00:00:00"},{occurredAt:"2021-02-31T01:00:00Z"},notification]) {
      await post({...data,...bad},400);
    }
    assert.equal((await post({...data,accountNumber:"123456"})).reason,"ACCOUNT_MISMATCH");
    assert.equal((await post({...data,description:"HB LUONG THANG"})).reason,"PAYROLL_EXCLUDED");
    assert.equal((await sql`select * from fund_transactions where club_id=${id}`).length,0);
    await sql`update acb_email_settings set mode='LIVE',ios_activated_at='2021-01-01' where club_id=${id}`;
    assert.equal((await post({...data,eventId:"old",occurredAt:"2020-01-01T00:00:00Z"})).reason,"BEFORE_ACTIVATION");
    const results=await Promise.all(Array.from({length:6},()=>post(data)));
    assert.equal(results.filter(r=>r.replayed).length,5);
    assert.ok(results.every(r=>r.status==="RECORDED"));
    assert.equal((await post({...data,amount:100000},409)).status,"EVENT_CONFLICT");
    const oldKey=key;
    key="fcf_direct_"+token();
    await sql`update acb_email_settings set direct_key_hash=${hash(key)} where club_id=${id}`;
    await post(data,401,oldKey);
    assert.equal((await post(data)).replayed,true);
    assert.equal((await post({...data,eventId:"test-2"})).status,"RECORDED");
    const missing={...data,eventId:"test-3",description:"Dong quy"};
    assert.equal((await post(missing)).status,"REVIEW_REQUIRED");
    assert.equal((await post(missing)).replayed,true);
    await sql`update acb_email_imports set status='REVIEW_CANCELLED' where club_id=${id} and message_id='test-3'`;
    assert.equal((await post(missing)).status,"REVIEW_CANCELLED");
    const ledger=await sql`select amount::int,source,transaction_date::text as day from fund_transactions where club_id=${id}`;
    assert.equal(ledger.length,2);
    assert.ok(ledger.every(r=>r.amount===200000 && r.source==="BANK_API" && r.day==="2021-01-02"));
    assert.equal((await sql`select id from acb_email_imports where club_id=${id}`).length,4);
    await sql`update clubs set bank_code='ACB',bank_bin='970416' where id=${id}`;
    await sql`update acb_email_settings set mode='SIMULATE',receipt_channel='NOTIFICATION' where club_id=${id}`;
    await post(data,403);
    assert.equal((await post(notification,200,ios,legacy)).status,"SIMULATED");
    console.log("PASS: validation, exclusions, simulation, activation, 6 concurrent requests, conflict, key rotation, separate deposits, Vietnam date, review/cancel, channel switch");
  } finally {
    await sql`delete from acb_email_imports where club_id=${id}`;
    await sql`delete from fund_transactions where club_id=${id}`;
    await sql`delete from clubs where id=${id} and name='TEST_DIRECT'`;
  }
}
run().catch(err=>{console.error(err.code ?? err.name,err.message,err.stack?.split("\n").filter((s:string)=>s.includes("test-direct-uat.ts")));process.exitCode=1;}).finally(()=>sql.end());
