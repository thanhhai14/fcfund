// Opt-in test against the isolated local UAT only. No .env or production access.
import { execFileSync } from "node:child_process";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import assert from "node:assert/strict";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq, and } from "drizzle-orm";
import { linkManual, pendingPayment } from "../src/lib/banking/reconciliation";
import { paymentSource } from "../src/lib/banking/source";
import { acbEmailImports } from "../src/db/schema";
import * as schema from "../src/db/schema";

const inspect = (name: string) => JSON.parse(execFileSync("docker", ["inspect", name], {encoding:"utf8"}))[0];
const app = inspect("fcfund-ui-uat-bank-phase3");
const address = (container: typeof app) => container.NetworkSettings.Networks["fcfund-ui-uat_isolated"].IPAddress;
assert.ok(app.Config.Env.includes("FCFUND_REHEARSAL=1"));
const url = new URL(app.Config.Env.find((v:string) => v.startsWith("DATABASE_URL=")).slice(13));
assert.equal(url.hostname,"db");
assert.equal(url.pathname,"/fcfund_bank_phase1");
url.hostname = address(inspect("fcfund-ui-uat-db-1"));
const sql = postgres(url.toString(), {connect_timeout:5});
const db = drizzle(sql, {schema});
const id = randomUUID(), actorId = randomUUID(), memberId = randomUUID(), transactionId = randomUUID();
const key = randomBytes(32).toString("hex");
const hash = createHash("sha256").update(key).digest("hex");

async function run(){
  assert.equal(paymentSource("MANUAL",true),"MANUAL");
  assert.equal(paymentSource("ACB_IOS",true),"REVIEWED");
  assert.equal(paymentSource("ACB_IOS",false),"AUTOMATIC");
  await sql`insert into clubs(id,name,bank_code,bank_bin,bank_account_number) values(${id},'TEST_BANK_LINK','ACB','970416','00123456')`;
  try {
    await sql`insert into users(id,club_id,display_name,phone_normalized,password_hash,role) values(${actorId},${id},'Demo',${id.slice(0,20)},'invalid','TREASURER')`;
    const [member] = await sql`insert into members(id,club_id,code,full_name,phone) values(${memberId},${id},'demo','Demo','0000000000') returning payment_reference`;
    await sql`insert into acb_email_settings(club_id,mailbox,account_pattern,notification_key_hash,mode,ios_activated_at) values(${id},'','00123456',${hash},'LIVE','2020-01-01')`;
    await sql`insert into fund_transactions(id,club_id,direction,kind,member_id,amount,transaction_date,created_by) values(${transactionId},${id},'IN','MEMBER_PAYMENT',${memberId},200000,'2021-01-01',${actorId})`;
    for (const memo of ["FCF "+member.payment_reference, "Dong quy","Dong quy 2"]){
      const res = await fetch("http://"+address(app)+":3000/api/v1/bank/receipts",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},
        body:JSON.stringify({notification:"ACB: TK 00123456(VND) + 200,000 luc 10:00 01/01/2021. So du 300,000. GD: "+memo})});
      assert.equal((await res.json()).status,"REVIEW_REQUIRED");
    }
    const entries=await db.select().from(acbEmailImports).where(pendingPayment(id));
    assert.equal(entries.length,3);
    assert.ok(entries.some(e=>e.memberId===memberId));
    const link=(receipt:string, member=memberId)=>db.transaction(tx=>linkManual(tx,{id:actorId,clubId:id},{id:receipt,memberId:member,transactionId}));
    assert.equal(await link(entries[0].id,randomUUID()),false);
    const result=await Promise.all([link(entries[0].id),link(entries[1].id),link(entries[0].id)]);
    assert.equal(result.filter(Boolean).length,1);
    const remaining=entries[2].id;
    const cancel=()=>db.update(acbEmailImports).set({status:"REVIEW_CANCELLED"}).where(and(eq(acbEmailImports.id,remaining),pendingPayment(id))).returning();
    const attempts=await Promise.all([cancel(),cancel()]);
    assert.equal(attempts.flat().length,1);
    const ledger=await sql`select amount::int,source from fund_transactions where club_id=${id}`;
    assert.equal(ledger.length,1);
    assert.equal(ledger[0].amount,200000);
    assert.equal(ledger[0].source,"MANUAL");
    assert.equal((await sql`select id from notification_events where club_id=${id}`).length,0);
    assert.equal((await sql`select id from acb_email_imports where club_id=${id} and linked_manual and reviewed_by=${actorId}`).length,1);
    console.log("PASS: API manual candidate, one winning link, single cancellation, 200000 unchanged, no notification");
  } finally {
    await sql`delete from acb_email_imports where club_id=${id}`;
    await sql`delete from fund_transactions where club_id=${id}`;
    await sql`delete from clubs where id=${id} and name='TEST_BANK_LINK'`;
  }
}
run().catch(err=>{console.error(err.code ?? err.name,err.message);process.exitCode=1;}).finally(()=>sql.end());
