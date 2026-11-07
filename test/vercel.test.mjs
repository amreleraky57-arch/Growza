import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {openPostgres} from '../server/postgres.mjs';
import {makeHandler} from '../api/index.js';

const TOKEN='isolated-cloud-test-admin-key-2026-only';
const payload=()=>({name:'Cloud Test',email:'cloud@example.test',message:'Website request from isolated test',service:'تصميم وتطوير المواقع',consent:true,request_id:randomUUID()});
async function fixture(t,configured=true){
 const native=new PGlite();await native.exec('CREATE ROLE anon; CREATE ROLE authenticated;');
 await native.exec(await readFile(new URL('../migrations/001-growza.sql',import.meta.url),'utf8'));
 const pool={async query(input,values){const r=await native.query(typeof input==='string'?input:input.text,values||input.values||[]);return {...r,rowCount:r.affectedRows??r.rows.length};},async connect(){return {...pool,release(){}};}};
 const db=openPostgres({pool});
 const env={GROWZA_ADMIN_TOKEN:TOKEN,GROWZA_ALLOWED_HOSTS:''};
 const handler=makeHandler(env,configured?{database:db}:{});
 const server=http.createServer(async(req,res)=>{
  if(req.headers['x-test-parsed']){let data='';for await(const chunk of req)data+=chunk;req.body=JSON.parse(data);}
  await handler(req,res);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const host='127.0.0.1:'+server.address().port;env.GROWZA_ALLOWED_HOSTS=host;
 t.after(async()=>{server.closeAllConnections();await new Promise(r=>server.close(r));await native.close();});
 async function request(path,{body,auth,headers={}}={}){const res=await fetch('http://'+host+path,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(auth?{Authorization:'Bearer '+TOKEN}:{}),...headers},body:body?JSON.stringify(body):undefined});return {status:res.status,data:await res.json()};}
 return {request,db,native,host};
}
test('cloud API fails closed without provider setup, without pretending to save',async t=>{
 const f=await fixture(t,false);const r=await f.request('/api/v1/leads',{body:payload()});assert.equal(r.status,503);assert.equal(r.data.error.code,'service_unconfigured');
});
test('Vercel rewrite and pre-parsed body persist a private lead, receipt, conversion and outbox in PostgreSQL',async t=>{
 const f=await fixture(t);const body=payload();
 const saved=await f.request('/api/index?route=leads',{body,headers:{'x-test-parsed':'yes'}});
 assert.equal(saved.status,201,JSON.stringify(saved.data));assert.ok(saved.data.data.reference);assert.equal(saved.data.data.email,undefined);
 const replay=await f.request('/api/v1/leads',{body});assert.equal(replay.status,200);assert.equal(replay.data.data.id,saved.data.data.id);
 assert.equal((await f.request('/api/v1/leads')).status,401);
 const leads=await f.request('/api/v1/leads?q=CLOUD&limit=10',{auth:true});assert.equal(leads.status,200);assert.equal(leads.data.meta.total,1);
 const convert=await f.request('/api/v1/leads/'+saved.data.data.id+'/convert',{auth:true,body:{}});assert.equal(convert.status,201,JSON.stringify(convert.data));
 const clients=await f.request('/api/v1/clients',{auth:true});assert.equal(clients.data.meta.total,1);
 const events=await f.request('/api/v1/integrations/erp/events',{auth:true});assert.equal(events.data.meta.total,3);
 await f.native.exec('SET ROLE anon');
 await assert.rejects(f.native.query('SELECT * FROM growza_private.leads'),/permission denied/);
 await f.native.exec('RESET ROLE');
});
test('cloud host/origin checks and distributed limits reject unauthorized requests across instances',async t=>{
 const f=await fixture(t);
 const denied=await f.request('/api/v1/leads',{body:payload(),headers:{Origin:'https://foreign.example'}});assert.equal(denied.status,403);
 const second=openPostgres({pool:{async query(sql,v){return f.native.query(sql,v);}}});
 await f.db.rateCheck('same-source',2,true,60000);await second.rateCheck('same-source',2,true,60000);
 await assert.rejects(f.db.rateCheck('same-source',2,true,60000),e=>e.status===429);
 const rows=(await f.native.query('SELECT * FROM growza_private.rate_limits')).rows;
 assert.ok(rows.every(r=>r.key!=='same-source'&&r.key.length===64));
});
