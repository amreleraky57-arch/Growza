import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createPayments} from '../server/payments.mjs';
import {createPaylink,paylinkConfig,minorUnits,paymentURL} from '../server/paylink.mjs';
import {openPostgres} from '../server/postgres.mjs';

const config={...paylinkConfig(),enabled:true,configured:true,webhook:'isolated-test-webhook-not-a-real-credential',account:'test-merchant'};
async function fixture(t,cloud=false){
 const lead=randomUUID(),events=[];let db,native;
 if(cloud){native=new PGlite();await native.exec('CREATE ROLE anon; CREATE ROLE authenticated;');
  for(const file of ['001-growza.sql','002-payments.sql'])await native.exec(await readFile(new URL('../migrations/'+file,import.meta.url),'utf8'));
  await native.exec('SET ROLE growza_app');
  const pool={async query(input,values){const r=await native.query(typeof input==='string'?input:input.text,values||input.values||[]);return {...r,rowCount:r.affectedRows??r.rows.length};},async connect(){return {...pool,release(){}};}};db=openPostgres({pool});t.after(()=>native.close());
 }else{db=new DatabaseSync(':memory:');db.exec('CREATE TABLE leads(id TEXT PRIMARY KEY,name TEXT,email TEXT)');t.after(()=>db.close());}
 if(cloud)await db.prepare("INSERT INTO leads(id,reference,request_id,request_hash,name,email,service,message,consent_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)").run(lead,'TEST',randomUUID(),'hash','Client','private@example.test','Test service','Test message','now','now','now');
 else db.prepare('INSERT INTO leads VALUES(?,?,?)').run(lead,'Client','private@example.test');
 const state={adds:0,status:'Pending',amount:125.5,fail:false,order:null};
 const provider={async add(payload){state.adds++;state.order=payload; if(state.fail)throw Error('simulated connection loss');return {success:true,transactionNo:'TEST123',url:'https://payment.paylink.sa/pay/info/TEST123'};},async get(number){return {success:true,transactionNo:number,amount:state.amount,orderStatus:state.status,gatewayOrderRequest:{orderNumber:state.order.orderNumber,currency:'SAR'}};}};
 const transaction=fn=>db.transaction?db.transaction(fn): (async()=>{db.exec('BEGIN');try{const r=await fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}})();
 const api=createPayments({db,transaction,config,provider,event:async(type,data)=>events.push({type,data})});
 const body={lead_id:lead,request_id:randomUUID(),title:'Approved service',amount_minor:12550,mobile:'+966500000000',price_confirmed:true};
 return {db,native,state,api,body,events};
}
for(const cloud of [false,true])test((cloud?'PostgreSQL restricted role':'SQLite')+': idempotent creation, verified payment, private public status and replay-safe webhook',async t=>{
 const f=await fixture(t,cloud);assert.equal((await f.api.config()).schema_ready,true);
 const p=await f.api.create(f.body);assert.equal(p.status,'pending');assert.equal(f.state.order.smsMessage,undefined);
 assert.equal((await f.api.create(f.body)).id,p.id);assert.equal(f.state.adds,1);
 await assert.rejects(f.api.create({...f.body,amount_minor:13000}),e=>e.code==='idempotency_conflict');
 const webhook={apiVersion:'v2',merchantAccountNo:config.account,transactionNo:'TEST123',orderStatus:'Paid'};
 await assert.rejects(f.api.webhook({'x-growza-webhook-secret':'forged'},webhook),e=>e.status===401);
 await f.api.webhook({'x-growza-webhook-secret':config.webhook},webhook);
 assert.equal((await f.api.publicStatus(p.id)).status,'pending');assert.equal(f.events.length,0);
 f.state.status='Paid';f.state.amount=130;
 await assert.rejects(f.api.check(p.id),e=>e.code==='payment_mismatch');assert.equal(f.events.length,0);
 f.state.amount=125.5;
 await f.api.webhook({'x-growza-webhook-secret':config.webhook},webhook);
 await f.api.webhook({'x-growza-webhook-secret':config.webhook},webhook);
 assert.equal(f.events.length,1);assert.equal(f.events[0].type,'payment.paid');
 assert.deepEqual(Object.keys(await f.api.publicStatus(p.id)).sort(),['amount_minor','currency','review_required','status']);
 f.state.status='Canceled';const review=await f.api.check(p.id);assert.equal(review.status,'paid');assert.equal(review.review_required,true);
 if(cloud){await f.native.exec('RESET ROLE; SET ROLE anon');await assert.rejects(f.native.query('SELECT * FROM growza_private.payments'),/permission denied/);await f.native.exec('RESET ROLE');}
});
test('uncertain create cannot repeat charge and can be recovered by matching provider transaction',async t=>{
 const f=await fixture(t);f.state.fail=true;
 await assert.rejects(f.api.create(f.body));await assert.rejects(f.api.create(f.body),e=>e.code==='reconciliation_required');assert.equal(f.state.adds,1);
 const [p]=await f.api.list(f.body.lead_id);assert.equal(p.status,'reconcile_required');
 assert.equal((await f.api.check(p.id,'TEST123')).status,'pending');assert.equal(f.state.adds,1);
});
test('approved price and valid contact are required; no arbitrary fields accepted',async t=>{
 const f=await fixture(t);
 for(const patch of [{price_confirmed:false},{amount_minor:499},{amount_minor:125.5},{mobile:'bad'},{extra:true}])await assert.rejects(f.api.create({...f.body,...patch}),e=>e.status===422);
 assert.equal(f.state.adds,0);
});
test('provider uses fixed sandbox endpoint, token cache and safe hosted URLs',async()=>{
 const calls=[];const provider=createPaylink({...config,id:'test-id',secret:'test-secret'},{fetcher:async(url,options)=>{calls.push({url,options});return {ok:true,text:async()=>JSON.stringify(url.endsWith('/auth')?{id_token:'test-token'}:{success:true})};}});
 await provider.get('TEST123');await provider.get('TEST123');assert.equal(calls.length,3);
 assert.equal(calls[0].url,'https://restpilot.paylink.sa/api/auth');assert.equal(JSON.parse(calls[0].options.body).persistToken,false);
 assert.equal(calls[1].options.headers.Authorization,'Bearer test-token');
 assert.equal(minorUnits('125.50'),12550);assert.equal(minorUnits('125.501'),null);
 for(const url of ['http://payment.paylink.sa/pay','https://paylink.sa.attacker.example/pay','javascript:alert(1)'])assert.throws(()=>paymentURL(url));
});
